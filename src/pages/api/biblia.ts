import { BOOKS } from '../../lib/bible-books';
import { buscarNoTexto, buscarStrong, strongComVersos, strongDoVerso } from '../../server/biblia';
import { exigirUsuario, limitar } from '../../server/conta';
import { rota } from '../../server/http';

export const prerender = false;

/** ?q= busca no texto · ?verso=JHN.3.16 palavras do original · ?strong=G26 uma palavra · ?termo= procura no dicionário. */
export const GET = rota(async ({ cookies, url }) => {
  const usuario = await exigirUsuario(cookies);
  limitar(`biblia:${usuario.id}`, 600);
  const ler = (campo: string) => (url.searchParams.get(campo) ?? '').slice(0, 100);
  if (ler('verso')) {
    const [livro, c, v] = ler('verso').split('.');
    return { palavras: BOOKS.some((b) => b.id === livro) ? await strongDoVerso(livro, Number(c), Number(v)) : [] };
  }
  if (ler('strong')) return strongComVersos(ler('strong'));
  if (ler('termo')) return { palavras: await buscarStrong(ler('termo')) };
  return buscarNoTexto(ler('q'));
});
