import { randomInt } from 'node:crypto';
import { db, transacao, type Consulta, type Linha, type Params } from '../lib/db';
import { hojeIso, localParaUtc, somarDias, utcParaLocal } from '../lib/datas';
import { criarLinkDeAcesso, emailDoMaster, encerrarSessoes, type Usuario } from './conta';
import { TIPOS_COM_DATA } from '../lib/eventos';
import { TIPOS_DE_CLUBE } from '../lib/clubes';
import { apagarImagem, guardarImagem } from './imagens';
import { dataOuNulo, email, Erro, inteiro, inteiroOuNulo, opcao, texto, type Dados } from './http';

/**
 * Ações do painel. Regra única de acesso: o master vê tudo; o moderador só vê
 * e edita o que é das igrejas da região dele. O filtro acontece sempre aqui.
 */

const ID = { min: 1, max: Number.MAX_SAFE_INTEGER };
const id = (dados: Dados, campo = 'id') => inteiro(dados, campo, 'Registro', ID);

function daRegiao(u: Usuario, coluna: string): { sql: string; params: Params } {
  if (u.regiao === null) return { sql: '1 = 1', params: [] };
  return u.regiao.length ? { sql: `${coluna} IN (?)`, params: [u.regiao] } : { sql: '1 = 0', params: [] };
}

function exigirMaster(u: Usuario) {
  if (u.papel !== 'master') throw new Erro('Só o master pode fazer isso.', 403);
}

/** Valida a igreja escolhida. Só o master pode deixar "todas as igrejas" (null). */
async function igrejaPermitida(u: Usuario, igreja: number | null): Promise<number | null> {
  if (igreja === null) {
    if (u.papel !== 'master') throw new Erro('Escolha a igreja.');
    return null;
  }
  if (u.regiao && !u.regiao.includes(igreja)) throw new Erro('Esta igreja não é da sua região.', 403);
  if (!(await db.uma('SELECT id FROM churches WHERE id = ? AND tenant_id = ?', [igreja, u.tenant]))) throw new Erro('Igreja não encontrada.', 404);
  return igreja;
}

const registrar = (consulta: Consulta, u: Usuario, acao: string, alvo: number | null, detalhe = '') =>
  consulta.gravar('INSERT INTO audit_log (tenant_id, actor_id, action, target_id, detail) VALUES (?, ?, ?, ?, ?)', [u.tenant, u.id, acao, alvo, detalhe.slice(0, 255) || null]);

/** Pessoa que `u` pode gerir. Moderador só alcança alunos da região. */
async function pessoaPermitida(u: Usuario, pessoa: number): Promise<Linha> {
  const regiao = daRegiao(u, 'p.church_id');
  const linha = await db.uma(`SELECT p.* FROM users p WHERE p.id = ? AND p.tenant_id = ? AND p.deleted_at IS NULL AND ${regiao.sql} ${u.papel === 'master' ? '' : "AND p.role = 'aluno'"}`, [pessoa, u.tenant, ...regiao.params]);
  if (!linha) throw new Erro('Pessoa não encontrada.', 404);
  return linha;
}

/** Curso ou clube que `u` pode editar. */
async function itemEditavel(u: Usuario, tabela: 'courses' | 'clubs' | 'events', item: number): Promise<Linha> {
  const regiao = daRegiao(u, 'church_id');
  const linha = await db.uma(`SELECT * FROM ${tabela} WHERE id = ? AND tenant_id = ? AND ${regiao.sql}`, [item, u.tenant, ...regiao.params]);
  if (!linha) throw new Erro('Não encontrado na sua região.', 404);
  return linha;
}

const NOME_DO_STATUS: Record<string, string> = { na_fila: 'Na fila', em_jornada: 'Em jornada', concluido: 'Concluído', pausado: 'Pausado', abandonado: 'Abandonado' };
const ATIVIDADE = `SELECT user_id, logged_on AS dia FROM reading_logs WHERE logged_on >= ?
  UNION SELECT c.user_id, m.mission_date AS dia FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id WHERE m.mission_date >= ?`;

async function regiaoDoModerador(u: Usuario, dados: Dados): Promise<number[]> {
  const igrejas = [...new Set((Array.isArray(dados.regiao) ? dados.regiao : []).map(Number))];
  if (!igrejas.length) throw new Erro('Escolha ao menos uma igreja para o moderador.');
  const { total } = (await db.uma('SELECT COUNT(*) AS total FROM churches WHERE tenant_id = ? AND id IN (?)', [u.tenant, igrejas]))!;
  if (total !== igrejas.length) throw new Erro('Igreja não encontrada.');
  return igrejas;
}

async function gravarRegiao(tx: Consulta, u: Usuario, pessoa: number, igrejas: number[]) {
  await tx.gravar('DELETE FROM moderator_churches WHERE user_id = ?', [pessoa]);
  for (const igreja of igrejas) await tx.gravar('INSERT INTO moderator_churches (tenant_id, user_id, church_id) VALUES (?, ?, ?)', [u.tenant, pessoa, igreja]);
}

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const novoCodigo = () => Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

function linkOuNulo(dados: Dados, campo: string, rotulo: string): string | null {
  const valor = texto(dados, campo, rotulo, { max: 500, obrigatorio: false });
  if (valor && !(URL.canParse(valor) && new URL(valor).protocol === 'https:')) throw new Erro(`${rotulo}: use um link que comece com https://`);
  return valor || null;
}

function dataHora(dados: Dados, campo: string, rotulo: string, obrigatorio = true): string | null {
  const valor = texto(dados, campo, rotulo, { max: 16, obrigatorio });
  if (!valor) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor) || Number.isNaN(Date.parse(`${valor}:00Z`))) throw new Erro(`${rotulo}: data inválida.`);
  return localParaUtc(valor);
}

export const acoesDoPainel: Record<string, (dados: Dados, u: Usuario) => Promise<unknown>> = {
  async inicio(_dados, u) {
    const regiao = daRegiao(u, 'id');
    return {
      usuario: { nome: u.nome, papel: u.papel },
      igrejas: await db.linhas(`SELECT id, name AS nome, city AS cidade, state AS uf, is_active AS ativa, social_url AS perfil FROM churches WHERE tenant_id = ? AND ${regiao.sql} ORDER BY state, city, name`, [u.tenant, ...regiao.params]),
    };
  },

  async resumo(dados, u) {
    const igreja = inteiroOuNulo(dados, 'igreja', 'Igreja', ID);
    if (igreja) await igrejaPermitida(u, igreja);
    const filtro = igreja ? { sql: 'p.church_id = ?', params: [igreja] as Params } : daRegiao(u, 'p.church_id');
    const alunos = `p.tenant_id = ? AND p.role = 'aluno' AND p.is_active = 1 AND p.deleted_at IS NULL AND ${filtro.sql}`;
    const base: Params = [u.tenant, ...filtro.params];
    const hoje = hojeIso();
    const ha7 = somarDias(hoje, -6);
    const ha30 = somarDias(hoje, -29);
    const [totais, serie, igrejas, parados, cursos, estantes] = await Promise.all([
      db.uma(
        `SELECT COUNT(*) AS alunos, COALESCE(SUM(p.created_at >= ?), 0) AS novos,
           (SELECT COUNT(DISTINCT a.user_id) FROM (${ATIVIDADE}) a JOIN users p ON p.id = a.user_id WHERE ${alunos}) AS ativos,
           (SELECT COALESCE(SUM(r.pages_read), 0) FROM reading_logs r JOIN users p ON p.id = r.user_id WHERE r.logged_on >= ? AND ${alunos}) AS paginas,
           (SELECT COUNT(*) FROM mission_completions c JOIN daily_missions m ON m.id = c.mission_id JOIN users p ON p.id = c.user_id WHERE m.mission_date >= ? AND ${alunos}) AS missoes,
           (SELECT COUNT(*) FROM user_books b JOIN users p ON p.id = b.user_id WHERE b.finished_at >= ? AND ${alunos}) AS livros
         FROM users p WHERE ${alunos}`,
        [ha30, ha7, ha7, ...base, ha30, ...base, ha30, ...base, ha30, ...base, ...base],
      ),
      db.linhas(`SELECT a.dia, COUNT(DISTINCT a.user_id) AS total FROM (${ATIVIDADE}) a JOIN users p ON p.id = a.user_id WHERE ${alunos} GROUP BY a.dia`, [ha30, ha30, ...base]),
      db.linhas(
        `SELECT c.id, c.name AS nome, c.city AS cidade, c.state AS uf, COUNT(p.id) AS alunos, COUNT(a.user_id) AS ativos, COALESCE(SUM(r.paginas), 0) AS paginas
         FROM churches c LEFT JOIN users p ON p.church_id = c.id AND p.role = 'aluno' AND p.is_active = 1 AND p.deleted_at IS NULL
         LEFT JOIN (SELECT DISTINCT user_id FROM (${ATIVIDADE}) x) a ON a.user_id = p.id
         LEFT JOIN (SELECT user_id, SUM(pages_read) AS paginas FROM reading_logs WHERE logged_on >= ? GROUP BY user_id) r ON r.user_id = p.id
         WHERE c.tenant_id = ? AND ${igreja ? 'c.id = ?' : daRegiao(u, 'c.id').sql} GROUP BY c.id ORDER BY alunos DESC, c.name`,
        [ha7, ha7, ha30, u.tenant, ...filtro.params],
      ),
      db.linhas(
        `SELECT p.id, p.name AS nome, p.phone AS telefone, c.name AS igreja, c.city AS cidade, ult.dia AS ultima
         FROM users p LEFT JOIN churches c ON c.id = p.church_id LEFT JOIN (SELECT user_id, MAX(dia) AS dia FROM (${ATIVIDADE}) x GROUP BY user_id) ult ON ult.user_id = p.id
         WHERE ${alunos} AND p.created_at < ? AND (ult.dia IS NULL OR ult.dia < ?) ORDER BY ult.dia IS NULL, ult.dia LIMIT 8`,
        ['2000-01-01', '2000-01-01', ...base, somarDias(hoje, -13), somarDias(hoje, -13)],
      ),
      db.linhas(
        `SELECT co.id, co.title AS titulo, COUNT(DISTINCT e.user_id) AS inscritos, (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = co.id) AS aulas, COUNT(f.lesson_id) AS feitas
         FROM courses co JOIN enrollments e ON e.course_id = co.id AND e.status IN ('enrolled','attended') JOIN users p ON p.id = e.user_id
         LEFT JOIN course_lessons cl ON cl.course_id = co.id LEFT JOIN lesson_completions f ON f.lesson_id = cl.id AND f.user_id = e.user_id
         WHERE co.status <> 'archived' AND ${alunos} GROUP BY co.id ORDER BY inscritos DESC LIMIT 6`,
        base,
      ),
      db.linhas(`SELECT b.status, COUNT(*) AS total, SUM(b.current_page) AS lidas, SUM(b.total_pages) AS paginas FROM user_books b JOIN users p ON p.id = b.user_id WHERE ${alunos} GROUP BY b.status`, base),
    ]);
    const porDia = new Map(serie.map((s) => [s.dia, Number(s.total)]));
    return {
      livros: Object.fromEntries(estantes.map((e) => [NOME_DO_STATUS[e.status], Number(e.total)])),
      paginas: { lidas: estantes.reduce((n, e) => n + Number(e.lidas), 0), total: estantes.reduce((n, e) => n + Number(e.paginas), 0) },
      totais: Object.fromEntries(Object.entries(totais!).map(([k, v]) => [k, Number(v)])),
      serie: Array.from({ length: 30 }, (_, i) => somarDias(ha30, i)).map((dia) => ({ dia, total: porDia.get(dia) ?? 0 })),
      igrejas: igrejas.map((i) => ({ ...i, paginas: Number(i.paginas) })),
      parados,
      cursos: cursos.map((c) => ({ id: c.id, titulo: c.titulo, inscritos: c.inscritos, progresso: c.aulas && c.inscritos ? Math.round((c.feitas / (c.aulas * c.inscritos)) * 100) : 0 })),
    };
  },

  async pessoas(dados, u) {
    const igreja = inteiroOuNulo(dados, 'igreja', 'Igreja', { min: 0, max: ID.max });
    const papel = u.papel === 'master' && dados.papel === 'moderador' ? 'moderador' : 'aluno';
    const busca = texto(dados, 'busca', 'Busca', { max: 80, obrigatorio: false }).replace(/[\\%_]/g, '\\$&');
    const regiao = papel === 'moderador' ? { sql: '1 = 1', params: [] as Params } : daRegiao(u, 'p.church_id');
    const onde = [`p.tenant_id = ? AND p.deleted_at IS NULL AND p.role = ? AND ${regiao.sql}`];
    const params: Params = [u.tenant, papel, ...regiao.params];
    if (busca) { onde.push('(p.name LIKE ? OR p.email LIKE ?)'); params.push(`%${busca}%`, `%${busca}%`); }
    if (igreja === 0) onde.push('p.church_id IS NULL');
    else if (igreja && papel === 'aluno') { onde.push('p.church_id = ?'); params.push(igreja); }
    else if (igreja) { onde.push('EXISTS (SELECT 1 FROM moderator_churches mc WHERE mc.user_id = p.id AND mc.church_id = ?)'); params.push(igreja); }
    const pagina = inteiroOuNulo(dados, 'pagina', 'Página', { min: 0, max: 10_000 }) ?? 0;
    const [contagem, linhas] = await Promise.all([
      db.uma(`SELECT COUNT(*) AS total FROM users p WHERE ${onde.join(' AND ')}`, params),
      db.linhas(
        `SELECT p.id, p.name AS nome, p.email, p.staff_title AS cargo, p.is_active AS ativo, p.total_points AS pontos, p.last_seen_at AS visto, p.password_hash IS NULL AS pendente, c.name AS igreja, c.city AS cidade,
           (SELECT GROUP_CONCAT(CONCAT(rc.name, ' · ', rc.city) ORDER BY rc.city SEPARATOR ', ') FROM moderator_churches mc JOIN churches rc ON rc.id = mc.church_id WHERE mc.user_id = p.id) AS regiao
         FROM users p LEFT JOIN churches c ON c.id = p.church_id WHERE ${onde.join(' AND ')} ORDER BY p.name LIMIT 50 OFFSET ?`,
        [...params, pagina * 50],
      ),
    ]);
    return { total: contagem!.total, pessoas: linhas };
  },

  async pessoa(dados, u) {
    const p = await pessoaPermitida(u, id(dados));
    const [regiao, livros, atividade, cursos, clubes] = await Promise.all([
      db.linhas('SELECT church_id FROM moderator_churches WHERE user_id = ?', [p.id]),
      db.linhas('SELECT title AS titulo, author AS autor, current_page AS pagina, total_pages AS paginas, status FROM user_books WHERE user_id = ? ORDER BY updated_at DESC LIMIT 12', [p.id]),
      db.uma(`SELECT COUNT(DISTINCT dia) AS dias, MAX(dia) AS ultima FROM (${ATIVIDADE}) a WHERE user_id = ?`, [somarDias(hojeIso(), -29), somarDias(hojeIso(), -29), p.id]),
      db.linhas("SELECT co.title AS titulo, (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = co.id) AS aulas, (SELECT COUNT(*) FROM lesson_completions f JOIN course_lessons l ON l.id = f.lesson_id WHERE f.user_id = e.user_id AND l.course_id = co.id) AS feitas FROM enrollments e JOIN courses co ON co.id = e.course_id WHERE e.user_id = ? AND e.status IN ('enrolled','attended')", [p.id]),
      db.linhas("SELECT c.name AS nome FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ? AND m.status = 'active'", [p.id]),
    ]);
    return {
      id: p.id, nome: p.name, email: p.email, telefone: p.phone ?? '', papel: p.role, cargo: p.staff_title, igreja: p.church_id, ativo: Boolean(p.is_active), pendente: !p.password_hash,
      pontos: p.total_points, desde: p.created_at, regiao: regiao.map((r) => r.church_id), livros, atividade, cursos, clubes: clubes.map((c) => c.nome),
    };
  },

  async pessoaSalvar(dados, u) {
    const nova = dados.id == null;
    const atual = nova ? null : await pessoaPermitida(u, id(dados));
    if (atual?.role === 'master') throw new Erro('O master edita os próprios dados no perfil.');
    const papel = u.papel === 'master' ? opcao(dados, 'papel', 'Perfil', ['aluno', 'moderador'] as const) : 'aluno';
    const nome = texto(dados, 'nome', 'Nome', { max: 120 });
    const telefone = texto(dados, 'telefone', 'WhatsApp', { max: 32, obrigatorio: false }) || null;
    const endereco = nova ? email(dados) : null;
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const cargo = papel === 'moderador' ? opcao(dados, 'cargo', 'Função', ['lider', 'secretaria'] as const) : null;
    const regiao = papel === 'moderador' ? await regiaoDoModerador(u, dados) : [];
    const ativo = nova || dados.ativo !== false;
    if (nova && endereco === emailDoMaster()) throw new Erro('Este e-mail é do master.');
    return transacao(async (tx) => {
      let pessoa = atual?.id as number;
      if (nova) {
        try {
          pessoa = (await tx.gravar('INSERT INTO users (tenant_id, name, email, phone, role, staff_title, church_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [u.tenant, nome, endereco, telefone, papel, cargo, igreja])).id;
        } catch (erro) {
          if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') throw new Erro('Já existe uma conta com este e-mail.');
          throw erro;
        }
      } else {
        await tx.gravar('UPDATE users SET name = ?, phone = ?, role = ?, staff_title = ?, church_id = ?, is_active = ? WHERE id = ?', [nome, telefone, papel, cargo, igreja, ativo ? 1 : 0, pessoa]);
        // Mudou o perfil ou perdeu o acesso: sai de todos os aparelhos agora.
        if (papel !== atual!.role || !ativo) await encerrarSessoes(tx, pessoa);
      }
      await gravarRegiao(tx, u, pessoa, regiao);
      await registrar(tx, u, nova ? 'pessoa.criar' : 'pessoa.editar', pessoa, `${papel}${ativo ? '' : ' desativado'}`);
      return { id: pessoa, link: nova ? await criarLinkDeAcesso(tx, u.tenant, pessoa) : undefined };
    });
  },

  async pessoaLink(dados, u) {
    const p = await pessoaPermitida(u, id(dados));
    if (p.role === 'master') throw new Erro('O master troca a senha no próprio perfil.');
    if (!p.is_active) throw new Erro('Reative a pessoa antes de gerar o link.');
    await registrar(db, u, 'pessoa.link', p.id);
    return { link: await criarLinkDeAcesso(db, u.tenant, p.id) };
  },

  async igrejaSalvar(dados, u) {
    exigirMaster(u);
    const valores = [texto(dados, 'nome', 'Nome', { max: 120 }), texto(dados, 'cidade', 'Cidade', { max: 120 }), texto(dados, 'uf', 'UF', { max: 2 }).toUpperCase(), dados.ativa === false ? 0 : 1, linkOuNulo(dados, 'perfil', 'Perfil da igreja')];
    if (!/^[A-Z]{2}$/.test(String(valores[2]))) throw new Erro('UF: use duas letras.');
    try {
      if (dados.id == null) await db.gravar('INSERT INTO churches (name, city, state, is_active, social_url, tenant_id) VALUES (?, ?, ?, ?, ?, ?)', [...valores, u.tenant]);
      else await db.gravar('UPDATE churches SET name = ?, city = ?, state = ?, is_active = ?, social_url = ? WHERE id = ? AND tenant_id = ?', [...valores, id(dados), u.tenant]);
    } catch (erro) {
      if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') throw new Erro('Esta igreja já está cadastrada.');
      throw erro;
    }
  },

  async cursos(_dados, u) {
    const regiao = daRegiao(u, 'c.church_id');
    const linhas = await db.linhas(
      `SELECT c.id, c.title AS titulo, c.status, c.capacity AS vagas, c.church_id AS igreja, i.name AS igrejaNome, i.city AS cidade,
         (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS aulas, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('enrolled','attended')) AS inscritos
       FROM courses c LEFT JOIN churches i ON i.id = c.church_id WHERE c.tenant_id = ? AND (c.church_id IS NULL OR ${regiao.sql}) ORDER BY FIELD(c.status, 'open', 'draft', 'closed', 'archived'), c.id DESC`,
      [u.tenant, ...regiao.params],
    );
    return linhas.map((c) => ({ ...c, editavel: u.papel === 'master' || c.igreja !== null }));
  },

  async curso(dados, u) {
    const c = await itemEditavel(u, 'courses', id(dados));
    const [aulas, inscritos] = await Promise.all([
      db.linhas('SELECT id, title AS titulo, body AS texto, video_url AS video FROM course_lessons WHERE course_id = ? ORDER BY position, id', [c.id]),
      db.linhas("SELECT p.id, p.name AS nome, (SELECT COUNT(*) FROM lesson_completions f JOIN course_lessons l ON l.id = f.lesson_id WHERE f.user_id = p.id AND l.course_id = e.course_id) AS feitas FROM enrollments e JOIN users p ON p.id = e.user_id WHERE e.course_id = ? AND e.status IN ('enrolled','attended') ORDER BY p.name", [c.id]),
    ]);
    return { id: c.id, capa: c.cover_url, titulo: c.title, descricao: c.description ?? '', formato: c.format ?? '', inicio: c.starts_at?.slice(0, 10) ?? '', vagas: c.capacity, igreja: c.church_id, status: c.status, aulas, inscritos };
  },

  async cursoSalvar(dados, u) {
    const novo = dados.id == null;
    const atual = novo ? null : await itemEditavel(u, 'courses', id(dados));
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const valores: Params = [igreja, texto(dados, 'titulo', 'Título'), texto(dados, 'descricao', 'Descrição', { max: 5000, obrigatorio: false }) || null, dados.formato ? opcao(dados, 'formato', 'Formato', ['online', 'presencial', 'hibrido']) : null, dataOuNulo(dados, 'inicio', 'Início'), inteiroOuNulo(dados, 'vagas', 'Vagas', { min: 1, max: 100_000 }), opcao(dados, 'status', 'Situação', ['draft', 'open', 'closed', 'archived'])];
    const capa = await guardarImagem(u, dados.capa, atual?.cover_url ?? null);
    if (novo) return { id: (await db.gravar('INSERT INTO courses (church_id, title, description, format, starts_at, capacity, status, cover_url, tenant_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...valores, capa, u.tenant, u.id])).id };
    await db.gravar('UPDATE courses SET church_id = ?, title = ?, description = ?, format = ?, starts_at = ?, capacity = ?, status = ?, cover_url = ? WHERE id = ?', [...valores, capa, id(dados)]);
    return { id: id(dados) };
  },

  async aulaSalvar(dados, u) {
    const curso = await itemEditavel(u, 'courses', id(dados, 'curso'));
    const valores: Params = [texto(dados, 'titulo', 'Título da aula'), texto(dados, 'texto', 'Conteúdo', { max: 20_000, obrigatorio: false }) || null, linkOuNulo(dados, 'video', 'Vídeo')];
    if (dados.id == null) await db.gravar('INSERT INTO course_lessons (title, body, video_url, tenant_id, course_id, position) SELECT ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1 FROM course_lessons WHERE course_id = ?', [...valores, u.tenant, curso.id, curso.id]);
    else await db.gravar('UPDATE course_lessons SET title = ?, body = ?, video_url = ? WHERE id = ? AND course_id = ?', [...valores, id(dados), curso.id]);
  },

  async aulaExcluir(dados, u) {
    const curso = await itemEditavel(u, 'courses', id(dados, 'curso'));
    await db.gravar('DELETE FROM course_lessons WHERE id = ? AND course_id = ?', [id(dados), curso.id]);
  },

  async clubes(_dados, u) {
    const regiao = daRegiao(u, 'c.church_id');
    const linhas = await db.linhas(
      `SELECT c.id, c.category AS tipo, c.cover_url AS capa, c.name AS nome, c.book_title AS livro, c.capacity AS vagas, c.status, c.church_id AS igreja, i.name AS igrejaNome, i.city AS cidade,
         (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id AND m.status = 'active') AS membros
       FROM clubs c LEFT JOIN churches i ON i.id = c.church_id WHERE c.tenant_id = ? AND ${regiao.sql} ORDER BY FIELD(c.status, 'open', 'closed', 'archived'), c.name`,
      [u.tenant, ...regiao.params],
    );
    return linhas.map((c) => ({ ...c, editavel: true }));
  },

  async clube(dados, u) {
    const c = await itemEditavel(u, 'clubs', id(dados));
    const membros = await db.linhas("SELECT p.id, p.name AS nome FROM club_members m JOIN users p ON p.id = m.user_id WHERE m.club_id = ? AND m.status = 'active' ORDER BY p.name", [c.id]);
    const encontros = await db.linhas('SELECT * FROM club_meetings WHERE club_id = ? AND starts_at > UTC_TIMESTAMP() - INTERVAL 30 DAY ORDER BY starts_at', [c.id]);
    return { id: c.id, tipo: c.category, capa: c.cover_url, nome: c.name, descricao: c.description ?? '', livro: c.book_title ?? '', autor: c.book_author ?? '', cadencia: c.cadence ?? '', dia: c.weekday, formato: c.format ?? '', vagas: c.capacity, igreja: c.church_id, status: c.status, aberto: !c.is_private, codigo: c.invite_code, membros, encontros: encontros.map((e) => ({ id: e.id, titulo: e.title, inicio: utcParaLocal(e.starts_at), local: e.location ?? '', link: e.meeting_url ?? '', notas: e.notes ?? '' })) };
  },

  async clubeSalvar(dados, u) {
    const novo = dados.id == null;
    const atual = novo ? null : await itemEditavel(u, 'clubs', id(dados));
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const valores: Params = [igreja, texto(dados, 'nome', 'Nome', { max: 160 }), texto(dados, 'descricao', 'Descrição', { max: 5000, obrigatorio: false }) || null, texto(dados, 'livro', 'Livro', { max: 255, obrigatorio: false }) || null, texto(dados, 'autor', 'Autor', { obrigatorio: false }) || null, dados.cadencia ? opcao(dados, 'cadencia', 'Frequência', ['semanal', 'quinzenal', 'mensal']) : null, inteiroOuNulo(dados, 'dia', 'Dia', { max: 6 }), dados.formato ? opcao(dados, 'formato', 'Formato', ['online', 'presencial', 'hibrido']) : null, inteiroOuNulo(dados, 'vagas', 'Vagas', { min: 1, max: 100_000 }), opcao(dados, 'status', 'Situação', ['open', 'closed', 'archived']), dados.aberto === true ? 0 : 1, dados.tipo ? opcao(dados, 'tipo', 'Tipo', Object.keys(TIPOS_DE_CLUBE)) : (atual?.category ?? null)];
    valores.push(await guardarImagem(u, dados.capa, atual?.cover_url ?? null));
    if (novo) return { id: (await db.gravar('INSERT INTO clubs (church_id, name, description, book_title, book_author, cadence, weekday, format, capacity, status, is_private, category, cover_url, tenant_id, owner_id, invite_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...valores, u.tenant, u.id, novoCodigo()])).id };
    await db.gravar('UPDATE clubs SET church_id = ?, name = ?, description = ?, book_title = ?, book_author = ?, cadence = ?, weekday = ?, format = ?, capacity = ?, status = ?, is_private = ?, category = ?, cover_url = ? WHERE id = ?', [...valores, id(dados)]);
    return { id: id(dados) };
  },

  async encontroSalvar(dados, u) {
    const c = await itemEditavel(u, 'clubs', id(dados, 'clube'));
    const valores: Params = [texto(dados, 'titulo', 'Título'), dataHora(dados, 'inicio', 'Dia e hora'), texto(dados, 'local', 'Local', { max: 255, obrigatorio: false }) || null, linkOuNulo(dados, 'link', 'Link da reunião'), texto(dados, 'notas', 'O que ler ou levar', { max: 2000, obrigatorio: false }) || null];
    if (dados.id == null) await db.gravar('INSERT INTO club_meetings (title, starts_at, location, meeting_url, notes, tenant_id, club_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [...valores, u.tenant, c.id]);
    else await db.gravar('UPDATE club_meetings SET title = ?, starts_at = ?, location = ?, meeting_url = ?, notes = ? WHERE id = ? AND club_id = ?', [...valores, id(dados), c.id]);
  },

  async encontroExcluir(dados, u) {
    const c = await itemEditavel(u, 'clubs', id(dados, 'clube'));
    await db.gravar('DELETE FROM club_meetings WHERE id = ? AND club_id = ?', [id(dados), c.id]);
  },

  async eventos(_dados, u) {
    const regiao = daRegiao(u, 'v.church_id');
    const linhas = await db.linhas(
      `SELECT v.id, v.title AS titulo, v.kind AS tipo, v.cover_url AS capa, v.status, v.capacity AS vagas, v.starts_at, v.location AS local, v.church_id AS igreja, i.name AS igrejaNome, i.city AS cidade,
         (SELECT COUNT(*) FROM enrollments e WHERE e.event_id = v.id AND e.status IN ('enrolled','attended')) AS inscritos
       FROM events v LEFT JOIN churches i ON i.id = v.church_id WHERE v.tenant_id = ? AND (v.church_id IS NULL OR ${regiao.sql}) ORDER BY v.status = 'archived', v.starts_at < UTC_TIMESTAMP(), ABS(TIMESTAMPDIFF(MINUTE, v.starts_at, UTC_TIMESTAMP())) LIMIT 200`,
      [u.tenant, ...regiao.params],
    );
    return linhas.map(({ starts_at, ...v }) => ({ ...v, inicio: utcParaLocal(starts_at), editavel: u.papel === 'master' || v.igreja !== null }));
  },

  async evento(dados, u) {
    const v = await itemEditavel(u, 'events', id(dados));
    const inscritos = await db.linhas("SELECT p.id, p.name AS nome, e.status = 'attended' AS veio FROM enrollments e JOIN users p ON p.id = e.user_id WHERE e.event_id = ? AND e.status IN ('enrolled','attended') ORDER BY p.name", [v.id]);
    return { id: v.id, tipo: v.kind ?? '', capa: v.cover_url, titulo: v.title, descricao: v.description ?? '', inicio: utcParaLocal(v.starts_at), fim: v.ends_at ? utcParaLocal(v.ends_at) : '', local: v.location ?? '', link: v.event_url ?? '', vagas: v.capacity, igreja: v.church_id, status: v.status, inscritos };
  },

  async eventoSalvar(dados, u) {
    const novo = dados.id == null;
    const atual = novo ? null : await itemEditavel(u, 'events', id(dados));
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const inicio = dataHora(dados, 'inicio', 'Começa');
    const fim = dataHora(dados, 'fim', 'Termina', false);
    if (fim && fim <= inicio!) throw new Erro('O fim precisa ser depois do começo.');
    const valores: Params = [igreja, texto(dados, 'titulo', 'Título'), texto(dados, 'descricao', 'Descrição', { max: 5000, obrigatorio: false }) || null, inicio, fim, texto(dados, 'local', 'Local', { max: 255, obrigatorio: false }) || null, linkOuNulo(dados, 'link', 'Link'), inteiroOuNulo(dados, 'vagas', 'Vagas', { min: 1, max: 100_000 }), opcao(dados, 'status', 'Situação', ['draft', 'open', 'closed', 'archived']), opcao(dados, 'tipo', 'Formato', TIPOS_COM_DATA)];
    const capa = await guardarImagem(u, dados.capa, atual?.cover_url ?? null);
    if (novo) return { id: (await db.gravar('INSERT INTO events (church_id, title, description, starts_at, ends_at, location, event_url, capacity, status, kind, cover_url, tenant_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...valores, capa, u.tenant, u.id])).id };
    await db.gravar('UPDATE events SET church_id = ?, title = ?, description = ?, starts_at = ?, ends_at = ?, location = ?, event_url = ?, capacity = ?, status = ?, kind = ?, cover_url = ? WHERE id = ?', [...valores, capa, id(dados)]);
    return { id: id(dados) };
  },

  async eventoPresenca(dados, u) {
    const v = await itemEditavel(u, 'events', id(dados));
    await db.gravar("UPDATE enrollments SET status = ? WHERE event_id = ? AND user_id = ? AND status IN ('enrolled','attended')", [dados.veio === true ? 'attended' : 'enrolled', v.id, id(dados, 'pessoa')]);
  },

  /** Tela inicial do app: banners e link da lojinha. */
  async inicioDoApp(_dados, u) {
    exigirMaster(u);
    const [banners, loja, eventos, cursos] = await Promise.all([
      db.linhas('SELECT b.id, b.title AS titulo, b.image_url AS imagem, b.target_kind AS destino, b.target_ref AS alvo, b.starts_on AS inicio, b.ends_on AS fim, b.sort_order AS ordem, b.is_active AS ativo, b.church_id AS igreja, i.name AS igrejaNome, i.city AS cidade FROM banners b LEFT JOIN churches i ON i.id = b.church_id WHERE b.tenant_id = ? ORDER BY b.is_active DESC, b.sort_order, b.id DESC', [u.tenant]),
      db.uma("SELECT setting_value AS v FROM app_settings WHERE tenant_id = ? AND setting_key = 'loja'", [u.tenant]),
      db.linhas("SELECT id, title AS titulo FROM events WHERE tenant_id = ? AND status = 'open' AND COALESCE(ends_at, starts_at) > UTC_TIMESTAMP() ORDER BY starts_at LIMIT 100", [u.tenant]),
      db.linhas("SELECT id, title AS titulo FROM courses WHERE tenant_id = ? AND status = 'open' ORDER BY title LIMIT 100", [u.tenant]),
    ]);
    const perfil = await db.uma("SELECT setting_value AS v FROM app_settings WHERE tenant_id = ? AND setting_key = 'perfil'", [u.tenant]);
    return { banners, loja: loja?.v ?? '', perfil: perfil?.v ?? '', eventos, cursos };
  },

  async perfilDoAppSalvar(dados, u) {
    exigirMaster(u);
    const link = linkOuNulo(dados, 'link', 'Perfil do Mergulhando');
    if (link) await db.gravar("INSERT INTO app_settings (tenant_id, setting_key, setting_value) VALUES (?, 'perfil', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [u.tenant, link]);
    else await db.gravar("DELETE FROM app_settings WHERE tenant_id = ? AND setting_key = 'perfil'", [u.tenant]);
  },

  async lojaSalvar(dados, u) {
    exigirMaster(u);
    const link = linkOuNulo(dados, 'link', 'Link da lojinha');
    if (link) await db.gravar("INSERT INTO app_settings (tenant_id, setting_key, setting_value) VALUES (?, 'loja', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)", [u.tenant, link]);
    else await db.gravar("DELETE FROM app_settings WHERE tenant_id = ? AND setting_key = 'loja'", [u.tenant]);
  },

  async bannerSalvar(dados, u) {
    exigirMaster(u);
    const atual = dados.id == null ? null : await db.uma('SELECT * FROM banners WHERE id = ? AND tenant_id = ?', [id(dados), u.tenant]);
    if (dados.id != null && !atual) throw new Erro('Banner não encontrado.', 404);
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const titulo = texto(dados, 'titulo', 'Título');
    const destino = opcao(dados, 'destino', 'Ao tocar, abre', ['nenhum', 'evento', 'curso', 'loja', 'link']);
    let alvo: string | null = null;
    if (destino === 'link') {
      alvo = linkOuNulo(dados, 'alvo', 'Link');
      if (!alvo) throw new Erro('Preencha: Link.');
    } else if (destino === 'evento' || destino === 'curso') {
      alvo = String(id(dados, 'alvo'));
      if (!(await db.uma(`SELECT id FROM ${destino === 'evento' ? 'events' : 'courses'} WHERE id = ? AND tenant_id = ?`, [alvo, u.tenant]))) throw new Erro('Escolha o que o banner abre.');
    }
    const inicio = dataOuNulo(dados, 'inicio', 'Aparece a partir de');
    const fim = dataOuNulo(dados, 'fim', 'Some depois de');
    if (inicio && fim && fim < inicio) throw new Erro('A data final precisa ser depois da inicial.');
    const ordem = inteiroOuNulo(dados, 'ordem', 'Ordem', { min: 0, max: 999 }) ?? 0;
    const imagem = await guardarImagem(u, dados.capa, atual?.image_url ?? null);
    if (!imagem) throw new Erro('Escolha a imagem do banner.');
    const valores: Params = [igreja, titulo, imagem, destino, alvo, inicio, fim, ordem, dados.ativo === false ? 0 : 1];
    if (atual) await db.gravar('UPDATE banners SET church_id = ?, title = ?, image_url = ?, target_kind = ?, target_ref = ?, starts_on = ?, ends_on = ?, sort_order = ?, is_active = ? WHERE id = ?', [...valores, atual.id]);
    else await db.gravar('INSERT INTO banners (church_id, title, image_url, target_kind, target_ref, starts_on, ends_on, sort_order, is_active, tenant_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...valores, u.tenant]);
  },

  async bannerExcluir(dados, u) {
    exigirMaster(u);
    const b = await db.uma('SELECT id, image_url FROM banners WHERE id = ? AND tenant_id = ?', [id(dados), u.tenant]);
    if (!b) return;
    await db.gravar('DELETE FROM banners WHERE id = ?', [b.id]);
    await apagarImagem(u, b.image_url);
  },

  async clubeNovoCodigo(dados, u) {
    const c = await itemEditavel(u, 'clubs', id(dados));
    await db.gravar('UPDATE clubs SET invite_code = ? WHERE id = ?', [novoCodigo(), c.id]);
  },

  async clubeRemoverMembro(dados, u) {
    const c = await itemEditavel(u, 'clubs', id(dados));
    await db.gravar("UPDATE club_members SET status = 'removed' WHERE club_id = ? AND user_id = ?", [c.id, id(dados, 'pessoa')]);
  },

  async mensagens(_dados, u) {
    exigirMaster(u);
    return db.linhas(
      `SELECT m.id, m.title AS titulo, m.body AS texto, m.audience AS publico, m.sent_at AS enviada, c.name AS igreja, c.city AS cidade, COUNT(r.user_id) AS enviados, COUNT(r.read_at) AS lidos
       FROM messages m LEFT JOIN churches c ON c.id = m.church_id LEFT JOIN message_recipients r ON r.message_id = m.id WHERE m.tenant_id = ? GROUP BY m.id ORDER BY m.id DESC LIMIT 50`,
      [u.tenant],
    );
  },

  /** `contar` só devolve quantas pessoas receberiam. */
  async mensagemEnviar(dados, u) {
    exigirMaster(u);
    const publico = opcao(dados, 'publico', 'Para quem', ['todos', 'alunos', 'moderadores'] as const);
    const igreja = await igrejaPermitida(u, inteiroOuNulo(dados, 'igreja', 'Igreja', ID));
    const papeis = { todos: ['aluno', 'moderador'], alunos: ['aluno'], moderadores: ['moderador'] }[publico];
    const destino = `FROM users p WHERE p.tenant_id = ? AND p.is_active = 1 AND p.deleted_at IS NULL AND p.role IN (?)
      ${igreja ? "AND ((p.role = 'aluno' AND p.church_id = ?) OR (p.role = 'moderador' AND EXISTS (SELECT 1 FROM moderator_churches mc WHERE mc.user_id = p.id AND mc.church_id = ?)))" : ''}`;
    const params: Params = [u.tenant, papeis, ...(igreja ? [igreja, igreja] : [])];
    if (dados.contar === true) return { total: (await db.uma(`SELECT COUNT(*) AS total ${destino}`, params))!.total };
    const titulo = texto(dados, 'titulo', 'Título', { max: 140 });
    const corpo = texto(dados, 'texto', 'Mensagem', { max: 5000 });
    return transacao(async (tx) => {
      const mensagem = await tx.gravar('INSERT INTO messages (tenant_id, author_id, title, body, audience, church_id) VALUES (?, ?, ?, ?, ?, ?)', [u.tenant, u.id, titulo, corpo, publico, igreja]);
      const envio = await tx.gravar(`INSERT INTO message_recipients (tenant_id, message_id, user_id) SELECT p.tenant_id, ?, p.id ${destino}`, [mensagem.id, ...params]);
      if (!envio.afetadas) throw new Erro('Ninguém receberia esta mensagem. Revise o público.');
      return { total: envio.afetadas };
    });
  },
};
