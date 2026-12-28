import { BOOKS } from '../lib/bible-books';
import type { StrongEntry, VerseHit } from '../lib/tipos';
import { Erro } from './http';

/** Busca no texto e dicionário Strong. Os dados ficam na memória do servidor, nunca vão inteiros para o aparelho. */

const arquivos = import.meta.glob<{ default: string[][] }>('../../public/biblia/*.json');
const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
interface Verso { livro: string; c: number; v: number; texto: string; chave: string }

let versos: Promise<Verso[]> | undefined;
const todosOsVersos = () => (versos ??= Promise.all(BOOKS.map(async (b) => {
  const { default: capitulos } = await arquivos[`../../public/biblia/${b.id}.json`]();
  return capitulos.flatMap((cap, c) => cap.map((texto, v) => ({ livro: b.id, c: c + 1, v: v + 1, texto, chave: ` ${simples(texto).replace(/[^\p{L}\p{N}]+/gu, ' ')} ` })));
})).then((l) => l.flat()));

const texto = async (livro: string, c: number, v: number) => (await todosOsVersos()).find((x) => x.livro === livro && x.c === c && x.v === v)?.texto ?? '';

export async function buscarNoTexto(q: string): Promise<{ total: number; versos: VerseHit[] }> {
  const palavras = simples(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8);
  if (palavras.join('').length < 3) return { total: 0, versos: [] };
  const frase = ` ${palavras.join(' ')}`;
  const achados = (await todosOsVersos()).filter((x) => palavras.every((p) => x.chave.includes(` ${p}`)));
  // Frase exata primeiro; depois, a ordem dos livros.
  const ordem = achados.map((x, i) => ({ x, i, exata: x.chave.includes(`${frase} `) ? 0 : x.chave.includes(frase) ? 1 : 2 })).sort((a, b) => a.exata - b.exata || a.i - b.i);
  return { total: achados.length, versos: ordem.slice(0, 60).map(({ x }) => ({ book: x.livro, chapter: x.c, verse: x.v, text: x.texto })) };
}

type Lexico = Record<string, [string, string, string, number, string[]]>;
let strong: Promise<{ lexico: Lexico; versos: Record<string, string[][]> }> | undefined;
const dadosStrong = () => (strong ??= Promise.all([import('../dados/strong.json'), import('../dados/strong-versos.json')]).then(([l, v]) => ({ lexico: l.default as unknown as Lexico, versos: v.default as Record<string, string[][]> })));

const letraDe = (livro: string) => (BOOKS.findIndex((b) => b.id === livro) < 39 ? 'H' : 'G');
const entrada = (lexico: Lexico, id: string): StrongEntry => {
  const [lemma, translit, gloss, count, portuguese] = lexico[id];
  return { id, lemma, translit, gloss, count, portuguese };
};

export async function strongDoVerso(livro: string, c: number, v: number): Promise<StrongEntry[]> {
  const { lexico, versos: mapa } = await dadosStrong();
  const codigos = mapa[livro]?.[c - 1]?.[v - 1];
  if (!codigos) return [];
  return [...new Set(codigos.split(' '))].map((n) => letraDe(livro) + n).filter((id) => lexico[id]).map((id) => entrada(lexico, id));
}

export async function buscarStrong(q: string): Promise<StrongEntry[]> {
  const { lexico } = await dadosStrong();
  const codigo = q.trim().toUpperCase().match(/^([HG])0*(\d{1,4})$/);
  if (codigo) return lexico[codigo[1] + codigo[2]] ? [entrada(lexico, codigo[1] + codigo[2])] : [];
  const termo = simples(q.trim());
  if (termo.length < 2) return [];
  const nota = ([lema, som, , , pt]: Lexico[string]) => {
    const formas = [simples(som), simples(lema), ...pt.map(simples)];
    return formas.includes(termo) ? 2 : termo.length > 2 && formas.some((f) => f.startsWith(termo)) ? 1 : 0;
  };
  return Object.entries(lexico).map(([id, e]) => ({ id, n: nota(e), vezes: e[3] })).filter((x) => x.n).sort((a, b) => b.n - a.n || b.vezes - a.vezes).slice(0, 30).map((x) => entrada(lexico, x.id));
}

export async function strongComVersos(id: string): Promise<{ entrada: StrongEntry; versos: VerseHit[] }> {
  const { lexico, versos: mapa } = await dadosStrong();
  if (!Object.hasOwn(lexico, id)) throw new Erro('Palavra não encontrada.', 404);
  const numero = id.slice(1);
  const lugares: [string, number, number][] = [];
  for (const b of BOOKS) {
    if (letraDe(b.id) !== id[0]) continue;
    mapa[b.id]?.forEach((cap, c) => cap.forEach((codigos, v) => { if (codigos && ` ${codigos} `.includes(` ${numero} `)) lugares.push([b.id, c + 1, v + 1]); }));
  }
  // Amostra espalhada pela Bíblia, não só pelos primeiros livros.
  const passo = Math.max(1, lugares.length / 20);
  const amostra = Array.from({ length: Math.min(20, lugares.length) }, (_, i) => lugares[Math.floor(i * passo)]);
  return { entrada: entrada(lexico, id), versos: (await Promise.all(amostra.map(async ([book, chapter, verse]) => ({ book, chapter, verse, text: await texto(book, chapter, verse) })))).filter((v) => v.text) };
}
