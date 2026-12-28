export type Papel = 'master' | 'moderador' | 'aluno';
export type BookStatus = 'Na fila' | 'Em jornada' | 'Concluído' | 'Pausado';

/** Enquadramento da foto no vidro: x e y de -1 a 1, zoom de 1 a 3, a = largura/altura. */
export interface Crop { x: number; y: number; zoom: number; a: number }
export interface Diver { name: string; photo: string | null; crop: Crop | null }
export interface Session { date: string; book: string; pages: number; minutes: number }

export interface BookNote { id: string; page: number | null; text: string; date: string }
export interface Book {
  id: string; title: string; author: string; isbn: string; totalPages: number; currentPage: number;
  status: BookStatus; rating: number | null; startedAt: string | null; notes: BookNote[]; cover: string | null;
}
/** Livro achado nas bases públicas. */
export interface FoundBook { isbn: string; title: string; author: string; pages: number | null; cover: string | null }
export interface Club {
  id: string; name: string; book: string; cadence: string; occupied: number; capacity: number | null; members: Diver[];
}
/** Clube que a pessoa ainda pode entrar sem convite. Sem nomes nem fotos de quem está nele. */
export interface OpenClub { id: string; name: string; description: string; book: string; cadence: string; occupied: number; capacity: number | null }
export interface Lesson { id: string; title: string; body: string; video: string; done: boolean }
export interface Course {
  id: string; title: string; description: string; detail: string; occupied: number; capacity: number | null;
  enrolled: boolean; lessons: Lesson[];
}
export interface Message { id: string; title: string; body: string; date: string; read: boolean }
export interface MissionDay { date: string; done: boolean }

export interface AppState {
  user: Diver & { email?: string; role: Papel; church?: string };
  points: number;
  goal: { kind: 'pages' | 'minutes'; value: number; todayPages: number; todayMinutes: number };
  books: Book[];
  /** Leituras por dia e livro, mais recentes primeiro. */
  sessions: Session[];
  clubs: Club[];
  openClubs: OpenClub[];
  courses: Course[];
  messages: Message[];
  missions: MissionDay[];
  bible: { book: string; chapter: number };
  theme: 'light' | 'dark';
  /** Já passou pelas boas-vindas. */
  welcomed: boolean;
}
