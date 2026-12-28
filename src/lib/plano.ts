import { BOOKS } from './bible-books';

/** Bíblia em um ano: a cada dia, um trecho do Antigo Testamento e outro do Novo, na ordem dos livros. */
export interface Trecho { livro: string; de: number; ate: number }
export const DIAS_DO_PLANO = 365;

const LIVROS: readonly { id: string; name: string; chapters: number }[] = BOOKS;
const capitulos = (livros: readonly { id: string; chapters: number }[]) => livros.flatMap((b) => Array.from({ length: b.chapters }, (_, i) => [b.id, i + 1] as [string, number]));
const TRILHAS = [capitulos(LIVROS.slice(0, 39)), capitulos(LIVROS.slice(39))];

export function leituraDoDia(dia: number): Trecho[] {
  const trechos: Trecho[] = [];
  for (const trilha of TRILHAS) {
    const de = Math.floor(((dia - 1) * trilha.length) / DIAS_DO_PLANO);
    const ate = Math.floor((dia * trilha.length) / DIAS_DO_PLANO);
    for (const [livro, capitulo] of trilha.slice(de, ate)) {
      const ultimo = trechos.at(-1);
      if (ultimo?.livro === livro) ultimo.ate = capitulo;
      else trechos.push({ livro, de: capitulo, ate: capitulo });
    }
  }
  return trechos;
}

const nomes = new Map(LIVROS.map((b) => [b.id, b.name]));
export const nomeDoLivro = (id: string) => nomes.get(id) ?? id;
export const nomeDoTrecho = (t: Trecho) => `${nomeDoLivro(t.livro)} ${t.de}${t.ate > t.de ? ` a ${t.ate}` : ''}`;
