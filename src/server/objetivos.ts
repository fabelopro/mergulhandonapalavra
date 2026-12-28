import { db, transacao, type Consulta } from '../lib/db';
import { hojeIso, somarDias, utcParaLocal } from '../lib/datas';
import { PONTOS } from '../lib/pontos';
import type { Celebration, Goal, GoalTarget } from '../lib/tipos';
import type { Usuario } from './conta';
import { creditar } from './conquistas';
import { dataOuNulo, Erro, inteiro, opcao, texto, type Dados } from './http';

/** Objetivos da pessoa e as metas que levam até eles. Só ela vê. */

const ID = { min: 1, max: Number.MAX_SAFE_INTEGER };
const dias = (de: string, ate: string) => Math.max(1, Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000) + 1);

export async function objetivosDaPessoa(u: Usuario): Promise<{ lista: Goal[]; celebrar: Celebration[] }> {
  const objetivos = await db.linhas('SELECT * FROM goals WHERE user_id = ? ORDER BY done_at IS NOT NULL, due_on, id', [u.id]);
  if (!objetivos.length) return { lista: [], celebrar: [] };
  const [metas, livros, biblia] = await Promise.all([
    db.linhas('SELECT * FROM goal_targets WHERE user_id = ? ORDER BY id', [u.id]),
    db.linhas('SELECT g.goal_id, b.id, b.status, b.finished_at, EXISTS (SELECT 1 FROM reading_logs l WHERE l.user_book_id = b.id AND l.pages_read > 0) AS lido FROM goal_books g JOIN user_books b ON b.id = g.user_book_id WHERE b.user_id = ?', [u.id]),
    // Dias na Bíblia: os do plano e os antigos, em que o versículo era a missão (têm referência).
    db.linhas("SELECT m.mission_date AS dia FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? AND m.reference_label IS NOT NULL UNION SELECT CAST(ref_id AS DATE) FROM points_ledger WHERE user_id = ? AND ref_type = 'plan'", [u.id, u.id]),
  ]);
  const lista: Goal[] = [];
  for (const o of objetivos) {
    const meus = livros.filter((l) => l.goal_id === o.id);
    const lidos = meus.filter((l) => l.status === 'concluido' && l.lido && l.finished_at && utcParaLocal(l.finished_at).slice(0, 10) >= o.started_on).length;
    const naBiblia = biblia.filter((b) => b.dia >= o.started_on && b.dia <= o.due_on).length;
    const targets = metas.filter((m) => m.goal_id === o.id).map((m): GoalTarget => {
      const total = m.kind === 'livros' ? m.amount : m.kind === 'biblia' ? Math.ceil((dias(o.started_on, o.due_on) * m.amount) / 7) : 1;
      const feito = m.kind === 'livros' ? lidos : m.kind === 'biblia' ? naBiblia : m.done_at ? 1 : 0;
      return { id: String(m.id), kind: m.kind, amount: m.amount, label: m.label ?? '', done: Math.min(total, feito), total };
    });
    if (!o.done_at && targets.length && targets.every((t) => t.done >= t.total)) {
      await transacao(async (tx) => {
        const fechou = await tx.gravar('UPDATE goals SET done_at = UTC_TIMESTAMP() WHERE id = ? AND done_at IS NULL', [o.id]);
        // Meta só de texto não rende pontos: depende da palavra da pessoa. No máximo um crédito por mês.
        if (fechou.afetadas && targets.some((t) => t.kind !== 'livre')) await creditar(tx, u, 'manual', PONTOS.objetivo, 'goal', hojeIso().slice(0, 7));
      });
      o.done_at = 'agora';
    }
    lista.push({ id: String(o.id), title: o.title, start: o.started_on, due: o.due_on, done: Boolean(o.done_at), books: meus.map((l) => String(l.id)), targets });
  }
  return { lista, celebrar: objetivos.filter((o) => o.done_at && !o.celebrated_at).map((o) => ({ id: `g${o.id}`, code: 'objetivo', name: 'Objetivo alcançado', description: o.title, points: 0 })) };
}

async function dono(tx: Consulta, u: Usuario, dados: Dados, campo = 'objetivo') {
  const o = await tx.uma('SELECT * FROM goals WHERE id = ? AND user_id = ?', [inteiro(dados, campo, 'Objetivo', ID), u.id]);
  if (!o) throw new Erro('Objetivo não encontrado.', 404);
  return o;
}

export const acoesDeObjetivo: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  async objetivoSalvar(dados, u) {
    const titulo = texto(dados, 'titulo', 'Objetivo', { max: 180 });
    const prazo = dataOuNulo(dados, 'prazo', 'Prazo');
    const hoje = hojeIso();
    if (!prazo || prazo > somarDias(hoje, 1100)) throw new Erro('Escolha um prazo de até três anos.');
    const metas = (Array.isArray(dados.metas) ? (dados.metas as Dados[]) : []).slice(0, 8).map((m) => {
      const kind = opcao(m, 'tipo', 'Meta', ['livros', 'biblia', 'livre']);
      return { kind, amount: kind === 'livre' ? 1 : inteiro(m, 'quantidade', 'Meta', { min: 1, max: kind === 'biblia' ? 7 : 100 }), label: kind === 'livre' ? texto(m, 'texto', 'Meta') : null };
    });
    if (!metas.length) throw new Erro('Escolha ao menos uma meta.');
    if (metas.filter((m) => m.kind === 'livros').length > 1 || metas.filter((m) => m.kind === 'biblia').length > 1) throw new Erro('Meta repetida.');
    return transacao(async (tx) => {
      const atual = dados.objetivo == null ? null : await dono(tx, u, dados);
      if (atual?.done_at) throw new Erro('Este objetivo já foi alcançado. Crie outro.');
      if (prazo < (atual?.started_on ?? hoje) || prazo < hoje) throw new Erro('O prazo precisa ser depois de hoje.');
      let id: number;
      if (atual) {
        id = atual.id;
        await tx.gravar('UPDATE goals SET title = ?, due_on = ? WHERE id = ?', [titulo, prazo, id]);
      } else {
        if ((await tx.uma('SELECT COUNT(*) AS n FROM goals WHERE user_id = ? AND done_at IS NULL', [u.id]))!.n >= 10) throw new Erro('Você já tem 10 objetivos abertos. Conclua ou exclua um antes.');
        ({ id } = await tx.gravar('INSERT INTO goals (tenant_id, user_id, title, started_on, due_on) VALUES (?, ?, ?, ?, ?)', [u.tenant, u.id, titulo, hoje, prazo]));
      }
      // Meta de texto que continua igual mantém o "feito".
      const feitas = new Map((await tx.linhas("SELECT label, done_at FROM goal_targets WHERE goal_id = ? AND kind = 'livre'", [id])).map((m) => [m.label, m.done_at]));
      await tx.gravar('DELETE FROM goal_targets WHERE goal_id = ?', [id]);
      for (const m of metas) await tx.gravar('INSERT INTO goal_targets (tenant_id, goal_id, user_id, kind, amount, label, done_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [u.tenant, id, u.id, m.kind, m.amount, m.label, feitas.get(m.label) ?? null]);
      return { objetivo: String(id) };
    });
  },

  async objetivoExcluir(dados, u) {
    await db.gravar('DELETE FROM goals WHERE id = ? AND user_id = ?', [inteiro(dados, 'objetivo', 'Objetivo', ID), u.id]);
  },

  async objetivoLivro(dados, u) {
    const o = await dono(db, u, dados);
    const livro = await db.uma('SELECT id FROM user_books WHERE id = ? AND user_id = ?', [inteiro(dados, 'livro', 'Livro', ID), u.id]);
    if (!livro) throw new Erro('Livro não encontrado.', 404);
    if (dados.conta === false) await db.gravar('DELETE FROM goal_books WHERE goal_id = ? AND user_book_id = ?', [o.id, livro.id]);
    else await db.gravar('INSERT IGNORE INTO goal_books (goal_id, user_book_id) VALUES (?, ?)', [o.id, livro.id]);
  },

  async objetivoMeta(dados, u) {
    await db.gravar(`UPDATE goal_targets SET done_at = ${dados.feita === false ? 'NULL' : 'UTC_TIMESTAMP()'} WHERE id = ? AND user_id = ? AND kind = 'livre'`, [inteiro(dados, 'meta', 'Meta', ID), u.id]);
  },
};
