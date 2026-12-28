import { createHash } from 'node:crypto';
import { db, transacao, type Consulta } from '../lib/db';
import { hojeIso, inicioDaSemana } from '../lib/datas';
import { nivelDe, PONTOS, semanasPerfeitas, sequencia } from '../lib/pontos';
import { DIAS_DO_PLANO, leituraDoDia, nomeDoLivro } from '../lib/plano';
import { BOOKS } from '../lib/bible-books';
import { ritmoDoPrazo } from '../lib/ritmo';
import type { Achievement, Celebration } from '../lib/tipos';
import type { Usuario } from './conta';

/**
 * Conquistas. As condições são conferidas aqui, depois de cada ação. Cada uma
 * credita pontos uma vez por ocorrência: a meta por dia, o livro concluído por
 * livro diferente. Os valores estão em src/lib/pontos.ts e no catálogo.
 */

export async function creditar(tx: Consulta, u: Pick<Usuario, 'id' | 'tenant'>, origem: string, pontos: number, tipo: string, ref: string) {
  const credito = await tx.gravar('INSERT IGNORE INTO points_ledger (tenant_id, user_id, source, points, ref_type, ref_id) VALUES (?, ?, ?, ?, ?, ?)', [u.tenant, u.id, origem, pontos, tipo, ref]);
  if (credito.afetadas) await tx.gravar('UPDATE users SET total_points = (SELECT COALESCE(SUM(points), 0) FROM points_ledger WHERE user_id = ?) WHERE id = ?', [u.id, u.id]);
}

/** Páginas de hoje para cumprir os prazos dos livros em leitura. Sem prazo nenhum, vale a meta geral da pessoa. */
export async function paginasDoPrazo(u: Usuario, hoje: string): Promise<number> {
  const livros = await db.linhas(
    `SELECT b.total_pages, b.current_page, b.finish_by, (SELECT COALESCE(SUM(l.pages_read), 0) FROM reading_logs l WHERE l.user_book_id = b.id AND l.logged_on = ?) AS lido
     FROM user_books b WHERE b.user_id = ? AND b.finish_by >= ? AND b.total_pages IS NOT NULL AND (b.status = 'em_jornada' OR (b.status = 'concluido' AND DATE(CONVERT_TZ(b.finished_at, '+00:00', '-03:00')) = ?))`,
    [hoje, u.id, hoje, hoje],
  );
  return livros.reduce((n, l) => n + ritmoDoPrazo({ totalPages: l.total_pages, currentPage: l.current_page, readToday: Number(l.lido) }, l.finish_by, hoje).porDia, 0);
}

/** Livros da Bíblia lidos por inteiro no plano, só com os dias que já chegaram no calendário. */
function livrosDaBiblia(checks: { plan_year: number; day_number: number }[], inicio: string | undefined, hoje: string): string[] {
  if (!inicio) return [];
  const ano = Number(inicio.slice(0, 4));
  const chegou = Math.min(DIAS_DO_PLANO, Math.round((Date.parse(hoje) - Date.parse(inicio)) / 86_400_000) + 1);
  const lidos = new Map<string, number>();
  for (const c of checks) if (c.plan_year === ano && c.day_number <= chegou) for (const t of leituraDoDia(c.day_number)) lidos.set(t.livro, (lidos.get(t.livro) ?? 0) + t.ate - t.de + 1);
  return BOOKS.filter((b) => (lidos.get(b.id) ?? 0) >= b.chapters).map((b) => `${ano}-${b.id}`);
}

async function medir(u: Usuario) {
  const hoje = hojeIso();
  const id = u.id;
  const [n, concluidos, missoes, meta, conta, porPrazo, cursos, checks, plano, diasNaBiblia] = await Promise.all([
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
         (SELECT COUNT(DISTINCT shared_on) FROM verse_shares WHERE user_id = ?) AS partilhas`,
      Array(12).fill(id),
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
    paginasDoPrazo(u, hoje),
    db.linhas(
      `SELECT e.course_id AS id FROM enrollments e WHERE e.user_id = ? AND e.course_id IS NOT NULL AND e.status IN ('enrolled','attended') AND EXISTS (SELECT 1 FROM course_lessons l WHERE l.course_id = e.course_id)
         AND NOT EXISTS (SELECT 1 FROM course_lessons l LEFT JOIN lesson_completions f ON f.lesson_id = l.id AND f.user_id = e.user_id WHERE l.course_id = e.course_id AND f.user_id IS NULL)`,
      [id],
    ),
    db.linhas('SELECT plan_year, day_number FROM user_plan_checks WHERE user_id = ?', [id]),
    db.uma("SELECT setting_value AS v FROM user_settings WHERE user_id = ? AND setting_key = 'plano'", [id]),
    db.uma("SELECT COUNT(*) AS n FROM points_ledger WHERE user_id = ? AND source = 'daily_mission' AND ref_type = 'plan'", [id]),
  ]);
  const dias = missoes.map((m) => m.dia as string);
  const { maior } = sequencia(dias, hoje);
  const semanaAtual = new Set(dias.filter((d) => d >= inicioDaSemana(hoje))).size;
  const emMinutos = !porPrazo && meta?.tipo === 'minutes';
  const lidoHoje = Number(emMinutos ? meta?.minutos : meta?.paginas ?? 0);
  const alvoDeHoje = porPrazo || (meta?.alvo ?? 20);
  const ajuste = typeof plano?.v === 'string' ? JSON.parse(plano.v) : plano?.v;
  const daBiblia = livrosDaBiblia(checks as { plan_year: number; day_number: number }[], ajuste?.inicio, hoje);
  const dezenas = Math.floor(diasNaBiblia!.n / 10);
  const nivel = nivelDe(conta!.total_points).n;
  const chaveDoLivro = (l: { title: string; isbn13: string | null }) => `l-${createHash('sha256').update(l.isbn13 ?? l.title.trim().toLowerCase()).digest('hex').slice(0, 20)}`;
  const contagem: Record<string, number> = {
    'primeira-sessao': n!.sessoes, 'tres-dias': n!.dias, 'cem-paginas': Number(n!.paginas), 'meta-diaria': lidoHoje >= alvoDeHoje ? 1 : 0, 'livro-concluido': concluidos.length, biblioteca: n!.livros, clube: n!.clubes,
    discussao: n!.conversas, curso: cursos.length, 'dez-dias-biblia': dezenas, 'livro-biblia': daBiblia.length, evento: n!.eventos, anotacoes: n!.notas, 'biblia-ano': n!.plano, 'primeiro-mergulho': missoes.length, 'semana-perfeita': semanaAtual, 'subiu-de-nivel': nivel > 1 ? 1 : 0,
    'sequencia-7': maior, 'sequencia-30': maior, espalhe: n!.partilhas, 'plano-metade': n!.plano, 'plano-concluido': n!.plano,
  };
  // Conquistas que se repetem têm uma chave por ocorrência.
  const ocorrencias: Record<string, string[]> = {
    'meta-diaria': contagem['meta-diaria'] ? [hoje] : [], 'livro-concluido': [...new Set(concluidos.map((l) => chaveDoLivro(l as { title: string; isbn13: string | null })))],
    curso: cursos.map((c) => `curso-${c.id}`), 'dez-dias-biblia': Array.from({ length: dezenas }, (_, i) => `dezena-${i + 1}`), 'livro-biblia': daBiblia,
    'semana-perfeita': semanasPerfeitas(dias), 'subiu-de-nivel': nivel > 1 ? [`nivel-${nivel}`] : [], 'plano-concluido': n!.plano >= 365 ? [`ano-${hoje.slice(0, 4)}`] : [],
  };
  return { contagem, ocorrencias };
}

const livroDaChave = (chave: string) => BOOKS.find((b) => b.id === chave.slice(5));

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
          const vale = c.code === 'livro-biblia' ? (livroDaChave(chave)?.chapters ?? 0) * PONTOS.capitulo : c.points;
          if (nova.afetadas && vale) await creditar(tx, u, 'achievement', vale, c.code, chave);
        });
      }
    }
    if (!mudou) break;
    medida = await medir(u);
  }
  const [ganhas, pendentes] = await Promise.all([
    db.linhas('SELECT achievement_id, COUNT(*) AS vezes, DATE(CONVERT_TZ(MAX(unlocked_at), "+00:00", "-03:00")) AS dia FROM user_achievements WHERE user_id = ? GROUP BY achievement_id', [u.id]),
    db.linhas('SELECT ua.id, ua.occurrence_key AS chave, a.code, a.name, a.points, a.description, (SELECT COALESCE(SUM(l.points), 0) FROM points_ledger l WHERE l.user_id = ua.user_id AND l.source = "achievement" AND l.ref_type = a.code AND l.ref_id = ua.occurrence_key) AS creditado FROM user_achievements ua JOIN achievements a ON a.id = ua.achievement_id WHERE ua.user_id = ? AND ua.celebrated_at IS NULL ORDER BY a.sort_order LIMIT 12', [u.id]),
  ]);
  const porId = new Map(ganhas.map((g) => [g.achievement_id, g]));
  return {
    lista: catalogo.map((c) => {
      const g = porId.get(c.id);
      return { code: c.code, name: c.name, description: c.description ?? '', target: c.target, progress: Math.min(c.target, medida.contagem[c.code] ?? 0), points: c.points, unlocked: Boolean(g), date: g?.dia ?? null, times: Number(g?.vezes ?? 0) };
    }),
    celebrar: pendentes.map((p) => ({ id: String(p.id), code: p.code, name: p.code === 'subiu-de-nivel' ? `Nível ${p.chave.replace('nivel-', '')}` : p.code === 'livro-biblia' ? `${nomeDoLivro(p.chave.slice(5))} por inteiro` : p.name, description: p.description ?? '', points: Number(p.creditado) })),
  };
}
