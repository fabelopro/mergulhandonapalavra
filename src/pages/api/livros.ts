import { exigirUsuario, limitar } from '../../server/conta';
import { rota } from '../../server/http';
import { baixarCapa, procurarLivros } from '../../server/livros';

export const prerender = false;

/** ?q= procura por título, autor ou ISBN. ?capa= traz a imagem de uma capa encontrada. */
export const GET = rota(async ({ cookies, url }) => {
  const usuario = await exigirUsuario(cookies);
  const capa = url.searchParams.get('capa');
  if (capa) {
    limitar(`capa:${usuario.id}`, 400);
    const { tipo, dados } = await baixarCapa(capa);
    return new Response(dados, { headers: { 'Content-Type': tipo, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
  }
  limitar(`livros:${usuario.id}`, 120);
  return { livros: await procurarLivros(url.searchParams.get('q') ?? '', usuario.tenant) };
});
