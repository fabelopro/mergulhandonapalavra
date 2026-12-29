import type { AppState, Book } from './tipos';
import { somarDias } from './datas';
import { comoEsta, folegoDe } from './folego';

/** O mínimo para planejar: serve para o livro cadastrado e para o que ainda está no formulário. */
export type Planejavel = Pick<Book, 'totalPages' | 'currentPage' | 'readToday'> & { id?: string };
export interface Datas { inicio: string; prazo: string }

export const entreDias = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);
export const restante = (l: Planejavel) => Math.max(1, l.totalPages - l.currentPage + l.readToday);
export const porDiaEm = (l: Planejavel, d: Datas) => Math.ceil(restante(l) / Math.max(1, entreDias(d.inicio, d.prazo) + 1));

const outros = (state: AppState, l: Planejavel, hoje: string) => comoEsta(state.books.filter((b) => b.id !== l.id), hoje);

/** Páginas que os outros livros já ocupam num dia. */
export const ocupadoEm = (state: AppState, l: Planejavel, dia: string, hoje: string) => {
  const n = entreDias(hoje, dia) + 1;
  return outros(state, l, hoje).reduce((s, t) => s + (t.ate && t.de <= n && t.ate >= n ? t.porDia : 0), 0);
};

/** Primeiro dia com espaço de verdade: quando outro livro termina e sobra pelo menos metade do dia. */
export function primeiraVaga(state: AppState, l: Planejavel, hoje: string): { dia: string; depoisDe: Book | null } {
  const folego = folegoDe(state.goal);
  const fins = outros(state, l, hoje).filter((t) => t.ate).sort((a, b) => a.ate! - b.ate!);
  if (folego - ocupadoEm(state, l, hoje, hoje) >= folego / 2) return { dia: hoje, depoisDe: null };
  for (const t of fins) {
    const dia = somarDias(hoje, t.ate!);
    if (folego - ocupadoEm(state, l, dia, hoje) >= folego / 2) return { dia, depoisDe: t.livro };
  }
  return { dia: hoje, depoisDe: null };
}

/** O plano que o app propõe: cabe no dia da pessoa, sem apressar um livro curto. Com o dia cheio, propõe meio dia de leitura em vez de arrastar o livro por anos, e a tela mostra o aperto. */
export function sugerir(state: AppState, l: Planejavel, inicio: string, hoje: string): Datas {
  const folego = folegoDe(state.goal);
  const sobra = folego - ocupadoEm(state, l, inicio, hoje);
  const livre = sobra >= folego / 4 ? sobra : Math.max(1, Math.round(folego / 2));
  const dias = Math.min(1000, Math.max(Math.ceil(restante(l) / livre), Math.min(7, restante(l))));
  return { inicio, prazo: somarDias(inicio, dias - 1) };
}

/** Até onde a linha do tempo vai: do mais corrido ao mais tranquilo que ainda faz sentido. */
export const alcance = (l: Planejavel, folego: number) => Math.min(1000, Math.max(30, Math.ceil(restante(l) / Math.max(1, Math.floor(folego / 5)))));

/** Páginas por dia que a pessoa vem lendo neste livro, contando os dias sem leitura. Nulo enquanto é cedo para dizer. */
export function ritmoReal(state: AppState, l: Book, hoje: string): number | null {
  if (!l.startedAt) return null;
  const leituras = state.sessions.filter((s) => s.book === l.title && s.pages > 0 && s.date >= l.startedAt!);
  if (!leituras.length) return null;
  const desde = [l.startedAt, somarDias(hoje, -13)].sort()[1];
  const dias = entreDias(desde, hoje) + 1;
  const lidas = leituras.filter((s) => s.date >= desde).reduce((n, s) => n + s.pages, 0);
  return dias >= 3 && lidas > 0 ? lidas / dias : null;
}

/** Quando termina, se continuar como vem lendo. */
export const projecao = (state: AppState, l: Book, hoje: string) => {
  const ritmo = ritmoReal(state, l, hoje);
  return ritmo ? { ritmo, fim: somarDias(hoje, Math.min(3000, Math.ceil((l.totalPages - l.currentPage) / ritmo))) } : null;
};

/** Minutos por página, medidos quando a pessoa anota o tempo; sem isso, dois. */
export function minutosPorPagina(state: AppState): number {
  const com = state.sessions.filter((s) => s.minutes > 0 && s.pages > 0);
  const p = com.reduce((n, s) => n + s.pages, 0);
  return p >= 30 ? Math.min(6, Math.max(0.5, com.reduce((n, s) => n + s.minutes, 0) / p)) : 2;
}

/** Página alcançada em cada dia de leitura, para o gráfico. */
export function caminho(state: AppState, l: Book, hoje: string): [string, number][] {
  const inicio = l.startedAt ?? hoje;
  const dias = state.sessions.filter((s) => s.book === l.title && s.date >= inicio).sort((a, b) => a.date.localeCompare(b.date));
  let pagina = Math.max(0, l.currentPage - dias.reduce((n, s) => n + s.pages, 0));
  const pontos: [string, number][] = [[inicio, pagina]];
  for (const s of dias) { pagina += s.pages; pontos.push([s.date, Math.min(l.totalPages, pagina)]); }
  pontos.push([hoje, l.currentPage]);
  return pontos;
}
