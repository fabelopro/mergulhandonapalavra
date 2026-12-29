import { BOOKS } from '../lib/bible-books';
import type { StrongEntry, VerseHit } from '../lib/tipos';
import { versaoDe } from '../lib/versoes';
import { Erro } from './http';

/** Busca no texto e dicionário de hebraico e grego. Os dados ficam na memória do servidor, nunca vão inteiros para o aparelho. */

const arquivos = import.meta.glob<{ default: string[][] }>(['../../public/biblia/*.json', '../../public/biblia/{bpm,nbv,arc}/*.json']);
const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Uma versão pronta para a busca. `chaves` tem um versículo por linha, sem acento nem pontuação: um texto só por capítulo pesa pouco na memória. */
interface Texto { capitulos: string[][]; chaves: string[] }
const textos = new Map<string, Promise<Map<string, Texto>>>();
const abrirVersao = (versao = '') => {
  const { id, pasta } = versaoDe(versao);
  if (!textos.has(id)) {
    const pedido = Promise.all(BOOKS.map(async (b) => {
      const { default: capitulos } = await arquivos[`../../public/biblia/${pasta}${b.id}.json`]();
      return [b.id, { capitulos, chaves: capitulos.map((cap) => cap.map((t) => ` ${simples(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `).join('\n')) }] as [string, Texto];
    })).then((l) => new Map(l));
    pedido.catch(() => textos.delete(id));
    textos.set(id, pedido);
  }
  return textos.get(id)!;
};

export async function buscarNoTexto(q: string, versao = ''): Promise<{ total: number; versos: VerseHit[] }> {
  const palavras = simples(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8);
  if (palavras.join('').length < 3) return { total: 0, versos: [] };
  const frase = ` ${palavras.join(' ')}`;
  const achados: { v: VerseHit; exata: number }[] = [];
  for (const [livro, { capitulos, chaves }] of await abrirVersao(versao)) {
    chaves.forEach((cap, c) => {
      if (!palavras.every((p) => cap.includes(` ${p}`))) return;
      cap.split('\n').forEach((chave, v) => { if (palavras.every((p) => chave.includes(` ${p}`))) achados.push({ v: { book: livro, chapter: c + 1, verse: v + 1, text: capitulos[c][v] }, exata: chave.includes(`${frase} `) ? 0 : chave.includes(frase) ? 1 : 2 }); });
    });
  }
  // Frase exata primeiro; depois, a ordem dos livros.
  return { total: achados.length, versos: achados.sort((a, b) => a.exata - b.exata).slice(0, 60).map((a) => a.v) };
}

type Lexico = Record<string, [string, string, string, number, string[]]>;
/** [termos, definição, vezes, versículos em base 36, em revisão], gerado por ferramentas/dicionario.py. */
type Dicionario = Record<string, [string[], string, number, string, number][]>;
let strong: Promise<{ lexico: Lexico; versos: Record<string, string[][]>; dicionario: Dicionario }> | undefined;
const dadosStrong = () => (strong ??= Promise.all([import('../dados/strong.json'), import('../dados/strong-versos.json'), import('../dados/dicionario.json')]).then(([l, v, d]) => ({ lexico: l.default as unknown as Lexico, versos: v.default as Record<string, string[][]>, dicionario: d.default as unknown as Dicionario })));

const letraDe = (livro: string) => (BOOKS.findIndex((b) => b.id === livro) < 39 ? 'H' : 'G');
const entrada = ({ lexico, dicionario }: { lexico: Lexico; dicionario: Dicionario }, id: string, em = ''): StrongEntry => {
  const [lemma, translit, gloss, count, portuguese] = lexico[id];
  const lista = dicionario[id] ?? [];
  const senses = lista.map(([terms, definition, uses, onde, review]) => ({ terms, definition, uses, here: Boolean(em) && (lista.length === 1 || ` ${onde} `.includes(` ${em} `)), review: Boolean(review) }));
  return { id, lemma, translit, gloss, count, portuguese, senses: senses.sort((a, b) => Number(b.here) - Number(a.here)) };
};

/** Tudo o que acha uma palavra, já sem acento: `forte` é o nome e a tradução; `sentidos`, os termos do dicionário. */
let indice: { id: string; vezes: number; forte: string; sentidos: string }[] | undefined;
const juntar = (l: string[]) => `|${l.map(simples).join('|')}|`;
const montarIndice = ({ lexico, dicionario }: { lexico: Lexico; dicionario: Dicionario }) => (indice ??= Object.entries(lexico).map(([id, [lema, som, , vezes, pt]]) => ({ id, vezes, forte: juntar([som, lema, ...pt]), sentidos: juntar((dicionario[id] ?? []).flatMap(([termos]) => termos)) })));

export async function buscarStrong(q: string): Promise<StrongEntry[]> {
  const dados = await dadosStrong();
  const { lexico } = dados;
  const codigo = q.trim().toUpperCase().match(/^([HG])0*(\d{1,4})$/);
  if (codigo) return lexico[codigo[1] + codigo[2]] ? [entrada(dados, codigo[1] + codigo[2])] : [];
  const termo = simples(q.trim()).replaceAll('|', '');
  if (termo.length < 2) return [];
  // O sentido do dicionário também acha a palavra, mesmo que a Bíblia Livre traduza de outro jeito.
  const nota = ({ forte, sentidos }: { forte: string; sentidos: string }) => (forte.includes(`|${termo}|`) ? 2 : sentidos.includes(`|${termo}|`) ? 1.5 : termo.length > 2 && forte.includes(`|${termo}`) ? 1 : 0);
  return montarIndice(dados).map((x) => ({ id: x.id, vezes: x.vezes, n: nota(x) })).filter((x) => x.n).sort((a, b) => b.n - a.n || b.vezes - a.vezes).slice(0, 30).map((x) => entrada(dados, x.id));
}

/** `em` é o versículo aberto, como "JHN 3:16": traz primeiro o sentido usado ali. */
export async function strongComVersos(id: string, em = '', versao = ''): Promise<{ entrada: StrongEntry; versos: VerseHit[] }> {
  const dados = await dadosStrong();
  const { lexico, versos: mapa } = dados;
  const [, livro, cap, ver] = em.match(/^(\w{3}) (\d{1,3}):(\d{1,3})$/) ?? [];
  const n = BOOKS.findIndex((b) => b.id === livro) + 1;
  const lugar = n ? ((n * 200 + Number(cap)) * 200 + Number(ver)).toString(36) : '';
  if (!Object.hasOwn(lexico, id)) throw new Erro('Palavra não encontrada.', 404);
  const numero = id.slice(1);
  const lugares: [string, number, number][] = [];
  for (const b of BOOKS) {
    if (letraDe(b.id) !== id[0]) continue;
    mapa[b.id]?.forEach((cap, c) => cap.forEach((codigos, v) => { if (codigos && ` ${codigos} `.includes(` ${numero} `)) lugares.push([b.id, c + 1, v + 1]); }));
  }
  const livros = await abrirVersao(versao);
  // Amostra espalhada pela Bíblia, não só pelos primeiros livros.
  const passo = Math.max(1, lugares.length / 20);
  const amostra = Array.from({ length: Math.min(20, lugares.length) }, (_, i) => lugares[Math.floor(i * passo)]);
  return { entrada: entrada(dados, id, lugar), versos: amostra.map(([book, chapter, verse]) => ({ book, chapter, verse, text: livros.get(book)?.capitulos[chapter - 1]?.[verse - 1] ?? '' })).filter((v) => v.text) };
}
