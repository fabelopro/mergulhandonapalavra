import { hojeIso, somarDias } from './datas';
import { PONTOS } from './pontos';
import type { AppState, BookStatus } from './tipos';

/**
 * Modo demonstração: usado só enquanto a hospedagem não tem banco configurado.
 * Os dados ficam no aparelho. Com DATABASE_URL, o app usa /api/app.
 */

const KEY = 'mergulhando-demo-v4';
export const SESSION_KEY = 'mergulhando-sessao-v1';

function seedState(): AppState {
  const hoje = hojeIso();
  return {
    user: { name: 'Fabio', photo: null, crop: null, role: 'aluno' },
    points: 20,
    goal: { kind: 'pages', value: 20, todayPages: 10, todayMinutes: 0 },
    folegoAceito: null,
    books: [{
      id: 'vida-intelectual', title: 'A vida intelectual: seu espírito, suas condições, seus métodos', author: 'Antonin-Dalmace Sertillanges',
      isbn: '9788594090195', totalPages: 217, currentPage: 50, status: 'Em jornada', rating: 5, startedAt: somarDias(hoje, -1), notes: [], cover: null, finishedAt: null, finishBy: null, readToday: 0, createdAt: somarDias(hoje, -1), abandonedAt: null, startOn: null,
    }],
    clubs: [
      { id: 'clube-celula', cover: '/clubes/celula.webp', name: 'Clube da célula', book: 'Célula forte', cadence: 'Segundas · online', occupied: 1, capacity: null, members: [{ name: 'Fabio', photo: null, crop: null }], next: null, week: null },
      { id: 'clube-negocios', cover: '/clubes/negocios.webp', name: 'Clube de negócios', book: 'Estratégia e gestão', cadence: 'Quinzenal · híbrido', occupied: 1, capacity: 20, members: [{ name: 'Fabio', photo: null, crop: null }], next: null, week: null },
    ],
    openClubs: [],
    profiles: [],
    courses: [],
    messages: [],
    events: [], banners: [], shares: [], achievements: [], celebrate: [], plan: { start: null, done: [] }, marks: [], goals: [], reminder: null, mail: { on: false, verified: false },
    missions: [{ date: somarDias(hoje, -2), done: true }, { date: somarDias(hoje, -1), done: true }],
    bible: { book: 'PSA', chapter: 1 },
    theme: 'light',
    welcomed: true,
    sessions: [],
  };
}

export function loadState(): AppState {
  try {
    const salvo = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(salvo?.books)) return { ...seedState(), ...salvo };
  } catch { /* volta ao inicial */ }
  return seedState();
}

export function saveState(state: AppState): void {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* segue em memória */ }
}

type Dados = Record<string, any>;

/** As mesmas ações do servidor, aplicadas ao estado local. */
export function aplicarLocal(s: AppState, acao: string, d: Dados): { estado: AppState; resultado: unknown } {
  const livro = (muda: (b: AppState['books'][number]) => Partial<AppState['books'][number]>) => ({ ...s, books: s.books.map((b) => (b.id === d.livro ? { ...b, ...muda(b) } : b)) });
  const ok = (estado: AppState, resultado: unknown = null) => ({ estado, resultado });
  const hoje = hojeIso();
  const contarDia = (e: AppState): AppState => (e.missions.some((m) => m.date === hoje) ? e : { ...e, points: e.points + PONTOS.missao, missions: [...e.missions, { date: hoje, done: true }] });
  switch (acao) {
    case 'livroAdicionar': {
      const id = `livro-${Date.now()}`;
      return ok({ ...s, books: [{ id, title: d.titulo, author: d.autor, isbn: d.isbn, totalPages: d.paginas, currentPage: d.status === 'Concluído' ? d.paginas : (d.pagina ?? 0), status: d.status, rating: null, startedAt: d.status === 'Na fila' ? null : (d.inicio ?? hoje), notes: [], cover: null, finishedAt: d.status === 'Concluído' ? (d.fim ?? hoje) : null, finishBy: d.prazo ?? null, readToday: 0, createdAt: hoje, abandonedAt: d.status === 'Abandonado' ? hoje : null, startOn: d.status === 'Na fila' && d.inicio > hoje ? d.inicio : null }, ...s.books] }, { novo: id });
    }
    case 'leituraRegistrar': {
      const atual = s.books.find((b) => b.id === d.livro)!;
      const alvo = Math.min(d.pagina, atual.totalPages);
      const status: BookStatus = alvo >= atual.totalPages ? 'Concluído' : atual.status === 'Pausado' ? 'Pausado' : 'Em jornada';
      return ok(contarDia({ ...livro(() => ({ currentPage: alvo, status, finishedAt: status === 'Concluído' ? hoje : null, abandonedAt: null, startOn: null })), sessions: [{ date: hoje, book: atual.title, pages: Math.max(0, alvo - atual.currentPage), minutes: d.minutos || 0 }, ...s.sessions], goal: { ...s.goal, todayPages: s.goal.todayPages + Math.max(0, alvo - atual.currentPage), todayMinutes: s.goal.todayMinutes + (d.minutos || 0) } }));
    }
    case 'livroEditar': return ok(livro(() => ({ title: d.titulo, author: d.autor, isbn: d.isbn, totalPages: d.paginas })));
    case 'livroExcluir': return ok({ ...s, books: s.books.filter((b) => b.id !== d.livro) });
    case 'capaSalvar': return ok(livro(() => ({ cover: d.capa })));
    case 'fotoEnquadrar': return ok({ ...s, user: { ...s.user, crop: d.crop } });
    case 'livroStatus': return ok(livro((b) => ({ status: d.status, startOn: null, finishBy: d.status === 'Em jornada' && b.startOn && b.finishBy ? somarDias(hoje, Math.round((Date.parse(b.finishBy) - Date.parse(b.startOn)) / 86_400_000)) : b.finishBy, finishedAt: d.status === 'Concluído' ? (b.finishedAt ?? hoje) : null, abandonedAt: d.status === 'Abandonado' ? hoje : null })));
    case 'notaAdicionar': return ok(livro((b) => ({ notes: [...b.notes, { id: `n${Date.now()}`, page: b.currentPage, text: d.texto, date: hoje }] })));
    case 'perfilSalvar': return ok({ ...s, user: { ...s.user, name: d.nome } });
    case 'fotoSalvar': return ok({ ...s, user: { ...s.user, photo: d.foto, crop: d.crop ?? null } });
    case 'livroAvaliar': return ok(livro(() => ({ rating: d.nota })));
    case 'planoComecar': return ok({ ...s, plan: { start: d.inicio, done: [] } });
    case 'planoMarcar': return ok(d.lido === false ? { ...s, plan: { ...s.plan, done: s.plan.done.filter((n) => n !== d.dia) } } : contarDia({ ...s, plan: { ...s.plan, done: [...s.plan.done, d.dia] } }));
    case 'missaoReflexao': return ok({ ...s, missions: s.missions.map((m) => (m.date === d.dia ? { ...m, reflection: d.texto || null } : m)) });
    case 'versiculoCompartilhar': return ok(s.shares.includes(hoje) ? s : contarDia({ ...s, points: s.points + PONTOS.espalhe, shares: [...s.shares, hoje] }));
    case 'celebrado': return ok({ ...s, celebrate: [] });
    case 'versiculoDestacar':
    case 'versiculoAnotar': {
      const mesmo = (m: AppState['marks'][number]) => m.book === d.livro && m.chapter === d.capitulo && m.verse === d.versiculo;
      const atual = s.marks.find(mesmo) ?? { book: d.livro, chapter: d.capitulo, verse: d.versiculo, color: null, note: '' };
      const nova = acao === 'versiculoAnotar' ? { ...atual, note: d.texto } : { ...atual, color: d.cor };
      return ok({ ...s, marks: [...(nova.color || nova.note ? [nova] : []), ...s.marks.filter((m) => !mesmo(m))] });
    }
    case 'metaSalvar': return ok({ ...s, goal: { ...s.goal, kind: d.tipo, value: d.valor } });
    case 'folegoManter': return ok({ ...s, folegoAceito: d.como });
    case 'folegoOrganizar': {
      const plano = new Map((d.livros as Dados[]).map((l) => [l.livro, l]));
      return ok({ ...s, goal: d.folego ? { ...s.goal, kind: 'pages', value: d.folego } : s.goal, books: s.books.map((b) => {
        const l = plano.get(b.id);
        return l ? { ...b, status: ({ ler: 'Em jornada', fila: 'Na fila', pausa: 'Pausado' } as const)[l.situacao as 'ler'], finishBy: l.prazo ?? null, startOn: l.situacao === 'fila' ? l.inicio : null } : b;
      }) });
    }
    case 'livroJornada': return ok(livro((b) => (b.status === 'Concluído'
      ? { startedAt: d.inicio, finishedAt: d.fim }
      : d.inicio > hoje ? { status: 'Na fila', startOn: d.inicio, finishBy: d.prazo, abandonedAt: null } : { status: 'Em jornada', startedAt: d.inicio, startOn: null, finishBy: d.prazo, abandonedAt: null })));
    case 'livroPrazo': return ok(livro(() => ({ finishBy: d.prazo ?? null })));
    case 'temaSalvar': return ok({ ...s, theme: d.tema });
    case 'bibliaPosicao': return ok({ ...s, bible: { book: d.livro, chapter: d.capitulo } });
    default: throw new Error('Disponível quando o banco de dados for ligado.');
  }
}
