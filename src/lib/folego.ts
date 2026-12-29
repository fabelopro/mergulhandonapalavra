import type { AppState, Book } from './tipos';
import { somarDias } from './datas';
import { ritmoDoPrazo } from './ritmo';

/** Fôlego: quantas páginas cabem no dia da pessoa. Quem escolheu minutos lê, em média, uma página a cada dois. */
export const folegoDe = (goal: AppState['goal']) => (goal.kind === 'pages' ? goal.value : Math.max(1, Math.round(goal.value / 2)));

const entre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);

/** Um livro no tempo. `de` e `ate` contam dias, com hoje valendo 1. Sem prazo, `ate` é nulo. */
export interface Trecho { livro: Book; porDia: number; de: number; ate: number | null }

/** O que falta, contando desde o começo do dia: ler hoje não muda o plano. */
const resta = (l: Book) => Math.max(1, l.totalPages - l.currentPage + l.readToday);

/** Livros que disputam o tempo da pessoa: os em leitura e os que já têm data para começar. */
export const disputam = (livros: Book[]) =>
  livros
    .filter((l) => l.status === 'Em jornada' || (l.status === 'Na fila' && l.startOn))
    .sort((a, b) => (a.startOn ?? '').localeCompare(b.startOn ?? '') || (a.finishBy ?? '9').localeCompare(b.finishBy ?? '9'));

/** Como está hoje, com os prazos escolhidos. */
export function comoEsta(livros: Book[], hoje: string): Trecho[] {
  return disputam(livros).map((livro) => {
    if (livro.status === 'Na fila') {
      const de = Math.max(1, entre(hoje, livro.startOn!) + 1);
      const dias = Math.max(1, entre(livro.startOn!, livro.finishBy ?? livro.startOn!) + 1);
      return { livro, de, ate: de + dias - 1, porDia: Math.ceil(resta(livro) / dias) };
    }
    const r = livro.finishBy ? ritmoDoPrazo(livro, livro.finishBy, hoje) : null;
    return !r || r.vencido ? { livro, de: 1, ate: null, porDia: 0 } : { livro, de: 1, ate: r.dias, porDia: r.porDia };
  });
}

/** Páginas que os prazos pedem hoje, sem contar um livro, se for o caso. */
export const pedemHoje = (livros: Book[], hoje: string, menos?: string) =>
  comoEsta(livros.filter((l) => l.id !== menos && l.status === 'Em jornada'), hoje).reduce((n, t) => n + t.porDia, 0);

/** Um de cada vez, na ordem recebida. Um só pode seguir ao lado, com até um terço do fôlego. */
export function umDeCadaVez(ordem: Book[], folego: number, aoLado: string | null): Trecho[] {
  const lado = ordem.find((l) => l.id === aoLado);
  const vez = ordem.filter((l) => l !== lado);
  const doLado = !lado ? 0 : vez.length ? Math.max(1, Math.floor(folego / 3)) : folego;
  const daVez = Math.max(1, folego - doLado);
  let dia = 0;
  const fila = vez.map((livro) => {
    const dias = Math.ceil(resta(livro) / daVez);
    const t = { livro, porDia: daVez, de: dia + 1, ate: dia + dias };
    dia += dias;
    return t;
  });
  return lado ? [{ livro: lado, porDia: doLado, de: 1, ate: Math.ceil(resta(lado) / doLado) }, ...fila] : fila;
}

/** Todos juntos, cada um com sua parte do fôlego, na proporção do que os prazos pediam. */
export function esticar(livros: Book[], folego: number, hoje: string): Trecho[] {
  const pesos = livros.map((l) => { const [t] = comoEsta([{ ...l, status: 'Em jornada' }], hoje); return t.porDia || resta(l) / 60; });
  const soma = pesos.reduce((a, b) => a + b, 0);
  const exato = pesos.map((p) => (p / soma) * folego);
  const partes = exato.map((p) => Math.max(1, Math.floor(p)));
  let sobra = folego - partes.reduce((a, b) => a + b, 0);
  for (const i of exato.map((p, i) => [p - Math.floor(p), i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i)) if (sobra > 0) { partes[i] += 1; sobra -= 1; }
  // O mínimo de uma página para cada um pode ter passado do fôlego: sai de quem tem mais.
  while (sobra < 0 && Math.max(...partes) > 1) { partes[partes.indexOf(Math.max(...partes))] -= 1; sobra += 1; }
  return livros.map((livro, i) => ({ livro, porDia: partes[i], de: 1, ate: Math.ceil(resta(livro) / partes[i]) }));
}

/** Páginas por dia, em média, a cada barra do gráfico. Prazos longos juntam semanas para caber na tela. */
export function barras(trechos: Trecho[]) {
  const comPrazo = trechos.filter((t) => t.ate);
  const fim = Math.max(1, ...comPrazo.map((t) => t.ate!));
  const passo = 7 * Math.max(1, Math.ceil(fim / 7 / 24));
  const lista = Array.from({ length: Math.ceil(fim / passo) }, (_, i) => {
    const de = i * passo + 1;
    const ate = Math.min(fim, de + passo - 1);
    return comPrazo.map((t) => ({ id: t.livro.id, paginas: (Math.max(0, Math.min(t.ate!, ate) - Math.max(t.de, de) + 1) * t.porDia) / (ate - de + 1) })).filter((x) => x.paginas > 0);
  });
  return { lista, passo, fim };
}

export const diaDoPlano = (hoje: string, dia: number) => somarDias(hoje, dia - 1);

/** Muda quando muda um livro, um prazo ou o fôlego: aí vale avisar de novo. */
export const assinatura = (livros: Book[], folego: number) =>
  `${folego}|${livros.filter((l) => l.status === 'Em jornada').map((l) => `${l.id}:${l.finishBy ?? ''}`).sort().join(',')}`;

/** Quando avisar no Início: dois ou mais livros com prazo pedindo mais do que cabe no dia. */
export function sufoco(state: AppState, hoje: string) {
  const folego = folegoDe(state.goal);
  const trechos = comoEsta(state.books.filter((l) => l.status === 'Em jornada'), hoje).filter((t) => t.porDia > 0);
  const pedem = trechos.reduce((n, t) => n + t.porDia, 0);
  return trechos.length > 1 && pedem > folego ? { trechos, pedem, folego, aceito: state.folegoAceito === assinatura(state.books, folego) } : null;
}

/** O próximo da fila com data, quando já há espaço no dia para ele. */
export function proximoDaFila(state: AppState, hoje: string) {
  const proximo = disputam(state.books).find((l) => l.status === 'Na fila');
  if (!proximo) return null;
  const [t] = comoEsta([proximo], hoje);
  return pedemHoje(state.books, hoje) + t.porDia <= folegoDe(state.goal) ? t : null;
}
