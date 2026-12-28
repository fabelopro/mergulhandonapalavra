/**
 * Camada de dados do app (etapa local).
 *
 * Hoje persiste em localStorage, no aparelho. Na etapa MySQL, esta é a
 * única fronteira a trocar: as telas consomem `AppState` e as funções
 * daqui, sem saber onde os dados moram. Os dados iniciais são de
 * demonstração, fiéis ao protótipo (livro 50/217, 2 clubes, 2 pontos,
 * meta 20 págs), sem nenhum dado pessoal real: sem e-mail, sem senha,
 * sem código de convite, sem foto.
 */

export type BookStatus = 'Na fila' | 'Em jornada' | 'Concluído' | 'Pausado';

export interface BookNote {
  id: string;
  page: number | null;
  text: string;
  date: string; // ISO yyyy-mm-dd
}

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  rating: number | null;
  startedAt: string | null;
  notes: BookNote[];
}

export interface Club {
  id: string;
  name: string;
  book: string;
  cadence: string;
  occupied: number;
  capacity: number | null;
  members: string[];
}

export interface MissionDay {
  date: string; // ISO yyyy-mm-dd
  done: boolean;
}

export interface AppState {
  user: { name: string; photo: string | null };
  points: number;
  goal: { kind: 'pages' | 'minutes'; value: number; todayPages: number; todayMinutes: number };
  books: Book[];
  clubs: Club[];
  missions: MissionDay[]; // histórico, mais recente por último
  bible: { book: string; chapter: number };
  theme: 'light' | 'dark';
}

const KEY = 'mergulhando-app-v1';

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function seedState(): AppState {
  return {
    user: { name: 'Fabio', photo: null },
    points: 2,
    goal: { kind: 'pages', value: 20, todayPages: 10, todayMinutes: 0 },
    books: [
      {
        id: 'vida-intelectual',
        title: 'A vida intelectual: seu espírito, suas condições, seus métodos',
        author: 'Antonin-Dalmace Sertillanges',
        isbn: '9788594090195',
        totalPages: 217,
        currentPage: 50,
        status: 'Em jornada',
        rating: 5,
        startedAt: isoDaysAgo(1),
        notes: [
          { id: 'n1', page: 32, text: 'A vocação intelectual pede recolhimento e constância.', date: isoDaysAgo(1) },
          { id: 'n2', page: 50, text: 'Separar um horário fixo muda tudo.', date: todayIso() },
        ],
      },
    ],
    clubs: [
      {
        id: 'clube-celula',
        name: 'Clube da célula',
        book: 'Célula forte',
        cadence: 'Segundas · online',
        occupied: 1,
        capacity: null,
        members: ['Fabio'],
      },
      {
        id: 'clube-negocios',
        name: 'Clube de negócios',
        book: 'Estratégia e gestão',
        cadence: 'Quinzenal · híbrido',
        occupied: 1,
        capacity: 20,
        members: ['Fabio'],
      },
    ],
    missions: [
      { date: isoDaysAgo(2), done: true },
      { date: isoDaysAgo(1), done: true },
    ],
    bible: { book: 'Salmos', chapter: 1 },
    theme: 'light',
  };
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.books)) return seedState();
    return { ...seedState(), ...parsed };
  } catch {
    return seedState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // armazenamento cheio/indisponível: o app segue em memória
  }
}

export const SESSION_KEY = 'mergulhando-sessao-v1';

export function levelOf(points: number): number {
  return Math.floor(points / 50) + 1;
}
