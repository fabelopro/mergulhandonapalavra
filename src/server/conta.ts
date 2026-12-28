import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { db, transacao, type Consulta, type Linha } from '../lib/db';
import { PONTOS } from '../lib/pontos';
import { creditar } from './conquistas';
import { correioLigado, enviarEmail } from './correio';
import { Erro, email, inteiro, texto, type Dados } from './http';

export type Papel = 'master' | 'moderador' | 'aluno';
export interface Usuario {
  id: number;
  tenant: number;
  nome: string;
  email: string;
  papel: Papel;
  igreja: number | null;
  /** Igrejas que pode gerir. `null` = todas (master). */
  regiao: number[] | null;
}

/** Hoje só existe o Mergulhando. Com outros clientes, virá do subdomínio. */
export const TENANT = 1;
/** Variável do painel sem espaços nem aspas coladas por engano. */
const variavel = (nome: string) => (process.env[nome] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
export const emailDoMaster = () => variavel('MASTER_EMAIL').toLowerCase();
const COOKIE = 'mergulhando_sessao';
/** Contados do último uso: cada dia de uso renova o prazo. */
const DIAS_DE_SESSAO = 90;

// ---- Senha ----

const SCRYPT = { N: 2 ** 15, r: 8, p: 1 };
const derivar = (senha: string, sal: Buffer, { N, r, p }: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scrypt(senha.normalize('NFKC'), sal, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (erro, chave) => (erro ? reject(erro) : resolve(chave))));

export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, sal.toString('base64'), (await derivar(senha, sal, SCRYPT)).toString('base64')].join('$');
}

// Conta inexistente também passa pelo cálculo, para o tempo de resposta não revelar quem tem cadastro.
let hashFalso: Promise<string> | undefined;
async function conferirSenha(senha: string, hash: string | null | undefined): Promise<boolean> {
  const [, N, r, p, sal, chave] = (hash ?? (await (hashFalso ??= gerarHash(randomBytes(16).toString('hex'))))).split('$');
  const esperada = Buffer.from(chave, 'base64');
  const igual = timingSafeEqual(await derivar(senha, Buffer.from(sal, 'base64'), { N: Number(N), r: Number(r), p: Number(p) }), esperada);
  return igual && Boolean(hash);
}

function novaSenha(dados: Dados, campo = 'senha'): string {
  const senha = typeof dados[campo] === 'string' ? (dados[campo] as string) : '';
  if (senha.length < 8) throw new Erro('A senha precisa de 8 caracteres ou mais.');
  if (senha.length > 200) throw new Erro('Senha longa demais.');
  return senha;
}

// ---- Tentativas ----

const tentativas = new Map<string, { total: number; ate: number }>();
export function limitar(chave: string, maximo: number) {
  const agora = Date.now();
  if (tentativas.size > 5000) for (const [k, v] of tentativas) if (v.ate < agora) tentativas.delete(k);
  const atual = tentativas.get(chave);
  if (atual && atual.ate > agora && atual.total >= maximo) throw new Erro('Muitas tentativas. Espere 15 minutos.', 429);
  tentativas.set(chave, atual && atual.ate > agora ? { ...atual, total: atual.total + 1 } : { total: 1, ate: agora + 15 * 60_000 });
}

// ---- Sessão ----

const hashDoToken = (token: string) => createHash('sha256').update(token).digest('hex');
const novoToken = () => randomBytes(32).toString('base64url');

const guardarCookie = (cookies: AstroCookies, token: string) => cookies.set(COOKIE, token, { httpOnly: true, secure: import.meta.env.PROD, sameSite: 'lax', path: '/', maxAge: DIAS_DE_SESSAO * 86_400 });

async function abrirSessao(cookies: AstroCookies, usuario: { id: number; tenant_id: number }, agente: string | null) {
  const token = novoToken();
  await db.gravar('DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()');
  await db.gravar('INSERT INTO sessions (tenant_id, user_id, token_hash, expires_at, user_agent) VALUES (?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? DAY, ?)', [usuario.tenant_id, usuario.id, hashDoToken(token), DIAS_DE_SESSAO, agente?.slice(0, 255) ?? null]);
  await db.gravar('UPDATE users SET last_login_at = UTC_TIMESTAMP(), last_seen_at = UTC_TIMESTAMP() WHERE id = ?', [usuario.id]);
  guardarCookie(cookies, token);
}

export const encerrarSessoes = (consulta: Consulta, usuario: number) => consulta.gravar('DELETE FROM sessions WHERE user_id = ?', [usuario]);

export async function usuarioAtual(cookies: AstroCookies): Promise<Usuario | null> {
  const token = cookies.get(COOKIE)?.value;
  if (!token) return null;
  const linha = await db.uma(
    `SELECT u.id, u.tenant_id, u.name, u.email, u.role, u.church_id, u.last_seen_at IS NULL OR u.last_seen_at < UTC_TIMESTAMP() - INTERVAL 5 MINUTE AS atrasado,
       s.id AS sessao, s.expires_at < UTC_TIMESTAMP() + INTERVAL ? DAY AS renovar
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.is_active = 1 AND u.deleted_at IS NULL`,
    [DIAS_DE_SESSAO - 1, hashDoToken(token)],
  );
  if (!linha) return null;
  if (linha.renovar) {
    await db.gravar('UPDATE sessions SET expires_at = UTC_TIMESTAMP() + INTERVAL ? DAY, last_seen_at = UTC_TIMESTAMP() WHERE id = ?', [DIAS_DE_SESSAO, linha.sessao]);
    guardarCookie(cookies, token);
  }
  if (linha.atrasado) await db.gravar('UPDATE users SET last_seen_at = UTC_TIMESTAMP() WHERE id = ?', [linha.id]);
  const regiao = linha.role === 'master' ? null : linha.role === 'moderador' ? (await db.linhas('SELECT church_id FROM moderator_churches WHERE user_id = ?', [linha.id])).map((r) => r.church_id as number) : [];
  return { id: linha.id, tenant: linha.tenant_id, nome: linha.name, email: linha.email, papel: linha.role, igreja: linha.church_id, regiao };
}

export async function exigirUsuario(cookies: AstroCookies, papeis?: Papel[]): Promise<Usuario> {
  const usuario = await usuarioAtual(cookies);
  if (!usuario) throw new Erro('Entre na sua conta.', 401);
  if (papeis && !papeis.includes(usuario.papel)) throw new Erro('Sem permissão.', 403);
  return usuario;
}

// ---- Links de acesso (primeira senha e senha esquecida) ----

/** Link de uso único, válido por 3 dias. Cancela os anteriores. */
export async function criarLinkDeAcesso(consulta: Consulta, tenant: number, usuario: number): Promise<string> {
  const token = novoToken();
  await consulta.gravar('DELETE FROM password_resets WHERE user_id = ?', [usuario]);
  await consulta.gravar('INSERT INTO password_resets (tenant_id, user_id, token_hash, expires_at) VALUES (?, ?, ?, UTC_TIMESTAMP() + INTERVAL 3 DAY)', [tenant, usuario, hashDoToken(token)]);
  return `/acesso/${token}`;
}

export const donoDoLink = (token: string): Promise<Linha | undefined> =>
  db.uma(
    `SELECT r.id AS link, u.id, u.tenant_id, u.name, u.consent_at FROM password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > UTC_TIMESTAMP() AND u.is_active = 1 AND u.deleted_at IS NULL`,
    [hashDoToken(token)],
  );

// ---- Confirmação de e-mail ----

async function pedirConfirmacao(u: { id: number; tenant: number }, endereco: string): Promise<boolean> {
  if (!correioLigado()) return false;
  const token = novoToken();
  await db.gravar('DELETE FROM email_verifications WHERE user_id = ?', [u.id]);
  await db.gravar('INSERT INTO email_verifications (tenant_id, user_id, email, token_hash, expires_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL 3 DAY)', [u.tenant, u.id, endereco, hashDoToken(token)]);
  return enviarEmail(endereco, 'Confirme seu e-mail', { titulo: 'Falta só confirmar', texto: 'Confirme este endereço para poder recuperar sua senha quando precisar.', botao: 'Confirmar e-mail', caminho: `/confirmar/${token}` });
}

export async function confirmarEmail(token: string): Promise<boolean> {
  const pedido = await db.uma('SELECT id, user_id, email FROM email_verifications WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()', [hashDoToken(token)]);
  if (!pedido) return false;
  try {
    await db.gravar('UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP() WHERE id = ?', [pedido.email, pedido.user_id]);
  } catch (erro) {
    if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') return false;
    throw erro;
  }
  await db.gravar('UPDATE email_verifications SET used_at = UTC_TIMESTAMP() WHERE id = ?', [pedido.id]);
  return true;
}

// ---- Indicação ----

export async function codigoDeIndicacao(u: Usuario): Promise<string> {
  for (let i = 0; i < 5; i += 1) {
    const atual = await db.uma('SELECT code FROM referral_codes WHERE user_id = ?', [u.id]);
    if (atual) return atual.code;
    await db.gravar('INSERT IGNORE INTO referral_codes (tenant_id, user_id, code) VALUES (?, ?, ?)', [u.tenant, u.id, randomBytes(5).toString('hex').toUpperCase()]);
  }
  throw new Error('codigo de indicacao');
}

/** Só vale enquanto quem indicou for da liderança e estiver ativo. */
export async function quemIndicou(codigo: string): Promise<{ id: number; nome: string; igreja: number | null } | undefined> {
  if (!/^[0-9A-F]{10}$/.test(codigo)) return undefined;
  const q = await db.uma("SELECT u.id, u.name, u.church_id FROM referral_codes r JOIN users u ON u.id = r.user_id WHERE r.code = ? AND r.tenant_id = ? AND u.role IN ('master','moderador') AND u.is_active = 1 AND u.deleted_at IS NULL", [codigo, TENANT]);
  return q && { id: q.id, nome: q.name.split(' ')[0], igreja: q.church_id };
}

// ---- Clube por convite ----

export async function entrarNoClube(usuario: { id: number; tenant: number }, codigo: string): Promise<void> {
  await transacao(async (tx) => {
    const clube = await tx.uma("SELECT id, capacity FROM clubs WHERE tenant_id = ? AND invite_code = ? AND status = 'open' FOR UPDATE", [usuario.tenant, codigo.trim().toUpperCase()]);
    if (!clube) throw new Erro('Convite não encontrado. Peça um novo ao seu líder.');
    const membro = await tx.uma('SELECT status FROM club_members WHERE club_id = ? AND user_id = ?', [clube.id, usuario.id]);
    if (membro?.status === 'active') return;
    const { total } = (await tx.uma("SELECT COUNT(*) AS total FROM club_members WHERE club_id = ? AND status = 'active'", [clube.id]))!;
    if (clube.capacity && total >= clube.capacity) throw new Erro('Esta turma está completa.');
    await tx.gravar("INSERT INTO club_members (tenant_id, club_id, user_id, status, joined_at) VALUES (?, ?, ?, 'active', UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE status = 'active', joined_at = UTC_TIMESTAMP()", [usuario.tenant, clube.id, usuario.id]);
  });
}

// ---- Ações públicas de conta ----

interface Contexto { cookies: AstroCookies; agente: string | null; ip: string }

export const acoesDeConta: Record<string, (dados: Dados, ctx: Contexto) => Promise<unknown>> = {
  async entrar(dados, { cookies, agente, ip }) {
    const endereco = email(dados);
    limitar(`entrar:${endereco}`, 8);
    limitar(`entrar-ip:${ip}`, 60);
    const usuario = await db.uma('SELECT id, tenant_id, role, password_hash FROM users WHERE tenant_id = ? AND email = ? AND is_active = 1 AND deleted_at IS NULL', [TENANT, endereco]);
    if (!(await conferirSenha(String(dados.senha ?? '').slice(0, 200), usuario?.password_hash)) || !usuario) throw new Erro('E-mail ou senha não conferem.', 401);
    tentativas.delete(`entrar:${endereco}`);
    await abrirSessao(cookies, usuario as { id: number; tenant_id: number }, agente);
    return { papel: usuario.role };
  },

  async cadastrar(dados, { cookies, agente, ip }) {
    limitar(`cadastrar-ip:${ip}`, 30);
    const nome = texto(dados, 'nome', 'Nome', { max: 120 });
    const endereco = email(dados);
    const telefone = texto(dados, 'telefone', 'WhatsApp', { max: 32, obrigatorio: false });
    const senha = novaSenha(dados);
    const igreja = inteiro(dados, 'igreja', 'Igreja', { min: 1, max: Number.MAX_SAFE_INTEGER });
    if (dados.ciente !== true) throw new Erro('Confirme que você está ciente de quem vê o seu progresso.');
    if (!(await db.uma('SELECT id FROM churches WHERE tenant_id = ? AND id = ? AND is_active = 1', [TENANT, igreja]))) throw new Erro('Escolha sua igreja.');
    // O e-mail do master só nasce em /primeiro-acesso, com o código do painel da hospedagem.
    if (endereco === emailDoMaster()) throw new Erro('Este e-mail já tem cadastro. Entre ou peça um link de acesso ao seu líder.');
    const hash = await gerarHash(senha);
    let id: number;
    try {
      ({ id } = await db.gravar("INSERT INTO users (tenant_id, name, email, phone, password_hash, role, church_id, consent_at) VALUES (?, ?, ?, ?, ?, 'aluno', ?, UTC_TIMESTAMP())", [TENANT, nome, endereco, telefone || null, hash, igreja]));
    } catch (erro) {
      if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') throw new Erro('Este e-mail já tem cadastro. Entre ou peça um link de acesso ao seu líder.');
      throw erro;
    }
    const quem = dados.indicacao ? await quemIndicou(String(dados.indicacao)) : undefined;
    if (quem) {
      await db.gravar('UPDATE users SET referred_by = ? WHERE id = ?', [quem.id, id]);
      await transacao((tx) => creditar(tx, { id: quem.id, tenant: TENANT }, 'manual', PONTOS.indicacao, 'invite', String(id)));
    }
    void pedirConfirmacao({ id, tenant: TENANT }, endereco);
    await abrirSessao(cookies, { id, tenant_id: TENANT }, agente);
    return { papel: 'aluno' };
  },

  /** Sempre responde igual, para não revelar quem tem conta. */
  async esqueciSenha(dados, { ip }) {
    const endereco = email(dados);
    if (!correioLigado()) throw new Erro('Peça um novo link de acesso ao seu líder.');
    limitar(`esqueci:${endereco}`, 4);
    limitar(`esqueci-ip:${ip}`, 30);
    void (async () => {
      const u = await db.uma('SELECT id, name FROM users WHERE tenant_id = ? AND email = ? AND is_active = 1 AND deleted_at IS NULL', [TENANT, endereco]);
      if (!u) return;
      const caminho = await criarLinkDeAcesso(db, TENANT, u.id);
      await enviarEmail(endereco, 'Crie uma nova senha', { titulo: `Olá, ${u.name.split(' ')[0]}`, texto: 'Você pediu para trocar a senha do Mergulhando na Palavra. O link vale por 3 dias e só funciona uma vez.', botao: 'Criar nova senha', caminho });
    })().catch((erro) => console.error('[esqueci]', (erro as Error).message));
    return { ok: true };
  },

  async confirmacaoReenviar(_dados, { cookies }) {
    const u = await exigirUsuario(cookies);
    limitar(`confirmar:${u.id}`, 4);
    if (!(await pedirConfirmacao(u, u.email))) throw new Erro('O e-mail não saiu agora. Tente mais tarde.');
    return { ok: true };
  },

  /** O endereço só muda depois que a pessoa abre o link enviado para o novo. */
  async emailTrocar(dados, { cookies }) {
    const u = await exigirUsuario(cookies);
    limitar(`email:${u.id}`, 6);
    const novo = email(dados);
    if (u.papel === 'master') throw new Erro('O e-mail do master muda na hospedagem.');
    if (novo === emailDoMaster()) throw new Erro('Use outro e-mail.');
    if (!(await conferirSenha(String(dados.atual ?? '').slice(0, 200), (await db.uma('SELECT password_hash FROM users WHERE id = ?', [u.id]))?.password_hash))) throw new Erro('A senha não confere.');
    if (!(await pedirConfirmacao(u, novo))) throw new Erro('O e-mail não saiu agora. Tente mais tarde.');
    return { ok: true };
  },

  /** Apaga a conta do aluno e tudo o que é dele. Não tem volta. */
  async contaExcluir(dados, { cookies }) {
    const u = await exigirUsuario(cookies);
    limitar(`excluir:${u.id}`, 6);
    if (u.papel !== 'aluno') throw new Erro('Conta de liderança só pode ser encerrada pelo master.', 403);
    if (!(await conferirSenha(String(dados.atual ?? '').slice(0, 200), (await db.uma('SELECT password_hash FROM users WHERE id = ?', [u.id]))?.password_hash))) throw new Erro('A senha não confere.');
    await db.gravar('DELETE FROM users WHERE id = ?', [u.id]);
    cookies.delete(COOKIE, { path: '/' });
    return { ok: true };
  },

  async definirSenha(dados, { cookies, agente, ip }) {
    limitar(`link-ip:${ip}`, 30);
    const senha = novaSenha(dados);
    const dono = await donoDoLink(String(dados.token ?? ''));
    if (!dono) throw new Erro('Este link venceu ou já foi usado. Peça um novo ao seu líder.');
    if (!dono.consent_at && dados.ciente !== true) throw new Erro('Confirme que você está ciente de quem vê o seu progresso.');
    const hash = await gerarHash(senha);
    await transacao(async (tx) => {
      const uso = await tx.gravar('UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL', [dono.link]);
      if (!uso.afetadas) throw new Erro('Este link já foi usado.');
      await tx.gravar('UPDATE users SET password_hash = ?, consent_at = COALESCE(consent_at, UTC_TIMESTAMP()) WHERE id = ?', [hash, dono.id]);
      await encerrarSessoes(tx, dono.id);
    });
    await abrirSessao(cookies, dono as { id: number; tenant_id: number }, agente);
    return { ok: true };
  },

  /** Cria o master. Exige o código guardado na hospedagem e só funciona uma vez. */
  async primeiroAcesso(dados, { cookies, agente, ip }) {
    limitar(`primeiro-ip:${ip}`, 8);
    const mestre = emailDoMaster();
    const codigo = variavel('SETUP_CODE');
    if (!mestre || codigo.length < 12) throw new Erro('Primeiro acesso não configurado na hospedagem.', 403);
    const resumo = (valor: string) => createHash('sha256').update(valor).digest();
    if (!timingSafeEqual(resumo(String(dados.codigo ?? '').trim()), resumo(codigo))) throw new Erro('O código não é igual ao SETUP_CODE da hospedagem.', 401);
    // Só quem já provou ter o código chega aqui.
    if (email(dados) !== mestre) throw new Erro('O código está certo, mas o e-mail é diferente do MASTER_EMAIL da hospedagem.', 401);
    const nome = texto(dados, 'nome', 'Nome', { max: 120 });
    const hash = await gerarHash(novaSenha(dados));
    const id = await transacao(async (tx) => {
      await tx.uma('SELECT id FROM tenants WHERE id = ? FOR UPDATE', [TENANT]);
      if (await tx.uma("SELECT id FROM users WHERE tenant_id = ? AND role = 'master'", [TENANT])) throw new Erro('O primeiro acesso já foi feito. Entre com seu e-mail e senha.', 403);
      return (await tx.gravar("INSERT INTO users (tenant_id, name, email, password_hash, role, consent_at) VALUES (?, ?, ?, ?, 'master', UTC_TIMESTAMP())", [TENANT, nome, mestre, hash])).id;
    });
    await abrirSessao(cookies, { id, tenant_id: TENANT }, agente);
    return { papel: 'master' };
  },

  async sair(_dados, { cookies }) {
    const token = cookies.get(COOKIE)?.value;
    if (token) await db.gravar('DELETE FROM sessions WHERE token_hash = ?', [hashDoToken(token)]);
    cookies.delete(COOKIE, { path: '/' });
    return { ok: true };
  },

  async trocarSenha(dados, { cookies, agente }) {
    const usuario = await exigirUsuario(cookies);
    limitar(`trocar:${usuario.id}`, 8);
    const linha = await db.uma('SELECT password_hash FROM users WHERE id = ?', [usuario.id]);
    if (!(await conferirSenha(String(dados.atual ?? '').slice(0, 200), linha?.password_hash))) throw new Erro('A senha atual não confere.');
    const hash = await gerarHash(novaSenha(dados));
    await transacao(async (tx) => {
      await tx.gravar('UPDATE users SET password_hash = ? WHERE id = ?', [hash, usuario.id]);
      await encerrarSessoes(tx, usuario.id);
    });
    await abrirSessao(cookies, { id: usuario.id, tenant_id: usuario.tenant }, agente);
    return { ok: true };
  },
};
