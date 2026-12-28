import { acoesDoAluno, estadoDoAluno } from '../../server/aluno';
import { exigirUsuario } from '../../server/conta';
import { Erro, lerCorpo, rota } from '../../server/http';

export const prerender = false;

export const GET = rota(async ({ cookies }) => estadoDoAluno(await exigirUsuario(cookies)));

/** Executa a ação e devolve o estado já atualizado. */
export const POST = rota(async (ctx) => {
  const dados = await lerCorpo(ctx);
  const usuario = await exigirUsuario(ctx.cookies);
  const acao = Object.hasOwn(acoesDoAluno, String(dados.acao)) ? acoesDoAluno[String(dados.acao)] : null;
  if (!acao) throw new Erro('Ação desconhecida.', 404);
  const resultado = await acao(dados, usuario);
  return { resultado: resultado ?? null, estado: await estadoDoAluno(usuario) };
});
