import { db, transacao, type Consulta } from '../lib/db';
import { hojeIso, inicioDaSemana, somarDias } from '../lib/datas';
import type { AppState, BookStatus } from '../lib/tipos';
import { BOOKS } from '../lib/bible-books';
import { versoDoDia } from '../lib/versiculos';
import { entrarNoClube, type Usuario } from './conta';
import { Erro, inteiro, inteiroOuNulo, opcao, texto, type Dados } from './http';

const STATUS: Record<string, BookStatus> = { na_fila: 'Na fila', em_jornada: 'Em jornada', concluido: 'Concluído', pausado: 'Pausado' };
const statusNoBanco = (rotulo: BookStatus) => Object.keys(STATUS).find((k) => STATUS[k] === rotulo)!;
const ROTULOS = Object.values(STATUS);
export const FORMATOS: Record<string, string> = { online: 'online', presencial: 'presencial', hibrido: 'híbrido' };
const DIAS = ['Domingos', 'Segundas', 'Terças', 'Quartas', 'Quintas', 'Sextas', 'Sábados'];
const CADENCIAS: Record<string, string> = { semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal' };

export const encontroDoClube = (c: { cadence?: string; weekday?: number | null; format?: string }) =>
  [c.weekday != null && c.cadence !== 'quinzenal' && c.cadence !== 'mensal' ? DIAS[c.weekday] : c.cadence ? CADENCIAS[c.cadence] : null, c.format ? FORMATOS[c.format] : null].filter(Boolean).join(' · ');

export async function estadoDoAluno(u: Usuario): Promise<AppState> {
  const hoje = hojeIso();
  const [conta, livros, notas, metas, lido, missoes, clubes, membros, cursos, aulas, mensagens, ajustes] = await Promise.all([
    db.uma('SELECT u.name, u.email, u.role, u.total_points, c.name AS igreja, c.city, UNIX_TIMESTAMP(p.updated_at) AS foto FROM users u LEFT JOIN churches c ON c.id = u.church_id LEFT JOIN user_photos p ON p.user_id = u.id WHERE u.id = ?', [u.id]),
    db.linhas('SELECT * FROM user_books WHERE user_id = ? ORDER BY updated_at DESC, id DESC', [u.id]),
    db.linhas('SELECT id, user_book_id, page, body, DATE(CONVERT_TZ(created_at, "+00:00", "-03:00")) AS dia FROM book_notes WHERE user_id = ? ORDER BY id', [u.id]),
    db.uma('SELECT goal_type, goal_value FROM daily_goals WHERE user_id = ? AND effective_from <= ? ORDER BY effective_from DESC LIMIT 1', [u.id, hoje]),
    db.uma('SELECT COALESCE(SUM(pages_read), 0) AS paginas, COALESCE(SUM(minutes), 0) AS minutos FROM reading_logs WHERE user_id = ? AND logged_on = ?', [u.id, hoje]),
    db.linhas('SELECT m.mission_date AS dia FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? ORDER BY m.mission_date DESC LIMIT 60', [u.id]),
    db.linhas("SELECT c.* FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ? AND m.status = 'active' AND c.status <> 'archived' ORDER BY c.name", [u.id]),
    db.linhas("SELECT m.club_id, u.name FROM club_members eu JOIN club_members m ON m.club_id = eu.club_id AND m.status = 'active' JOIN users u ON u.id = m.user_id WHERE eu.user_id = ? AND eu.status = 'active' ORDER BY m.id", [u.id]),
    db.linhas(
      `SELECT c.*, eu.id IS NOT NULL AS inscrito, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('enrolled','attended')) AS ocupadas
       FROM courses c LEFT JOIN enrollments eu ON eu.course_id = c.id AND eu.user_id = ? AND eu.status IN ('enrolled','attended')
       WHERE c.tenant_id = ? AND ((c.status = 'open' AND (c.church_id IS NULL OR c.church_id = ?)) OR (eu.id IS NOT NULL AND c.status IN ('open','closed'))) ORDER BY c.starts_at IS NULL, c.starts_at, c.id DESC`,
      [u.id, u.tenant, u.igreja],
    ),
    db.linhas(
      `SELECT l.*, f.user_id IS NOT NULL AS feita FROM enrollments e JOIN course_lessons l ON l.course_id = e.course_id
       LEFT JOIN lesson_completions f ON f.lesson_id = l.id AND f.user_id = e.user_id
       WHERE e.user_id = ? AND e.status IN ('enrolled','attended') ORDER BY l.course_id, l.position, l.id`,
      [u.id],
    ),
    db.linhas('SELECT m.id, m.title, m.body, DATE(CONVERT_TZ(m.sent_at, "+00:00", "-03:00")) AS dia, r.read_at IS NOT NULL AS lida FROM message_recipients r JOIN messages m ON m.id = r.message_id WHERE r.user_id = ? ORDER BY m.id DESC LIMIT 50', [u.id]),
    db.linhas("SELECT setting_key, setting_value FROM user_settings WHERE user_id = ? AND setting_key IN ('tema','biblia')", [u.id]),
  ]);
  const ajuste = (chave: string) => {
    const valor = ajustes.find((a) => a.setting_key === chave)?.setting_value;
    return typeof valor === 'string' ? JSON.parse(valor) : valor;
  };
  return {
    user: { name: conta!.name, email: conta!.email, role: conta!.role, church: conta!.igreja ? `${conta!.igreja} · ${conta!.city}` : undefined, photo: conta!.foto ? `/api/foto/${u.id}?v=${conta!.foto}` : null },
    points: conta!.total_points,
    goal: { kind: metas?.goal_type ?? 'pages', value: metas?.goal_value ?? 20, todayPages: Number(lido!.paginas), todayMinutes: Number(lido!.minutos) },
    books: livros.map((l) => ({
      id: String(l.id), title: l.title, author: l.author ?? '', isbn: l.isbn13 ?? '', totalPages: l.total_pages ?? 1, currentPage: l.current_page,
      status: STATUS[l.status], rating: l.rating, startedAt: l.started_at?.slice(0, 10) ?? null,
      notes: notas.filter((n) => n.user_book_id === l.id).map((n) => ({ id: String(n.id), page: n.page, text: n.body, date: n.dia })),
    })),
    clubs: clubes.map((c) => {
      const nomes = membros.filter((m) => m.club_id === c.id).map((m) => m.name as string);
      return { id: String(c.id), name: c.name, book: c.book_title ?? '', cadence: encontroDoClube(c), occupied: nomes.length, capacity: c.capacity, members: nomes };
    }),
    courses: cursos.map((c) => ({
      id: String(c.id), title: c.title, description: c.description ?? '', occupied: c.ocupadas, capacity: c.capacity, enrolled: Boolean(c.inscrito),
      detail: [c.starts_at ? `Começa em ${c.starts_at.slice(8, 10)}/${c.starts_at.slice(5, 7)}` : null, c.format ? FORMATOS[c.format] : null].filter(Boolean).join(' · '),
      lessons: aulas.filter((a) => a.course_id === c.id).map((a) => ({ id: String(a.id), title: a.title, body: a.body ?? '', video: a.video_url ?? '', done: Boolean(a.feita) })),
    })),
    messages: mensagens.map((m) => ({ id: String(m.id), title: m.title, body: m.body, date: m.dia, read: Boolean(m.lida) })),
    missions: missoes.map((m) => ({ date: m.dia, done: true })).reverse(),
    bible: ajuste('biblia') ?? { book: 'GEN', chapter: 1 },
    theme: ajuste('tema') ?? 'light',
  };
}

const salvarAjuste = (u: Usuario, chave: string, valor: unknown) =>
  db.gravar('INSERT INTO user_settings (tenant_id, user_id, setting_key, setting_value) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [u.tenant, u.id, chave, JSON.stringify(valor)]);

async function creditar(tx: Consulta, u: Usuario, origem: string, pontos: number, tipo: string, ref: string) {
  const credito = await tx.gravar('INSERT IGNORE INTO points_ledger (tenant_id, user_id, source, points, ref_type, ref_id) VALUES (?, ?, ?, ?, ?, ?)', [u.tenant, u.id, origem, pontos, tipo, ref]);
  if (credito.afetadas) await tx.gravar('UPDATE users SET total_points = (SELECT COALESCE(SUM(points), 0) FROM points_ledger WHERE user_id = ?) WHERE id = ?', [u.id, u.id]);
}

const ID = { min: 1, max: Number.MAX_SAFE_INTEGER };

export const acoesDoAluno: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  async livroAdicionar(dados, u) {
    const paginas = inteiro(dados, 'paginas', 'Páginas', { min: 1, max: 20_000 });
    const isbn = texto(dados, 'isbn', 'ISBN', { max: 20, obrigatorio: false }).replace(/\D/g, '');
    if (isbn && isbn.length !== 13) throw new Erro('ISBN: use os 13 números, ou deixe em branco.');
    const status = statusNoBanco(opcao(dados, 'status', 'Status', ROTULOS));
    try {
      const { id } = await db.gravar(
        `INSERT INTO user_books (tenant_id, user_id, isbn13, title, author, total_pages, current_page, status, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, IF(? <> 'na_fila', UTC_TIMESTAMP(), NULL), IF(? = 'concluido', UTC_TIMESTAMP(), NULL))`,
        [u.tenant, u.id, isbn || null, texto(dados, 'titulo', 'Título', { max: 255 }), texto(dados, 'autor', 'Autor', { obrigatorio: false }) || null, paginas, status === 'concluido' ? paginas : 0, status, status, status],
      );
      return { novo: String(id) };
    } catch (erro) {
      if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') throw new Erro('Este livro já está na sua biblioteca.');
      throw erro;
    }
  },

  async leituraRegistrar(dados, u) {
    const pagina = inteiro(dados, 'pagina', 'Página onde parou', { max: 20_000 });
    const minutos = inteiroOuNulo(dados, 'minutos', 'Minutos', { max: 1440 }) ?? 0;
    await transacao(async (tx) => {
      const livro = await tx.uma('SELECT * FROM user_books WHERE id = ? AND user_id = ? FOR UPDATE', [inteiro(dados, 'livro', 'Livro', ID), u.id]);
      if (!livro) throw new Erro('Livro não encontrado.', 404);
      const alvo = Math.min(pagina, livro.total_pages ?? pagina);
      if (alvo === livro.current_page && !minutos) return;
      const fim = livro.total_pages && alvo >= livro.total_pages;
      await tx.gravar('INSERT INTO reading_logs (tenant_id, user_id, user_book_id, page_from, page_to, pages_read, minutes, logged_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [u.tenant, u.id, livro.id, livro.current_page, alvo, Math.max(0, alvo - livro.current_page), minutos || null, hojeIso()]);
      await tx.gravar(
        `UPDATE user_books SET current_page = ?, status = ?, started_at = COALESCE(started_at, UTC_TIMESTAMP()), finished_at = ${fim ? 'COALESCE(finished_at, UTC_TIMESTAMP())' : 'NULL'} WHERE id = ?`,
        [alvo, fim ? 'concluido' : livro.status === 'pausado' ? 'pausado' : 'em_jornada', livro.id],
      );
    });
  },

  async livroStatus(dados, u) {
    const status = statusNoBanco(opcao(dados, 'status', 'Status', ROTULOS));
    await db.gravar("UPDATE user_books SET status = ?, finished_at = IF(? = 'concluido', COALESCE(finished_at, UTC_TIMESTAMP()), NULL) WHERE id = ? AND user_id = ?", [status, status, inteiro(dados, 'livro', 'Livro', ID), u.id]);
  },

  async notaAdicionar(dados, u) {
    const livro = await db.uma('SELECT id, current_page FROM user_books WHERE id = ? AND user_id = ?', [inteiro(dados, 'livro', 'Livro', ID), u.id]);
    if (!livro) throw new Erro('Livro não encontrado.', 404);
    await db.gravar('INSERT INTO book_notes (tenant_id, user_book_id, user_id, page, body) VALUES (?, ?, ?, ?, ?)', [u.tenant, livro.id, u.id, livro.current_page, texto(dados, 'texto', 'Anotação', { max: 5000 })]);
  },

  async missaoConcluir(_dados, u) {
    const hoje = hojeIso();
    const segunda = inicioDaSemana(hoje);
    const verso = versoDoDia(hoje);
    await db.gravar('INSERT IGNORE INTO daily_missions (tenant_id, mission_date, reference_label, book_code, chapter, verse_start, verse_end) VALUES (?, ?, ?, ?, ?, ?, ?)', [u.tenant, hoje, verso.reference, verso.livro, verso.capitulo, verso.versiculo, verso.versiculo]);
    await transacao(async (tx) => {
      const missao = (await tx.uma('SELECT id FROM daily_missions WHERE tenant_id = ? AND mission_date = ?', [u.tenant, hoje]))!;
      const feita = await tx.gravar('INSERT IGNORE INTO mission_completions (tenant_id, user_id, mission_id) VALUES (?, ?, ?)', [u.tenant, u.id, missao.id]);
      if (!feita.afetadas) return;
      await creditar(tx, u, 'daily_mission', 1, 'mission', hoje);
      const semana = (await tx.uma('SELECT COUNT(*) AS total FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? AND m.mission_date BETWEEN ? AND ?', [u.id, segunda, somarDias(segunda, 6)]))!;
      if (semana.total >= 7) await creditar(tx, u, 'perfect_week', 10, 'week', segunda);
    });
  },

  async perfilSalvar(dados, u) {
    await db.gravar('UPDATE users SET name = ? WHERE id = ?', [texto(dados, 'nome', 'Nome', { max: 120 }), u.id]);
  },

  async metaSalvar(dados, u) {
    const valor = inteiro(dados, 'valor', 'Meta', { min: 1, max: 1000 });
    await db.gravar('INSERT INTO daily_goals (tenant_id, user_id, goal_type, goal_value, effective_from) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE goal_type = VALUES(goal_type), goal_value = VALUES(goal_value)', [u.tenant, u.id, opcao(dados, 'tipo', 'Meta', ['pages', 'minutes']), valor, hojeIso()]);
  },

  async temaSalvar(dados, u) {
    await salvarAjuste(u, 'tema', opcao(dados, 'tema', 'Tema', ['light', 'dark']));
  },

  async bibliaPosicao(dados, u) {
    const livro = BOOKS.find((b) => b.id === dados.livro);
    if (!livro) throw new Erro('Livro inválido.');
    await salvarAjuste(u, 'biblia', { book: livro.id, chapter: inteiro(dados, 'capitulo', 'Capítulo', { min: 1, max: livro.chapters }) });
  },

  async fotoSalvar(dados, u) {
    if (dados.foto === null) return void (await db.gravar('DELETE FROM user_photos WHERE user_id = ?', [u.id]));
    const [, base64] = String(dados.foto ?? '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/) ?? [];
    const imagem = Buffer.from(base64 ?? '', 'base64');
    if (imagem.length < 100 || imagem.length > 250_000 || imagem.readUIntBE(0, 3) !== 0xffd8ff) throw new Erro('Foto inválida. Tente outra imagem.');
    await db.gravar("INSERT INTO user_photos (tenant_id, user_id, mime_type, data) VALUES (?, ?, 'image/jpeg', ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = UTC_TIMESTAMP()", [u.tenant, u.id, imagem]);
  },

  clubeEntrar: (dados, u) => entrarNoClube(u, texto(dados, 'codigo', 'Código do convite', { max: 40 })),

  async cursoInscrever(dados, u) {
    await transacao(async (tx) => {
      const curso = await tx.uma("SELECT id, capacity FROM courses WHERE id = ? AND tenant_id = ? AND status = 'open' AND (church_id IS NULL OR church_id = ?) FOR UPDATE", [inteiro(dados, 'curso', 'Curso', ID), u.tenant, u.igreja]);
      if (!curso) throw new Erro('Este curso não está aberto para você.');
      const { total } = (await tx.uma("SELECT COUNT(*) AS total FROM enrollments WHERE course_id = ? AND status IN ('enrolled','attended') AND user_id <> ?", [curso.id, u.id]))!;
      if (curso.capacity && total >= curso.capacity) throw new Erro('As vagas deste curso acabaram.');
      await tx.gravar("INSERT INTO enrollments (tenant_id, user_id, course_id, status) VALUES (?, ?, ?, 'enrolled') ON DUPLICATE KEY UPDATE status = 'enrolled'", [u.tenant, u.id, curso.id]);
    });
  },

  async aulaConcluir(dados, u) {
    const aula = await db.uma("SELECT l.id FROM course_lessons l JOIN enrollments e ON e.course_id = l.course_id WHERE l.id = ? AND e.user_id = ? AND e.status IN ('enrolled','attended')", [inteiro(dados, 'aula', 'Aula', ID), u.id]);
    if (!aula) throw new Erro('Aula não encontrada.', 404);
    if (dados.feita === false) await db.gravar('DELETE FROM lesson_completions WHERE user_id = ? AND lesson_id = ?', [u.id, aula.id]);
    else await db.gravar('INSERT IGNORE INTO lesson_completions (tenant_id, user_id, lesson_id) VALUES (?, ?, ?)', [u.tenant, u.id, aula.id]);
  },

  async mensagemLer(dados, u) {
    await db.gravar('UPDATE message_recipients SET read_at = COALESCE(read_at, UTC_TIMESTAMP()) WHERE user_id = ? AND message_id = ?', [u.id, inteiro(dados, 'mensagem', 'Mensagem', ID)]);
  },
};
