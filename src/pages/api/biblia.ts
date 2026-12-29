import { buscarNoTexto, buscarStrong, strongComVersos } from '../../server/biblia';
import { exigirUsuario, limitar } from '../../server/conta';
import { rota } from '../../server/http';

export const prerender = false;

/** ?q=&v=bpm busca no texto · ?strong=G26&em=JHN 3:16 uma palavra · ?termo= procura no dicionário. */
export const GET = rota(async ({ cookies, url }) => {
  const usuario = await exigirUsuario(cookies);
  limitar(`biblia:${usuario.id}`, 600);
  const ler = (campo: string) => (url.searchParams.get(campo) ?? '').slice(0, 100);
  if (ler('strong')) return strongComVersos(ler('strong'), ler('em'), ler('v'));
  if (ler('termo')) return { palavras: await buscarStrong(ler('termo')) };
  return buscarNoTexto(ler('q'), ler('v'));
});
