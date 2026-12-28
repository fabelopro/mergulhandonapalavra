export type Papel = 'master' | 'moderador' | 'aluno';
export type BookStatus = 'Na fila' | 'Em jornada' | 'Concluído' | 'Pausado';

export interface BookNote { id: string; page: number | null; text: string; date: string }
export interface Book {
  id: string; title: string; author: string; isbn: string; totalPages: number; currentPage: number;
  status: BookStatus; rating: number | null; startedAt: string | null; notes: BookNote[];
}
export interface Club {
  id: string; name: string; book: string; cadence: string; occupied: number; capacity: number | null; members: string[];
}
export interface Lesson { id: string; title: string; body: string; video: string; done: boolean }
export interface Course {
  id: string; title: string; description: string; detail: string; occupied: number; capacity: number | null;
  enrolled: boolean; lessons: Lesson[];
}
export interface Message { id: string; title: string; body: string; date: string; read: boolean }
export interface MissionDay { date: string; done: boolean }

export interface AppState {
  user: { name: string; photo: string | null; email?: string; role: Papel; church?: string };
  points: number;
  goal: { kind: 'pages' | 'minutes'; value: number; todayPages: number; todayMinutes: number };
  books: Book[];
  clubs: Club[];
  courses: Course[];
  messages: Message[];
  missions: MissionDay[];
  bible: { book: string; chapter: number };
  theme: 'light' | 'dark';
}
