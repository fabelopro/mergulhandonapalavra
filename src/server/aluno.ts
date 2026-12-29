import { db, transacao, type Consulta } from '../lib/db';
import { hojeIso, inicioDaSemana, somarDias, utcParaLocal } from '../lib/datas';
import { DIAS_DO_PLANO } from '../lib/plano';
import type { AppState, BookStatus, Crop, VerseMark } from '../lib/tipos';
import { BOOKS } from '../lib/bible-books';
import { lerIsbn } from '../lib/isbn';
import { capaDoTipo } from '../lib/clubes';
import { acoesDoClube, encontro, lerJson, urlDaFoto } from './clube';
import { conferirConquistas, creditar } from './conquistas';
import { lerJpeg } from './imagens';
import { acoesDeObjetivo, objetivosDaPessoa } from './objetivos';
import { META_DA_TURMA, PONTOS, TURMA_MINIMA } from '../lib/pontos';
import { codigoDeIndicacao, entrarNoClube, type Usuario } from './conta';
import { correioLigado } from './correio';
import { acoesDeLembrete } from './lembretes';
import { dataOuNulo, Erro, inteiro, inteiroOuNulo, opcao, texto, type Dados } from './http';

const STATUS: Record<string, BookStatus> = { na_fila: 'Na fila', em_jornada: 'Em jornada', concluido: 'Concluído', pausado: 'Pausado', abandonado: 'Abandonado' };
const statusNoBanco = (rotulo: BookStatus) => Object.keys(STATUS).find((k) => STATUS[k] === rotulo)!;
const ROTULOS = Object.values(STATUS);
export const FORMATOS: Record<string, string> = { online: 'online', presencial: 'presencial', hibrido: 'híbrido' };
const DIAS = ['Domingos', 'Segundas', 'Terças', 'Quartas', 'Quintas', 'Sextas', 'Sábados'];
const CADENCIAS: Record<string, string> = { semanal: 'Semanal', quinzenal: 'Quinzenal', mensal: 'Mensal' };

export const encontroDoClube = (c: { cadence?: string; weekday?: number | null; format?: string }) =>
  [c.weekday != null && c.cadence !== 'quinzenal' && c.cadence !== 'mensal' ? DIAS[c.weekday] : c.cadence ? CADENCIAS[c.cadence] : null, c.format ? FORMATOS[c.format] : null].filter(Boolean).join(' · ');

/** Evento aberto para a pessoa. Parâmetros: igreja e papel. */
const EVENTO_ABERTO = "v.status = 'open' AND (v.church_id IS NULL OR v.church_id = ? OR ? = 'master')";

/** Clube que o líder abriu para a igreja; o master alcança todos. Parâmetros: igreja e papel da pessoa. */
export const CLUBE_ABERTO = "c.status = 'open' AND ((c.is_private = 0 AND (c.church_id IS NULL OR c.church_id = ?)) OR ? = 'master')";


async function perfisParaPartilhar(u: Usuario): Promise<AppState['profiles']> {
  const [app, igreja, feitos] = await Promise.all([
    db.uma("SELECT setting_value AS v FROM app_settings WHERE tenant_id = ? AND setting_key = 'perfil'", [u.tenant]),
    db.uma('SELECT c.name, c.city, c.social_url FROM users p JOIN churches c ON c.id = p.church_id WHERE p.id = ?', [u.id]),
    db.linhas("SELECT ref_type FROM points_ledger WHERE user_id = ? AND source = 'manual' AND ref_type IN ('profile-app','profile-igreja') AND ref_id = ?", [u.id, hojeIso().slice(0, 7)]),
  ]);
  const feito = (qual: string) => feitos.some((f) => f.ref_type === `profile-${qual}`);
  return [
    ...(app?.v ? [{ kind: 'app' as const, name: 'Mergulhando na Palavra', url: app.v as string, done: feito('app') }] : []),
    ...(igreja?.social_url ? [{ kind: 'igreja' as const, name: `${igreja.name} ${igreja.city}`, url: igreja.social_url as string, done: feito('igreja') }] : []),
  ];
}

export async function estadoDoAluno(u: Usuario): Promise<AppState> {
  const hoje = hojeIso();
  await transacao((tx) => creditar(tx, u, 'daily_mission', PONTOS.abrir, 'open', hoje));
  // Antes do resto: pode creditar pontos.
  const objetivos = await objetivosDaPessoa(u);
  const conquistas = await conferirConquistas(u);
  const [conta, livros, notas, metas, lido, missoes, clubes, abertos, membros, cursos, aulas, mensagens, ajustes, leituras, encontros, eventos, plano, destaques, notasBiblicas, partilhas, banners, semanas, perfis, lidosHoje] = await Promise.all([
    db.uma('SELECT u.name, u.email, u.role, u.total_points, u.avatar_crop, u.email_verified_at, c.name AS igreja, c.city, UNIX_TIMESTAMP(p.updated_at) AS foto FROM users u LEFT JOIN churches c ON c.id = u.church_id LEFT JOIN user_photos p ON p.user_id = u.id WHERE u.id = ?', [u.id]),
    db.linhas('SELECT b.*, UNIX_TIMESTAMP(c.updated_at) AS capa FROM user_books b LEFT JOIN book_covers c ON c.user_book_id = b.id WHERE b.user_id = ? ORDER BY b.updated_at DESC, b.id DESC', [u.id]),
    db.linhas('SELECT id, user_book_id, page, body, DATE(CONVERT_TZ(created_at, "+00:00", "-03:00")) AS dia FROM book_notes WHERE user_id = ? ORDER BY id', [u.id]),
    db.uma('SELECT goal_type, goal_value FROM daily_goals WHERE user_id = ? AND effective_from <= ? ORDER BY effective_from DESC LIMIT 1', [u.id, hoje]),
    db.uma('SELECT COALESCE(SUM(pages_read), 0) AS paginas, COALESCE(SUM(minutes), 0) AS minutos FROM reading_logs WHERE user_id = ? AND logged_on = ?', [u.id, hoje]),
    db.linhas('SELECT m.mission_date AS dia, c.reflection FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? ORDER BY m.mission_date DESC LIMIT 400', [u.id]),
    db.linhas("SELECT c.* FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ? AND m.status = 'active' AND c.status <> 'archived' ORDER BY c.name", [u.id]),
    db.linhas(
      `SELECT c.*, (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id AND m.status = 'active') AS ocupadas FROM clubs c
       WHERE c.tenant_id = ? AND ${CLUBE_ABERTO} AND NOT EXISTS (SELECT 1 FROM club_members eu WHERE eu.club_id = c.id AND eu.user_id = ? AND eu.status IN ('active','removed'))
       HAVING c.capacity IS NULL OR ocupadas < c.capacity ORDER BY c.name LIMIT 20`,
      [u.tenant, u.igreja, u.papel, u.id],
    ),
    db.linhas("SELECT m.club_id, u.id, u.name, u.avatar_crop, UNIX_TIMESTAMP(p.updated_at) AS foto FROM club_members eu JOIN club_members m ON m.club_id = eu.club_id AND m.status = 'active' JOIN users u ON u.id = m.user_id LEFT JOIN user_photos p ON p.user_id = u.id WHERE eu.user_id = ? AND eu.status = 'active' ORDER BY m.user_id = eu.user_id DESC, m.id", [u.id]),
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
    db.linhas("SELECT setting_key, setting_value FROM user_settings WHERE user_id = ? AND setting_key IN ('tema','biblia','boasvindas','folegoAceito','plano','lembrete')", [u.id]),
    db.linhas('SELECT l.logged_on AS dia, b.title AS livro, SUM(l.pages_read) AS paginas, COALESCE(SUM(l.minutes), 0) AS minutos FROM reading_logs l JOIN user_books b ON b.id = l.user_book_id WHERE l.user_id = ? AND l.logged_on >= ? GROUP BY l.logged_on, b.id, b.title ORDER BY l.logged_on DESC LIMIT 1000', [u.id, somarDias(hoje, -400)]),
    db.linhas("SELECT e.* FROM club_members m JOIN club_meetings e ON e.club_id = m.club_id WHERE m.user_id = ? AND m.status = 'active' AND e.starts_at > UTC_TIMESTAMP() - INTERVAL 3 HOUR ORDER BY e.starts_at LIMIT 100", [u.id]),
    db.linhas(
      `SELECT v.*, eu.id IS NOT NULL AS vou, (SELECT COUNT(*) FROM enrollments e WHERE e.event_id = v.id AND e.status IN ('enrolled','attended')) AS ocupadas
       FROM events v LEFT JOIN enrollments eu ON eu.event_id = v.id AND eu.user_id = ? AND eu.status IN ('enrolled','attended')
       WHERE v.tenant_id = ? AND COALESCE(v.ends_at, v.starts_at + INTERVAL 3 HOUR) > UTC_TIMESTAMP() AND (${EVENTO_ABERTO} OR (eu.id IS NOT NULL AND v.status IN ('open','closed'))) ORDER BY v.starts_at LIMIT 50`,
      [u.id, u.tenant, u.igreja, u.papel],
    ),
    db.linhas("SELECT c.plan_year, c.day_number FROM user_plan_checks c WHERE c.user_id = ? ORDER BY c.day_number", [u.id]),
    db.linhas('SELECT b.code, h.chapter, h.verse_start AS verse, h.color_token AS cor FROM bible_highlights h JOIN bible_books b ON b.id = h.book_id WHERE h.user_id = ? ORDER BY h.id DESC LIMIT 3000', [u.id]),
    db.linhas('SELECT b.code, n.chapter, n.verse_start AS verse, n.body FROM bible_notes n JOIN bible_books b ON b.id = n.book_id WHERE n.user_id = ? ORDER BY n.id DESC LIMIT 3000', [u.id]),
    db.linhas('SELECT DISTINCT shared_on AS dia FROM verse_shares WHERE user_id = ? AND shared_on >= ?', [u.id, somarDias(hoje, -60)]),
    db.linhas("SELECT * FROM banners WHERE tenant_id = ? AND is_active = 1 AND (church_id IS NULL OR church_id = ? OR ? = 'master') AND (starts_on IS NULL OR starts_on <= ?) AND (ends_on IS NULL OR ends_on >= ?) ORDER BY sort_order, id DESC LIMIT 8", [u.tenant, u.igreja, u.papel, hoje, hoje]),
    db.linhas("SELECT m.club_id, COUNT(*) AS feitas FROM club_members eu JOIN club_members m ON m.club_id = eu.club_id AND m.status = 'active' JOIN mission_completions c ON c.user_id = m.user_id JOIN daily_missions d ON d.id = c.mission_id AND d.mission_date >= ? WHERE eu.user_id = ? AND eu.status = 'active' GROUP BY m.club_id", [inicioDaSemana(hoje), u.id]),
    perfisParaPartilhar(u),
    db.linhas('SELECT user_book_id AS id, SUM(pages_read) AS n FROM reading_logs WHERE user_id = ? AND logged_on = ? GROUP BY user_book_id', [u.id, hoje]),
  ]);
  const metaPropria = { kind: (metas?.goal_type ?? 'pages') as 'pages' | 'minutes', value: metas?.goal_value ?? 20 };
  const marcas = new Map<string, VerseMark>();
  for (const m of [...destaques, ...notasBiblicas]) {
    const chave = `${m.code}.${m.chapter}.${m.verse}`;
    const atual = marcas.get(chave) ?? { book: m.code, chapter: m.chapter, verse: m.verse, color: null, note: '' };
    marcas.set(chave, { ...atual, color: m.cor ?? atual.color, note: m.body ?? atual.note });
  }
  const ajuste = (chave: string) => lerJson(ajustes.find((a) => a.setting_key === chave)?.setting_value);
  const inicioDoPlano = (ajuste('plano') as { inicio?: string } | null)?.inicio ?? null;
  return {
    user: { name: conta!.name, email: conta!.email, role: conta!.role, church: conta!.igreja ? `${conta!.igreja} · ${conta!.city}` : undefined, photo: urlDaFoto(u.id, conta!.foto), crop: lerJson(conta!.avatar_crop) },
    points: conta!.total_points,
    goal: { kind: metaPropria.kind, value: metaPropria.value, todayPages: Number(lido!.paginas), todayMinutes: Number(lido!.minutos) },
    folegoAceito: (ajuste('folegoAceito') as string | undefined) ?? null,
    profiles: perfis,
    books: livros.map((l) => ({
      id: String(l.id), title: l.title, author: l.author ?? '', isbn: l.isbn13 ?? '', totalPages: l.total_pages ?? 1, currentPage: l.current_page,
      status: STATUS[l.status], rating: l.rating, startedAt: l.started_at ? utcParaLocal(l.started_at).slice(0, 10) : null, finishedAt: l.status === 'concluido' && l.finished_at ? utcParaLocal(l.finished_at).slice(0, 10) : null, cover: l.capa ? `/api/capa/${l.id}?v=${l.capa}` : null,
      createdAt: utcParaLocal(l.created_at).slice(0, 10), abandonedAt: l.status === 'abandonado' && l.abandoned_at ? utcParaLocal(l.abandoned_at).slice(0, 10) : null,
      startOn: l.status === 'na_fila' ? (l.start_on ?? null) : null,
      finishBy: l.finish_by ?? null, readToday: Number(lidosHoje.find((x) => x.id === l.id)?.n ?? 0),
      notes: notas.filter((n) => n.user_book_id === l.id).map((n) => ({ id: String(n.id), page: n.page, text: n.body, date: n.dia })),
    })),
    sessions: leituras.map((l) => ({ date: l.dia, book: l.livro, pages: Number(l.paginas), minutes: Number(l.minutos) })),
    clubs: clubes.map((c) => {
      const turma = membros.filter((m) => m.club_id === c.id).map((m) => ({ name: m.name as string, photo: urlDaFoto(m.id, m.foto), crop: lerJson(m.avatar_crop) as Crop | null }));
      const proximo = encontros.find((e) => e.club_id === c.id);
      return { id: String(c.id), name: c.name, cover: c.cover_url ?? capaDoTipo(c.category), book: c.book_title ?? '', cadence: encontroDoClube(c), occupied: turma.length, capacity: c.capacity, members: turma, next: proximo ? encontro(proximo) : null, week: turma.length >= TURMA_MINIMA ? { done: Number(semanas.find((x) => x.club_id === c.id)?.feitas ?? 0), target: turma.length * META_DA_TURMA } : null };
    }),
    banners: banners.map((b) => ({ id: String(b.id), title: b.title, image: b.image_url, target: b.target_kind === 'loja' ? 'nenhum' : b.target_kind, ref: b.target_ref ?? '' })),
    events: eventos.map((v) => ({ id: String(v.id), kind: v.kind, cover: v.cover_url, title: v.title, description: v.description ?? '', start: utcParaLocal(v.starts_at), end: v.ends_at ? utcParaLocal(v.ends_at) : null, place: v.location ?? '', url: v.vou ? (v.event_url ?? '') : '', occupied: v.ocupadas, capacity: v.capacity, going: Boolean(v.vou) })),
    shares: partilhas.map((p) => p.dia),
    achievements: conquistas.lista,
    celebrate: [...conquistas.celebrar, ...objetivos.celebrar],
    goals: objetivos.lista,
    plan: { start: inicioDoPlano, done: inicioDoPlano ? plano.filter((p) => p.plan_year === Number(inicioDoPlano.slice(0, 4))).map((p) => p.day_number) : [] },
    marks: [...marcas.values()],
    reminder: (ajuste('lembrete') as { hora?: string } | null)?.hora ?? null,
    mail: { on: correioLigado(), verified: Boolean(conta!.email_verified_at) },
    openClubs: abertos.map((c) => ({ id: String(c.id), name: c.name, cover: c.cover_url ?? capaDoTipo(c.category), description: c.description ?? '', book: c.book_title ?? '', cadence: encontroDoClube(c), occupied: c.ocupadas, capacity: c.capacity })),
    courses: cursos.map((c) => ({
      id: String(c.id), title: c.title, description: c.description ?? '', occupied: c.ocupadas, capacity: c.capacity, enrolled: Boolean(c.inscrito), cover: c.cover_url, start: c.starts_at?.slice(0, 10) ?? null,
      detail: [c.starts_at ? `Começa em ${c.starts_at.slice(8, 10)}/${c.starts_at.slice(5, 7)}` : null, c.format ? FORMATOS[c.format] : null].filter(Boolean).join(' · '),
      lessons: aulas.filter((a) => a.course_id === c.id).map((a) => ({ id: String(a.id), title: a.title, body: a.body ?? '', video: a.video_url ?? '', done: Boolean(a.feita) })),
    })),
    messages: mensagens.map((m) => ({ id: String(m.id), title: m.title, body: m.body, date: m.dia, read: Boolean(m.lida) })),
    missions: missoes.map((m) => ({ date: m.dia, done: true, reflection: m.reflection })).reverse(),
    bible: ajuste('biblia') ?? { book: 'GEN', chapter: 1 },
    theme: ajuste('tema') ?? 'light',
    welcomed: Boolean(ajuste('boasvindas')) || livros.length > 0,
  };
}

/**
 * O dia conta (sequência, semana, turma) quando a pessoa lê, segue o plano da
 * Bíblia ou espalha a Palavra. Só abrir o app não conta. Uma vez por dia.
 */
async function contarDia(u: Usuario) {
  const hoje = hojeIso();
  const segunda = inicioDaSemana(hoje);
  await db.gravar('INSERT IGNORE INTO daily_missions (tenant_id, mission_date) VALUES (?, ?)', [u.tenant, hoje]);
  const novo = await transacao(async (tx) => {
    const missao = (await tx.uma('SELECT id FROM daily_missions WHERE tenant_id = ? AND mission_date = ?', [u.tenant, hoje]))!;
    const feita = await tx.gravar('INSERT IGNORE INTO mission_completions (tenant_id, user_id, mission_id) VALUES (?, ?, ?)', [u.tenant, u.id, missao.id]);
    if (!feita.afetadas) return false;
    await creditar(tx, u, 'daily_mission', PONTOS.missao, 'mission', hoje);
    const semana = (await tx.uma('SELECT COUNT(*) AS total FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? AND m.mission_date BETWEEN ? AND ?', [u.id, segunda, somarDias(segunda, 6)]))!;
    if (semana.total >= 7) await creditar(tx, u, 'perfect_week', PONTOS.semanaPerfeita, 'week', segunda);
    return true;
  });
  if (novo) await conferirTurmas(u, segunda);
}

/** Quando a turma bate a meta da semana, quem fez ao menos uma missão ganha. Uma vez por semana, mesmo em vários clubes. */
async function conferirTurmas(u: Usuario, segunda: string) {
  const turmas = await db.linhas(
    `SELECT m.club_id, COUNT(DISTINCT m.user_id) AS pessoas, COUNT(c.id) AS feitas FROM club_members eu JOIN clubs k ON k.id = eu.club_id AND k.status <> 'archived' JOIN club_members m ON m.club_id = eu.club_id AND m.status = 'active'
     LEFT JOIN (mission_completions c JOIN daily_missions d ON d.id = c.mission_id AND d.mission_date >= ?) ON c.user_id = m.user_id WHERE eu.user_id = ? AND eu.status = 'active' GROUP BY m.club_id`,
    [segunda, u.id],
  );
  for (const t of turmas) {
    if (t.pessoas < TURMA_MINIMA || t.feitas < t.pessoas * META_DA_TURMA) continue;
    const quem = await db.linhas("SELECT DISTINCT m.user_id AS id FROM club_members m JOIN mission_completions c ON c.user_id = m.user_id JOIN daily_missions d ON d.id = c.mission_id AND d.mission_date >= ? WHERE m.club_id = ? AND m.status = 'active'", [segunda, t.club_id]);
    for (const p of quem) await transacao((tx) => creditar(tx, { ...u, id: p.id }, 'manual', PONTOS.turma, 'turma', segunda));
  }
}

const salvarAjuste = (u: Usuario, chave: string, valor: unknown) =>
  db.gravar('INSERT INTO user_settings (tenant_id, user_id, setting_key, setting_value) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [u.tenant, u.id, chave, JSON.stringify(valor)]);

function lerCrop(valor: unknown): string {
  const c = (valor ?? {}) as Record<string, unknown>;
  const dentro = (campo: string, min: number, max: number) => {
    const n = Number(c[campo]);
    if (!Number.isFinite(n) || n < min || n > max) throw new Erro('Enquadramento inválido.');
    return Math.round(n * 1000) / 1000;
  };
  return JSON.stringify({ x: dentro('x', -1, 1), y: dentro('y', -1, 1), zoom: dentro('zoom', 1, 3), a: dentro('a', 0.2, 5) });
}

const isbnOuNulo = (dados: Dados): string | null => {
  const digitado = texto(dados, 'isbn', 'ISBN', { max: 20, obrigatorio: false });
  if (!digitado) return null;
  const isbn = lerIsbn(digitado);
  if (!isbn) throw new Erro('ISBN: confira os números, ou deixe em branco.');
  return isbn;
};

async function livroDaPessoa(consulta: Consulta, u: Usuario, dados: Dados, travar = false) {
  const livro = await consulta.uma(`SELECT * FROM user_books WHERE id = ? AND user_id = ? ${travar ? 'FOR UPDATE' : ''}`, [inteiro(dados, 'livro', 'Livro', ID), u.id]);
  if (!livro) throw new Erro('Livro não encontrado.', 404);
  return livro;
}

const semDuplicar = async <T,>(gravacao: Promise<T>): Promise<T> => {
  try {
    return await gravacao;
  } catch (erro) {
    if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') throw new Erro('Este livro já está na sua biblioteca.');
    throw erro;
  }
};

const ID = { min: 1, max: Number.MAX_SAFE_INTEGER };

/** Referência bíblica válida, com o id do livro no banco. */
async function lerVersiculo(dados: Dados) {
  const livro = BOOKS.find((b) => b.id === dados.livro);
  if (!livro) throw new Erro('Livro inválido.');
  const banco = (await db.uma("SELECT b.id, b.version_id FROM bible_books b JOIN bible_versions v ON v.id = b.version_id WHERE v.code = 'LIVRE' AND b.code = ?", [livro.id]))!;
  return { codigo: livro.id, livro: banco.id as number, versao: banco.version_id as number, capitulo: inteiro(dados, 'capitulo', 'Capítulo', { min: 1, max: livro.chapters }), versiculo: inteiro(dados, 'versiculo', 'Versículo', { min: 1, max: 176 }) };
}

const lerPrazo = (dados: Dados) => {
  const prazo = dataOuNulo(dados, 'prazo', 'Prazo');
  if (prazo && (prazo < hojeIso() || prazo > somarDias(hojeIso(), 1096))) throw new Erro('Escolha um prazo de hoje em diante, até três anos.');
  return prazo;
};

/** Datas da jornada. O meio-dia de São Paulo guarda o dia certo no banco, que vive em UTC. */
const meioDia = (dia: string | null) => (dia ? `${dia} 15:00:00` : null);
const lerInicio = (dados: Dados) => {
  const inicio = dataOuNulo(dados, 'inicio', 'Começo');
  if (inicio && (inicio < '1950-01-01' || inicio > somarDias(hojeIso(), 1096))) throw new Erro('Confira a data de começo.');
  return inicio;
};
const lerFim = (dados: Dados, inicio: string | null) => {
  const fim = dataOuNulo(dados, 'fim', 'Término');
  if (fim && fim > hojeIso()) throw new Erro('O término de um livro lido não pode ser no futuro.');
  if (fim && inicio && fim < inicio) throw new Erro('O término vem depois do começo.');
  return fim;
};

const dataDoPlano = (dados: Dados) => {
  const inicio = texto(dados, 'inicio', 'Início', { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || Number.isNaN(Date.parse(inicio)) || inicio < somarDias(hojeIso(), -366) || inicio > somarDias(hojeIso(), 31)) throw new Erro('Data de início inválida.');
  return inicio;
};

/** Livro da fila com data: ao começar, o prazo anda junto e as páginas por dia continuam as do plano. */
const COMECAR = 'finish_by = IF(start_on IS NOT NULL AND finish_by IS NOT NULL, DATE_ADD(?, INTERVAL DATEDIFF(finish_by, start_on) DAY), finish_by), start_on = NULL';

export const acoesDoAluno: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  ...acoesDoClube,
  ...acoesDeLembrete,
  ...acoesDeObjetivo,

  async livroAdicionar(dados, u) {
    const paginas = inteiro(dados, 'paginas', 'Total de páginas', { min: 1, max: 20_000 });
    const escolhido = statusNoBanco(opcao(dados, 'status', 'Status', ROTULOS));
    const atual = escolhido === 'concluido' ? paginas : (inteiroOuNulo(dados, 'pagina', 'Página atual', { max: paginas }) ?? 0);
    const status = atual === paginas ? 'concluido' : atual > 0 && escolhido === 'na_fila' ? 'em_jornada' : escolhido;
    const inicio = lerInicio(dados);
    const naAgenda = status === 'na_fila' && inicio !== null && inicio > hojeIso();
    const prazo = status === 'em_jornada' || naAgenda ? lerPrazo(dados) : null;
    if (naAgenda && (!prazo || prazo < inicio!)) throw new Erro('O término vem depois do começo.');
    if (['em_jornada', 'concluido'].includes(status) && inicio && inicio > hojeIso()) throw new Erro('Este livro já começou: escolha uma data até hoje.');
    const fim = status === 'concluido' ? lerFim(dados, inicio) : null;
    const { id } = await semDuplicar(db.gravar(
      `INSERT INTO user_books (tenant_id, user_id, isbn13, title, author, total_pages, current_page, status, started_at, finished_at, abandoned_at, start_on, finish_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, IF(? <> 'na_fila', COALESCE(?, UTC_TIMESTAMP()), NULL), IF(? = 'concluido', COALESCE(?, UTC_TIMESTAMP()), NULL), IF(? = 'abandonado', UTC_TIMESTAMP(), NULL), ?, ?)`,
      [u.tenant, u.id, isbnOuNulo(dados), texto(dados, 'titulo', 'Título', { max: 255 }), texto(dados, 'autor', 'Autor', { obrigatorio: false }) || null, paginas, atual, status, status, meioDia(inicio), status, meioDia(fim), status, naAgenda ? inicio : null, prazo],
    ));
    return { novo: String(id) };
  },

  async livroEditar(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    const paginas = inteiro(dados, 'paginas', 'Total de páginas', { min: Math.max(1, livro.current_page), max: 20_000 });
    await semDuplicar(db.gravar('UPDATE user_books SET title = ?, author = ?, isbn13 = ?, total_pages = ? WHERE id = ?', [texto(dados, 'titulo', 'Título', { max: 255 }), texto(dados, 'autor', 'Autor', { obrigatorio: false }) || null, isbnOuNulo(dados), paginas, livro.id]));
  },

  /** Começo e término, em qualquer situação: lido, em leitura ou com data para começar. */
  async livroJornada(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    const inicio = lerInicio(dados);
    const hoje = hojeIso();
    if (!inicio) throw new Erro('Escolha a data de começo.');
    if (livro.status === 'concluido') {
      if (inicio > hoje) throw new Erro('Este livro já foi lido: escolha uma data até hoje.');
      const fim = lerFim(dados, inicio);
      if (!fim) throw new Erro('Escolha a data de término.');
      await db.gravar('UPDATE user_books SET started_at = ?, finished_at = ? WHERE id = ?', [meioDia(inicio), meioDia(fim), livro.id]);
      return;
    }
    const prazo = lerPrazo(dados);
    if (!prazo) throw new Erro('Escolha a data de término.');
    if (prazo < inicio) throw new Erro('O término vem depois do começo.');
    if (inicio > hoje) await db.gravar("UPDATE user_books SET status = 'na_fila', start_on = ?, finish_by = ?, abandoned_at = NULL WHERE id = ?", [inicio, prazo, livro.id]);
    else await db.gravar("UPDATE user_books SET status = 'em_jornada', started_at = ?, start_on = NULL, finish_by = ?, abandoned_at = NULL WHERE id = ?", [meioDia(inicio), prazo, livro.id]);
  },

  async livroPrazo(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    // O prazo vem antes de terminar: é ele que faz o livro contar como lido no ano.
    if (livro.status === 'concluido') throw new Erro('Este livro já foi concluído.');
    await db.gravar('UPDATE user_books SET finish_by = ? WHERE id = ?', [lerPrazo(dados), livro.id]);
  },

  /** Grava o plano do fôlego: quem segue em leitura, quem espera com data e quem pausa. */
  async folegoOrganizar(dados, u) {
    const lista = Array.isArray(dados.livros) ? (dados.livros as Dados[]) : [];
    if (lista.length > 60) throw new Erro('São livros demais para organizar de uma vez.');
    const hoje = hojeIso();
    const livros = lista.map((l) => {
      const id = inteiro(l, 'livro', 'Livro', ID);
      const situacao = opcao(l, 'situacao', 'Situação', ['ler', 'fila', 'pausa']);
      const fim = situacao === 'pausa' ? null : lerPrazo(l);
      const inicio = situacao === 'fila' ? dataOuNulo(l, 'inicio', 'Início') : null;
      if (situacao !== 'pausa' && !fim) throw new Erro('Falta o prazo de um livro.');
      if (situacao === 'fila' && (!inicio || inicio < hoje || inicio > fim!)) throw new Erro('A data para começar não combina com o prazo.');
      return { id, situacao, inicio, fim };
    });
    if (new Set(livros.map((l) => l.id)).size !== livros.length) throw new Erro('Há um livro repetido no plano.');
    const folego = inteiroOuNulo(dados, 'folego', 'Fôlego', { min: 1, max: 1000 });
    await transacao(async (tx) => {
      for (const l of livros) {
        const livro = await livroDaPessoa(tx, u, { livro: l.id }, true);
        if (!['em_jornada', 'na_fila', 'pausado'].includes(livro.status)) throw new Erro('Um dos livros mudou. Abra o plano de novo.', 409);
        if (l.situacao === 'ler') await tx.gravar("UPDATE user_books SET status = 'em_jornada', started_at = COALESCE(started_at, UTC_TIMESTAMP()), start_on = NULL, finish_by = ? WHERE id = ?", [l.fim, l.id]);
        else if (l.situacao === 'fila') await tx.gravar("UPDATE user_books SET status = 'na_fila', start_on = ?, finish_by = ? WHERE id = ?", [l.inicio, l.fim, l.id]);
        else await tx.gravar("UPDATE user_books SET status = 'pausado', start_on = NULL, finish_by = NULL WHERE id = ?", [l.id]);
      }
    });
    if (folego) await acoesDoAluno.metaSalvar({ tipo: 'pages', valor: folego }, u);
  },

  async folegoManter(dados, u) {
    await salvarAjuste(u, 'folegoAceito', texto(dados, 'como', 'Situação', { max: 4000 }));
  },

  async livroExcluir(dados, u) {
    await db.gravar('DELETE FROM user_books WHERE id = ? AND user_id = ?', [inteiro(dados, 'livro', 'Livro', ID), u.id]);
  },

  async capaSalvar(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    if (dados.capa === null) await db.gravar('DELETE FROM book_covers WHERE user_book_id = ?', [livro.id]);
    else await db.gravar('INSERT INTO book_covers (user_id, user_book_id, data) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = UTC_TIMESTAMP()', [u.id, livro.id, lerJpeg(dados.capa)]);
  },

  async leituraRegistrar(dados, u) {
    const pagina = inteiro(dados, 'pagina', 'Página onde parou', { max: 20_000 });
    const minutos = inteiroOuNulo(dados, 'minutos', 'Minutos', { max: 1440 }) ?? 0;
    const leu = await transacao(async (tx) => {
      const livro = await livroDaPessoa(tx, u, dados, true);
      const alvo = Math.min(pagina, livro.total_pages ?? pagina);
      if (alvo === livro.current_page && !minutos) return false;
      const fim = livro.total_pages && alvo >= livro.total_pages;
      await tx.gravar('INSERT INTO reading_logs (tenant_id, user_id, user_book_id, page_from, page_to, pages_read, minutes, logged_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [u.tenant, u.id, livro.id, livro.current_page, alvo, Math.max(0, alvo - livro.current_page), minutos || null, hojeIso()]);
      await tx.gravar(
        `UPDATE user_books SET current_page = ?, status = ?, started_at = COALESCE(started_at, UTC_TIMESTAMP()), finished_at = ${fim ? 'COALESCE(finished_at, UTC_TIMESTAMP())' : 'NULL'}, abandoned_at = NULL, ${COMECAR} WHERE id = ?`,
        [alvo, fim ? 'concluido' : livro.status === 'pausado' ? 'pausado' : 'em_jornada', hojeIso(), livro.id],
      );
      return alvo > livro.current_page || minutos > 0;
    });
    if (leu) await contarDia(u);
  },

  async livroStatus(dados, u) {
    const status = statusNoBanco(opcao(dados, 'status', 'Status', ROTULOS));
    await db.gravar("UPDATE user_books SET status = ?, finished_at = IF(? = 'concluido', COALESCE(finished_at, UTC_TIMESTAMP()), NULL), abandoned_at = IF(? = 'abandonado', COALESCE(abandoned_at, UTC_TIMESTAMP()), NULL), " + (status === 'em_jornada' ? COMECAR : 'start_on = NULL') + ' WHERE id = ? AND user_id = ?', [status, status, status, ...(status === 'em_jornada' ? [hojeIso()] : []), inteiro(dados, 'livro', 'Livro', ID), u.id]);
  },

  async notaAdicionar(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    await db.gravar('INSERT INTO book_notes (tenant_id, user_book_id, user_id, page, body) VALUES (?, ?, ?, ?, ?)', [u.tenant, livro.id, u.id, livro.current_page, texto(dados, 'texto', 'Anotação', { max: 5000 })]);
  },

  /** Só a própria pessoa vê. */
  async missaoReflexao(dados, u) {
    const dia = texto(dados, 'dia', 'Dia', { max: 10 });
    const feita = await db.uma('SELECT c.id FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE c.user_id = ? AND m.mission_date = ?', [u.id, dia]);
    if (!feita) throw new Erro('Leia, siga o plano ou espalhe a Palavra antes de escrever.');
    await db.gravar('UPDATE mission_completions SET reflection = ? WHERE id = ?', [texto(dados, 'texto', 'Reflexão', { max: 5000, obrigatorio: false }) || null, feita.id]);
  },

  /** Compartilhar uma conquista vale o mesmo ponto do dia que compartilhar um versículo. */
  async conquistaCompartilhar(_dados, u) {
    await transacao((tx) => creditar(tx, u, 'daily_mission', PONTOS.espalhe, 'share', hojeIso()));
  },

  /** Perfil do app ou da igreja nas redes: uma vez por mês cada. */
  async perfilCompartilhar(dados, u) {
    const qual = opcao(dados, 'qual', 'Perfil', ['app', 'igreja'] as const);
    if (!(await perfisParaPartilhar(u)).some((p) => p.kind === qual)) throw new Erro('Este perfil ainda não tem link.', 404);
    await transacao((tx) => creditar(tx, u, 'manual', qual === 'app' ? PONTOS.perfilApp : PONTOS.perfilIgreja, `profile-${qual}`, hojeIso().slice(0, 7)));
  },

  /** Espalhe a Palavra: vale uma vez por dia, seja qual for o versículo. */
  async versiculoCompartilhar(dados, u) {
    const v = await lerVersiculo(dados);
    const hoje = hojeIso();
    await transacao(async (tx) => {
      await tx.gravar('INSERT IGNORE INTO verse_shares (tenant_id, user_id, shared_on, book_code, chapter, verse) VALUES (?, ?, ?, ?, ?, ?)', [u.tenant, u.id, hoje, v.codigo, v.capitulo, v.versiculo]);
      await creditar(tx, u, 'daily_mission', PONTOS.espalhe, 'share', hoje);
    });
    await contarDia(u);
  },

  async celebrado(dados, u) {
    const ids = (Array.isArray(dados.ids) ? dados.ids : []).map(Number).filter(Number.isSafeInteger).slice(0, 50);
    const metas = (Array.isArray(dados.ids) ? dados.ids : []).map((i) => Number(/^g(\d{1,15})$/.exec(String(i))?.[1])).filter(Number.isSafeInteger).slice(0, 50);
    if (metas.length) await db.gravar('UPDATE goals SET celebrated_at = UTC_TIMESTAMP() WHERE user_id = ? AND done_at IS NOT NULL AND id IN (?)', [u.id, metas]);
    if (ids.length) await db.gravar('UPDATE user_achievements SET celebrated_at = UTC_TIMESTAMP() WHERE user_id = ? AND id IN (?)', [u.id, ids]);
  },

  async planoComecar(dados, u) {
    const inicio = dataDoPlano(dados);
    await db.gravar('DELETE FROM user_plan_checks WHERE user_id = ? AND plan_year = ?', [u.id, Number(inicio.slice(0, 4))]);
    await salvarAjuste(u, 'plano', { inicio });
  },

  async planoMarcar(dados, u) {
    const dia = inteiro(dados, 'dia', 'Dia', { min: 1, max: DIAS_DO_PLANO });
    const ajuste = lerJson((await db.uma("SELECT setting_value AS v FROM user_settings WHERE user_id = ? AND setting_key = 'plano'", [u.id]))?.v) as { inicio?: string } | null;
    if (!ajuste?.inicio) throw new Erro('Comece o plano antes de marcar.');
    const ano = Number(ajuste.inicio.slice(0, 4));
    if (dados.lido === false) await db.gravar('DELETE FROM user_plan_checks WHERE user_id = ? AND plan_year = ? AND day_number = ?', [u.id, ano, dia]);
    else {
      await transacao(async (tx) => {
        await tx.gravar('INSERT IGNORE INTO user_plan_checks (tenant_id, user_id, plan_year, day_number) VALUES (?, ?, ?, ?)', [u.tenant, u.id, ano, dia]);
        // Pontos por dia em que leu, não por dia marcado: recuperar dez de uma vez vale uma vez.
        await creditar(tx, u, 'daily_mission', PONTOS.plano, 'plan', hojeIso());
      });
      await contarDia(u);
    }
  },

  async versiculoDestacar(dados, u) {
    const v = await lerVersiculo(dados);
    // Vários de uma vez, quando a pessoa marca um trecho.
    const lista = Array.isArray(dados.versiculos) ? [...new Set(dados.versiculos.slice(0, 176))].map((n) => inteiro({ n }, 'n', 'Versículo', { min: 1, max: 176 })) : [v.versiculo];
    if (!lista.length) return;
    const cor = dados.cor === null ? null : opcao(dados, 'cor', 'Cor', ['agua', 'folha', 'coral'] as const);
    await transacao(async (tx) => {
      await tx.uma('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
      await tx.gravar('DELETE FROM bible_highlights WHERE user_id = ? AND book_id = ? AND chapter = ? AND verse_start IN (?)', [u.id, v.livro, v.capitulo, lista]);
      for (const n of cor ? lista : []) await tx.gravar('INSERT INTO bible_highlights (tenant_id, user_id, version_id, book_id, chapter, verse_start, verse_end, color_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [u.tenant, u.id, v.versao, v.livro, v.capitulo, n, n, cor]);
    });
  },

  async versiculoAnotar(dados, u) {
    const v = await lerVersiculo(dados);
    const nota = texto(dados, 'texto', 'Anotação', { max: 5000, obrigatorio: false });
    await transacao(async (tx) => {
      await tx.uma('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
      await tx.gravar('DELETE FROM bible_notes WHERE user_id = ? AND book_id = ? AND chapter = ? AND verse_start = ?', [u.id, v.livro, v.capitulo, v.versiculo]);
      if (nota) await tx.gravar('INSERT INTO bible_notes (tenant_id, user_id, version_id, book_id, chapter, verse_start, verse_end, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [u.tenant, u.id, v.versao, v.livro, v.capitulo, v.versiculo, v.versiculo, nota]);
    });
  },

  async livroAvaliar(dados, u) {
    const livro = await livroDaPessoa(db, u, dados);
    await db.gravar('UPDATE user_books SET rating = ? WHERE id = ?', [dados.nota === null ? null : inteiro(dados, 'nota', 'Nota', { min: 1, max: 5 }), livro.id]);
  },

  /** Link pessoal para indicar o app. Só a liderança tem. */
  async indicacao(_dados, u) {
    if (u.papel === 'aluno') throw new Erro('Só a liderança indica o app.', 403);
    const codigo = await codigoDeIndicacao(u);
    return { caminho: `/indicacao/${codigo}`, total: (await db.uma('SELECT COUNT(*) AS n FROM users WHERE referred_by = ? AND tenant_id = ? AND deleted_at IS NULL', [u.id, u.tenant]))!.n };
  },

  async eventoParticipar(dados, u) {
    const alvo = inteiro(dados, 'evento', 'Evento', ID);
    if (dados.vou === false) {
      await db.gravar("UPDATE enrollments SET status = 'cancelled' WHERE user_id = ? AND event_id = ? AND status = 'enrolled'", [u.id, alvo]);
      return;
    }
    await transacao(async (tx) => {
      const evento = await tx.uma(`SELECT v.id, v.capacity FROM events v WHERE v.id = ? AND v.tenant_id = ? AND ${EVENTO_ABERTO} AND COALESCE(v.ends_at, v.starts_at + INTERVAL 3 HOUR) > UTC_TIMESTAMP() FOR UPDATE`, [alvo, u.tenant, u.igreja, u.papel]);
      if (!evento) throw new Erro('Este evento não está aberto para você.');
      const { total } = (await tx.uma("SELECT COUNT(*) AS total FROM enrollments WHERE event_id = ? AND status IN ('enrolled','attended') AND user_id <> ?", [evento.id, u.id]))!;
      if (evento.capacity && total >= evento.capacity) throw new Erro('As vagas deste evento acabaram.');
      await tx.gravar("INSERT INTO enrollments (tenant_id, user_id, event_id, status) VALUES (?, ?, ?, 'enrolled') ON DUPLICATE KEY UPDATE status = IF(status = 'attended', 'attended', 'enrolled')", [u.tenant, u.id, evento.id]);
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
    if (dados.foto === null) {
      await db.gravar('DELETE FROM user_photos WHERE user_id = ?', [u.id]);
      await db.gravar('UPDATE users SET avatar_crop = NULL WHERE id = ?', [u.id]);
      return;
    }
    const imagem = lerJpeg(dados.foto);
    await db.gravar('UPDATE users SET avatar_crop = ? WHERE id = ?', [lerCrop(dados.crop), u.id]);
    await db.gravar("INSERT INTO user_photos (tenant_id, user_id, mime_type, data) VALUES (?, ?, 'image/jpeg', ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = UTC_TIMESTAMP()", [u.tenant, u.id, imagem]);
  },

  async fotoEnquadrar(dados, u) {
    await db.gravar('UPDATE users SET avatar_crop = ? WHERE id = ?', [lerCrop(dados.crop), u.id]);
  },

  async boasVindasConcluir(_dados, u) {
    await salvarAjuste(u, 'boasvindas', true);
  },

  clubeEntrar: (dados, u) => entrarNoClube(u, texto(dados, 'codigo', 'Código do convite', { max: 40 })),

  async clubeParticipar(dados, u) {
    const clube = await db.uma(`SELECT c.invite_code FROM clubs c WHERE c.id = ? AND c.tenant_id = ? AND ${CLUBE_ABERTO} AND NOT EXISTS (SELECT 1 FROM club_members eu WHERE eu.club_id = c.id AND eu.user_id = ? AND eu.status = 'removed')`, [inteiro(dados, 'clube', 'Clube', ID), u.tenant, u.igreja, u.papel, u.id]);
    if (!clube) throw new Erro('Este clube não está aberto para você.', 404);
    await entrarNoClube(u, clube.invite_code);
  },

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
