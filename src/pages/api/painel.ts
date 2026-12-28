import { exigirUsuario } from '../../server/conta';
import { Erro, lerCorpo, rota } from '../../server/http';
import { acoesDoPainel } from '../../server/painel';

export const prerender = false;

export const POST = rota(async (ctx) => {
  const dados = await lerCorpo(ctx);
  const usuario = await exigirUsuario(ctx.cookies, ['master', 'moderador']);
  const acao = Object.hasOwn(acoesDoPainel, String(dados.acao)) ? acoesDoPainel[String(dados.acao)] : null;
  if (!acao) throw new Erro('Ação desconhecida.', 404);
  return acao(dados, usuario);
});
