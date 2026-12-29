import { somarDias } from './datas';
import type { Book } from './tipos';

/** Prazo do livro: quantas páginas por dia, contando hoje. O cálculo se refaz a cada dia com o que ainda falta. */
export function ritmoDoPrazo(livro: { totalPages: number; currentPage: number; readToday: number }, fim: string, hoje: string) {
  const dias = Math.round((Date.parse(fim) - Date.parse(hoje)) / 86_400_000) + 1;
  if (dias < 1) return { vencido: true, dias: 0, porDia: 0 } as const;
  // Parte do que faltava ao acordar: ler hoje não diminui a tarefa de hoje.
  const faltava = Math.max(0, livro.totalPages - livro.currentPage + livro.readToday);
  return { vencido: false, dias, porDia: Math.ceil(faltava / dias) } as const;
}

export const PRAZOS: [number, string][] = [[7, '1 semana'], [15, '15 dias'], [30, '1 mês'], [60, '2 meses'], [90, '3 meses']];
export const fimDoPrazo = (dias: number, hoje: string) => somarDias(hoje, dias - 1);

/**
 * Livros do ano: os cadastrados nele e os que terminaram ou foram abandonados nele.
 * Lido é o que teve prazo e foi concluído, mesmo depois da data. Concluído sem prazo fica fora de toda a conta.
 */
export function livrosDoAno(livros: Book[], ano: string) {
  const doAno = livros.filter((l) => [l.createdAt, l.finishedAt, l.abandonedAt].some((d) => d?.startsWith(ano)));
  // Fechado em outro ano não entra neste.
  const contam = doAno.filter((l) => (l.status === 'Concluído' ? l.finishBy && l.finishedAt?.startsWith(ano) : l.status !== 'Abandonado' || l.abandonedAt?.startsWith(ano)));
  const lidos = contam.filter((l) => l.status === 'Concluído').length;
  const abandonados = contam.filter((l) => l.status === 'Abandonado').length;
  return { cadastrados: contam.length, lidos, abandonados, andamento: contam.length - lidos - abandonados, semPrazo: doAno.filter((l) => l.status === 'Concluído' && !l.finishBy).length };
}
