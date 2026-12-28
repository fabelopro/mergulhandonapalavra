import type { AppEvent, AppState, Course } from './tipos';

/** Formatos da aba Eventos. O curso tem aulas e matrícula; os outros têm data e presença. */
export const FORMATOS_DE_EVENTO = { curso: ['Curso', 'Cursos'], imersao: ['Imersão', 'Imersões'], capacitacao: ['Capacitação', 'Capacitações'], workshop: ['Workshop', 'Workshops'], congresso: ['Congresso', 'Congressos'] } as const;
export type FormatoDeEvento = keyof typeof FORMATOS_DE_EVENTO;
export const TIPOS_COM_DATA = ['imersao', 'capacitacao', 'workshop', 'congresso'] as const;

export type ItemDaAgenda = { tipo: 'evento'; formato: FormatoDeEvento | null; inicio: string; e: AppEvent } | { tipo: 'curso'; formato: 'curso'; inicio: string | null; c: Course };

/** Tudo junto, do mais próximo ao mais distante. Curso sem data fica no fim. */
export const agenda = (s: Pick<AppState, 'events' | 'courses'>): ItemDaAgenda[] =>
  [...s.events.map((e): ItemDaAgenda => ({ tipo: 'evento', formato: e.kind, inicio: e.start, e })), ...s.courses.map((c): ItemDaAgenda => ({ tipo: 'curso', formato: 'curso', inicio: c.start, c }))].sort((a, b) => (a.inicio ?? '9999').localeCompare(b.inicio ?? '9999'));
