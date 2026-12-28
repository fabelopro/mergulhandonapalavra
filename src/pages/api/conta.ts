import { db } from '../../lib/db';
import { acoesDeConta, TENANT } from '../../server/conta';
import { Erro, lerCorpo, rota } from '../../server/http';

export const prerender = false;

/** Igrejas disponíveis no cadastro. */
export const GET = rota(() => db.linhas('SELECT id, name AS nome, city AS cidade, state AS uf FROM churches WHERE tenant_id = ? AND is_active = 1 ORDER BY state, city, name', [TENANT]));

export const POST = rota(async (ctx) => {
  const dados = await lerCorpo(ctx);
  const acao = Object.hasOwn(acoesDeConta, String(dados.acao)) ? acoesDeConta[String(dados.acao)] : null;
  if (!acao) throw new Erro('Ação desconhecida.', 404);
  let ip = 'desconhecido';
  try { ip = ctx.clientAddress; } catch { /* sem endereço atrás de alguns proxies */ }
  return acao(dados, { cookies: ctx.cookies, agente: ctx.request.headers.get('user-agent'), ip: ctx.request.headers.get('x-real-ip') ?? ip });
});
