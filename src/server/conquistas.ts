import { createHash } from 'node:crypto';
import { db, transacao, type Consulta } from '../lib/db';
import { hojeIso, inicioDaSemana, somarDias } from '../lib/datas';
import type { Achievement, Celebration } from '../lib/tipos';
import type { Usuario } from './conta';

/**
 * Conquistas. As condições são conferidas aqui, depois de cada ação. Cada uma
 * credita pontos uma vez; "Livro concluído" credita por livro diferente. A meta
 * do dia conta todos os dias, mas só a primeira vale pontos: com 25 por dia ela
 * apagaria o peso da missão (+1) e da semana perfeita (10).
 */

export async function creditar(tx: Consulta, u: Usuario, origem: string, pontos: number, tipo: string, ref: string) {
  const credito = await tx.gravar('INSERT IGNORE INTO points_ledger (tenant_id, user_id, source, points, ref_type, ref_id) VALUES (?, ?, ?, ?, ?, ?)', [u.tenant, u.id, origem, pontos, tipo, ref]);
  if (credito.afetadas) await tx.gravar('UPDATE users SET total_points = (SELECT COALESCE(SUM(points), 0) FROM points_ledger WHERE user_id = ?) WHERE id = ?', [u.id, u.id]);
}

const nivelDe = (pontos: number) => Math.floor(pontos / 50) + 1;

function sequencias(dias: string[]) {
  const conjunto = new Set(dias);
  const hoje = hojeIso();
  let maior = 0;
  for (const dia of conjunto) {
    if (conjunto.has(somarDias(dia, -1))) continue;
    let n = 1;
    while (conjunto.has(somarDias(dia, n))) n += 1;
    maior = Math.max(maior, n);
  }
  const semanas = new Map<string, number>();
  for (const dia of conjunto) semanas.set(inicioDaSemana(dia), (semanas.get(inicioDaSemana(dia)) ?? 0) + 1);
  return { maior, semanaAtual: semanas.get(inicioDaSemana(hoje)) ?? 0, perfeitas: [...semanas].filter(([, n]) => n >= 7).map(([s]) => s) };
}

async function medir(u: Usuario) {
  const hoje = hojeIso();
  const id = u.id;
  const [n, concluidos, missoes, meta, conta] = await Promise.all([
    db.uma(
      `SELECT (SELECT COUNT(*) FROM reading_logs WHERE user_id = ?) AS sessoes,
         (SELECT COUNT(DISTINCT logged_on) FROM reading_logs WHERE user_id = ?) AS dias,
         (SELECT COALESCE(SUM(pages_read), 0) FROM reading_logs WHERE user_id = ?) AS paginas,
         (SELECT COUNT(*) FROM user_books WHERE user_id = ?) AS livros,
         (SELECT COUNT(*) FROM club_members WHERE user_id = ? AND status = 'active') AS clubes,
         (SELECT COUNT(*) FROM club_posts WHERE author_id = ?) + (SELECT COUNT(*) FROM club_post_comments WHERE author_id = ?) AS conversas,
         (SELECT COUNT(*) FROM book_notes WHERE user_id = ?) + (SELECT COUNT(*) FROM bible_notes WHERE user_id = ?) AS notas,
         (SELECT COALESCE(MAX(q.total), 0) FROM (SELECT COUNT(*) AS total FROM user_plan_checks WHERE user_id = ? GROUP BY plan_year) q) AS plano,
         (SELECT COUNT(*) FROM enrollments e JOIN events v ON v.id = e.event_id WHERE e.user_id = ? AND (e.status = 'attended' OR (e.status = 'enrolled' AND v.starts_at < UTC_TIMESTAMP()))) AS eventos,
         (SELECT COUNT(DISTINCT shared_on) FROM verse_shares WHERE user_id = ?) AS partilhas,
         (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = ? AND e.course_id IS NOT NULL AND e.status IN ('enrolled','attended')
            AND EXISTS (SELECT 1 FROM course_lessons l WHERE l.course_id = e.course_id)
            AND NOT EXISTS (SELECT 1 FROM course_lessons l LEFT JOIN lesson_completions f ON f.lesson_id = l.id AND f.user_id = e.user_id WHERE l.course_id = e.course_id AND f.user_id IS NULL)) AS cursos`,
      Array(13).fill(id),
    ),
    // Livro que já entrou concluído não conta: precisa ter leitura registrada aqui.
    db.linhas("SELECT b.id, b.title, b.isbn13 FROM user_books b WHERE b.user_id = ? AND b.status = 'concluido' AND EXISTS (SELECT 1 FROM reading_logs l WHERE l.user_book_id = b.id AND l.pages_read > 0)", [id]),
    db.linhas('SELECT m.mission_date AS dia FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ?', [id]),
    db.uma(
      `SELECT g.goal_type AS tipo, g.goal_value AS alvo, (SELECT COALESCE(SUM(pages_read), 0) FROM reading_logs WHERE user_id = ? AND logged_on = ?) AS paginas, (SELECT COALESCE(SUM(minutes), 0) FROM reading_logs WHERE user_id = ? AND logged_on = ?) AS minutos
       FROM (SELECT 1) base LEFT JOIN daily_goals g ON g.id = (SELECT id FROM daily_goals WHERE user_id = ? AND effective_from <= ? ORDER BY effective_from DESC LIMIT 1)`,
      [id, hoje, id, hoje, id, hoje],
    ),
    db.uma('SELECT total_points FROM users WHERE id = ?', [id]),
  ]);
  const s = sequencias(missoes.map((m) => m.dia));
  const lidoHoje = Number(meta?.tipo === 'minutes' ? meta.minutos : meta?.paginas ?? 0);
  const nivel = nivelDe(conta!.total_points);
  const chaveDoLivro = (l: { title: string; isbn13: string | null }) => `l-${createHash('sha256').update(l.isbn13 ?? l.title.trim().toLowerCase()).digest('hex').slice(0, 20)}`;
  const contagem: Record<string, number> = {
    'primeira-sessao': n!.sessoes, 'tres-dias': n!.dias, 'cem-paginas': Number(n!.paginas), 'meta-diaria': lidoHoje >= (meta?.alvo ?? 20) ? 1 : 0, 'livro-concluido': concluidos.length, biblioteca: n!.livros, clube: n!.clubes,
    discussao: n!.conversas, curso: n!.cursos, evento: n!.eventos, anotacoes: n!.notas, 'biblia-ano': n!.plano, 'primeiro-mergulho': missoes.length, 'semana-perfeita': s.semanaAtual, 'subiu-de-nivel': nivel > 1 ? 1 : 0,
    'sequencia-7': s.maior, 'sequencia-30': s.maior, espalhe: n!.partilhas, 'plano-metade': n!.plano, 'plano-concluido': n!.plano,
  };
  // Conquistas que se repetem têm uma chave por ocorrência.
  const ocorrencias: Record<string, string[]> = {
    'meta-diaria': contagem['meta-diaria'] ? [hoje] : [], 'livro-concluido': [...new Set(concluidos.map((l) => chaveDoLivro(l as { title: string; isbn13: string | null })))],
    'semana-perfeita': s.perfeitas, 'subiu-de-nivel': nivel > 1 ? [`nivel-${nivel}`] : [], 'plano-concluido': n!.plano >= 365 ? [`ano-${hoje.slice(0, 4)}`] : [],
  };
  return { contagem, ocorrencias };
}

/** Confere tudo, grava o que é novo e devolve a lista pronta para a tela. */
export async function conferirConquistas(u: Usuario): Promise<{ lista: Achievement[]; celebrar: Celebration[] }> {
  const [catalogo, minhas] = await Promise.all([
    db.linhas('SELECT id, code, name, description, target, points, is_repeatable FROM achievements WHERE is_active = 1 ORDER BY sort_order'),
    db.linhas('SELECT achievement_id, occurrence_key FROM user_achievements WHERE user_id = ?', [u.id]),
  ]);
  const tenho = new Set(minhas.map((m) => `${m.achievement_id}|${m.occurrence_key}`));
  let medida = await medir(u);
  // A segunda volta pega o nível que subiu com os pontos da primeira.
  for (let volta = 0; volta < 2; volta += 1) {
    let mudou = false;
    for (const c of catalogo) {
      const chaves = c.is_repeatable ? (medida.ocorrencias[c.code] ?? []) : (medida.contagem[c.code] ?? 0) >= c.target ? ['unica'] : [];
      for (const chave of chaves) {
        if (tenho.has(`${c.id}|${chave}`)) continue;
        tenho.add(`${c.id}|${chave}`);
        mudou = true;
        await transacao(async (tx) => {
          const nova = await tx.gravar('INSERT IGNORE INTO user_achievements (tenant_id, user_id, achievement_id, occurrence_key) VALUES (?, ?, ?, ?)', [u.tenant, u.id, c.id, chave]);
          if (nova.afetadas && c.points) await creditar(tx, u, 'achievement', c.points, c.code, c.code === 'meta-diaria' ? 'unica' : chave);
        });
      }
    }
    if (!mudou) break;
    medida = await medir(u);
  }
  const [ganhas, pendentes] = await Promise.all([
    db.linhas('SELECT achievement_id, COUNT(*) AS vezes, DATE(CONVERT_TZ(MAX(unlocked_at), "+00:00", "-03:00")) AS dia FROM user_achievements WHERE user_id = ? GROUP BY achievement_id', [u.id]),
    db.linhas('SELECT ua.id, ua.occurrence_key AS chave, a.code, a.name, a.points, a.description, (SELECT COALESCE(SUM(l.points), 0) FROM points_ledger l WHERE l.user_id = ua.user_id AND l.source = "achievement" AND l.ref_type = a.code AND l.ref_id = IF(a.code = "meta-diaria", "unica", ua.occurrence_key) AND (a.code <> "meta-diaria" OR l.created_at >= ua.unlocked_at - INTERVAL 1 MINUTE)) AS creditado FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE ua.user_id = ? AND ua.celebrated_at IS NULL ORDER BY a.sort_order LIMIT 12', [u.id]),
  ]);
  const porId = new Map(ganhas.map((g) => [g.achievement_id, g]));
  return {
    lista: catalogo.map((c) => {
      const g = porId.get(c.id);
      return { code: c.code, name: c.name, description: c.description ?? '', target: c.target, progress: Math.min(c.target, medida.contagem[c.code] ?? 0), points: c.points, unlocked: Boolean(g), date: g?.dia ?? null, times: Number(g?.vezes ?? 0) };
    }),
    celebrar: pendentes.map((p) => ({ id: String(p.id), code: p.code, name: p.code === 'subiu-de-nivel' ? `Nível ${p.chave.replace('nivel-', '')}` : p.name, description: p.description ?? '', points: Number(p.creditado) })),
  };
}
