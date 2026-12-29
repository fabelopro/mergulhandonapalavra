export type Papel = 'master' | 'moderador' | 'aluno';
export type BookStatus = 'Na fila' | 'Em jornada' | 'Concluído' | 'Pausado' | 'Abandonado';

/** Enquadramento da foto no vidro: x e y de -1 a 1, zoom de 1 a 3, a = largura/altura. */
export interface Crop { x: number; y: number; zoom: number; a: number }
export interface Diver { name: string; photo: string | null; crop: Crop | null }
export interface Session { date: string; book: string; pages: number; minutes: number }

export interface BookNote { id: string; page: number | null; text: string; date: string }
export interface Book {
  id: string; title: string; author: string; isbn: string; totalPages: number; currentPage: number;
  status: BookStatus; rating: number | null; startedAt: string | null; finishedAt: string | null; notes: BookNote[]; cover: string | null;
  /** Até quando a pessoa quer terminar, e as páginas dele lidas hoje. */
  finishBy: string | null; readToday: number;
  createdAt: string; abandonedAt: string | null;
  /** Na fila com data para começar, pelo plano do fôlego. */
  startOn: string | null;
}
/** Livro achado nas bases públicas. */
export interface FoundBook { isbn: string; title: string; author: string; pages: number | null; cover: string | null }
export interface Club {
  id: string; name: string; cover: string; book: string; cadence: string; occupied: number; capacity: number | null; members: Diver[]; next: Meeting | null;
  /** Missões da turma nesta semana e a meta coletiva. Nunca mostra quem fez ou deixou de fazer. */
  week: { done: number; target: number } | null;
}
/** Datas locais de São Paulo: AAAA-MM-DDTHH:MM. */
export interface Meeting { id: string; title: string; start: string; place: string; url: string; notes: string }
export interface Speech { id: string; author: Diver; text: string; at: string; canDelete: boolean }
export interface ClubPost extends Speech { pinned: boolean; comments: Speech[] }
export interface ClubRoom { id: string; leader: boolean; member: boolean; meetings: Meeting[]; posts: ClubPost[] }
export interface Banner { id: string; title: string; image: string; target: 'nenhum' | 'evento' | 'curso' | 'link'; ref: string }
export interface AppEvent { id: string; kind: 'imersao' | 'capacitacao' | 'workshop' | 'congresso' | null; cover: string | null; title: string; description: string; start: string; end: string | null; place: string; url: string; occupied: number; capacity: number | null; going: boolean }
export interface Achievement { code: string; name: string; description: string; target: number; progress: number; points: number | null; unlocked: boolean; date: string | null; times: number }
export interface Celebration { id: string; code: string; name: string; description: string; points: number }
export interface GoalTarget { id: string; kind: 'livros' | 'biblia' | 'livre'; amount: number; label: string; done: number; total: number }
export interface Goal { id: string; title: string; start: string; due: string; done: boolean; books: string[]; targets: GoalTarget[] }
export interface VerseRef { book: string; chapter: number; verse: number }
export interface VerseMark extends VerseRef { color: string | null; note: string }
export interface VerseHit extends VerseRef { text: string }
/** Um sentido da palavra no dicionário da UBS. `here`: é o usado no versículo aberto. `review`: tradução ainda sem revisão humana. */
export interface Sense { terms: string[]; definition: string; uses: number; here: boolean; review: boolean }
export interface StrongEntry { id: string; lemma: string; translit: string; gloss: string; count: number; portuguese: string[]; senses: Sense[] }
/** Clube que a pessoa ainda pode entrar sem convite. Sem nomes nem fotos de quem está nele. */
export interface OpenClub { id: string; name: string; cover: string; description: string; book: string; cadence: string; occupied: number; capacity: number | null }
export interface Lesson { id: string; title: string; body: string; video: string; done: boolean }
export interface Course {
  id: string; title: string; description: string; detail: string; occupied: number; capacity: number | null;
  enrolled: boolean; lessons: Lesson[]; cover: string | null; start: string | null;
}
export interface Message { id: string; title: string; body: string; date: string; read: boolean }
export interface MissionDay { date: string; done: boolean; reflection?: string | null }

export interface AppState {
  /** Perfis nas redes que rendem pontos ao compartilhar, uma vez por mês. */
  profiles: { kind: 'app' | 'igreja'; name: string; url: string; done: boolean }[];
  user: Diver & { email?: string; role: Papel; church?: string };
  points: number;
  /** Meta do dia: o fôlego que a pessoa escolheu. Os prazos dos livros não mudam a meta. */
  goal: { kind: 'pages' | 'minutes'; value: number; todayPages: number; todayMinutes: number };
  /** Situação de livros e prazos que a pessoa decidiu manter, mesmo acima do fôlego. */
  folegoAceito: string | null;
  books: Book[];
  /** Leituras por dia e livro, mais recentes primeiro. */
  sessions: Session[];
  clubs: Club[];
  openClubs: OpenClub[];
  courses: Course[];
  events: AppEvent[];
  banners: Banner[];
  messages: Message[];
  missions: MissionDay[];
  /** Dias em que compartilhou um versículo (missão "Espalhe a Palavra"). */
  shares: string[];
  achievements: Achievement[];
  celebrate: Celebration[];
  /** Plano anual: começo e dias já lidos. */
  plan: { start: string | null; done: number[] };
  marks: VerseMark[];
  /** Objetivos da pessoa. A liderança nunca vê. */
  goals: Goal[];
  reminder: string | null;
  /** E-mail: envio ligado na hospedagem e endereço confirmado. */
  mail: { on: boolean; verified: boolean };
  bible: { book: string; chapter: number };
  theme: 'light' | 'dark';
  /** Já passou pelas boas-vindas. */
  welcomed: boolean;
}
