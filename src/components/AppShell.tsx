import { useEffect, useRef, useState } from 'react';
import '../styles/app.css';
import { Helmet, Mascot, BookCover } from './brand';
import { aplicarLocal, loadState, saveState, levelOf, SESSION_KEY } from '../lib/store';
import type { AppState, BookStatus, Course } from '../lib/tipos';
import { api, aplicarTema, temaSalvo } from '../lib/api';
import { formatarDia, hojeIso, inicioDaSemana, somarDias } from '../lib/datas';
import { versoDoDia } from '../lib/versiculos';
import { BOOKS } from '../lib/bible-books';
import { Conta } from './Conta';

/**
 * App do aluno (ilha React em /app). Com banco, fala com /api/app; sem banco,
 * roda em demonstração no aparelho (src/lib/store.ts). As telas são as mesmas.
 */

/** Executa uma ação. Devolve o resultado, ou undefined se falhou (o aviso já aparece). */
type Agir = (acao: string, dados?: Record<string, unknown>) => Promise<any>;

type Tab = 'inicio' | 'biblia' | 'biblioteca' | 'clube' | 'missoes';
type View =
  | { kind: 'tab'; tab: Tab }
  | { kind: 'book'; id: string }
  | { kind: 'profile' }
  | { kind: 'add-book' }
  | { kind: 'course'; id: string }
  | { kind: 'messages' };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z' },
  { id: 'biblia', label: 'Bíblia', icon: 'M6 3h13v18H6zM6 3v18M10 8h5M10 12h5' },
  { id: 'biblioteca', label: 'Biblioteca', icon: 'M5 4v16M10 4v16M15 5l4 15' },
  { id: 'clube', label: 'Clube', icon: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 11a3.5 3.5 0 1 0-1.6-6.6M17.5 15.2c2 .5 3.5 2.1 4 4.8' },
  { id: 'missoes', label: 'Missões', icon: 'M12 3l2.5 5.3 5.5.7-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.5-.7z' },
];

export default function AppShell({ modo, convite }: { modo: 'demo' | 'servidor'; convite?: string }) {
  const [state, setState] = useState<AppState | null>(null);
  const [fase, setFase] = useState<'abrindo' | 'fora' | 'dentro' | 'falha'>('abrindo');
  const [view, setView] = useState<View>({ kind: 'tab', tab: 'inicio' });
  const [celebrating, setCelebrating] = useState(false);
  const [aviso, setAviso] = useState('');
  const demo = modo === 'demo';

  const abrir = async () => {
    if (demo) {
      setState(loadState());
      setFase(localStorage.getItem(SESSION_KEY) === '1' ? 'dentro' : 'fora');
      return;
    }
    try {
      setState(await api<AppState>('app'));
      setFase('dentro');
      if (convite) {
        const { estado } = await api('app', 'clubeEntrar', { codigo: convite });
        setState(estado);
        history.replaceState(null, '', '/app');
        setView({ kind: 'tab', tab: 'clube' });
      }
    } catch (erro) {
      const { status, message } = erro as Error & { status?: number };
      if (status === 401) setFase('fora');
      else {
        setAviso(message);
        setFase((atual) => (atual === 'dentro' ? atual : 'falha'));
      }
    }
  };

  useEffect(() => {
    aplicarTema(temaSalvo());
    void abrir();
  }, []);

  useEffect(() => {
    if (state && fase === 'dentro') aplicarTema(state.theme);
    if (state && demo) saveState(state);
  }, [state, fase]);

  useEffect(() => {
    if (!aviso) return;
    const relogio = setTimeout(() => setAviso(''), 6000);
    return () => clearTimeout(relogio);
  }, [aviso]);

  const agir: Agir = async (acao, dados = {}) => {
    try {
      const { estado, resultado } = demo ? aplicarLocal(state!, acao, dados) : await api('app', acao, dados);
      setState(estado);
      setAviso('');
      return resultado ?? true;
    } catch (erro) {
      const { status, message } = erro as Error & { status?: number };
      if (status === 401) setFase('fora');
      setAviso(message);
      return undefined;
    }
  };

  if (fase === 'abrindo') return <div className="app-wrap" aria-busy="true" />;
  if (fase === 'falha') {
    return (
      <main className="login">
        <Mascot size={110} />
        <p className="lead" role="alert">{aviso || 'Não deu certo abrir o app agora.'}</p>
        <button className="btn" onClick={() => { setFase('abrindo'); void abrir(); }}>Tentar de novo</button>
      </main>
    );
  }
  if (fase === 'fora' || !state) {
    return (
      <Conta
        demo={demo}
        convite={convite}
        onEnter={(papel) => {
          if (demo) localStorage.setItem(SESSION_KEY, '1');
          if (papel === 'master' || papel === 'moderador') location.href = '/painel';
          else void abrir();
        }}
      />
    );
  }

  const tab: Tab = view.kind === 'tab' ? view.tab : view.kind === 'book' || view.kind === 'add-book' ? 'biblioteca' : view.kind === 'course' ? 'clube' : 'inicio';
  const go = (t: Tab) => setView({ kind: 'tab', tab: t });

  const completeMission = async () => {
    if (state.missions.some((m) => m.date === hojeIso())) return;
    if (await agir('missaoConcluir')) setCelebrating(true);
  };

  return (
    <div className="app-wrap">
      {demo && <p className="demo-tag">Demonstração: os dados ficam só neste aparelho.</p>}
      {view.kind === 'tab' && view.tab === 'inicio' && (
        <Home
          state={state}
          onProfile={() => setView({ kind: 'profile' })}
          onMessages={() => setView({ kind: 'messages' })}
          onBook={(id) => setView({ kind: 'book', id })}
          onClub={() => go('clube')}
          onMission={completeMission}
        />
      )}
      {view.kind === 'tab' && view.tab === 'biblia' && <Bible state={state} agir={agir} />}
      {view.kind === 'tab' && view.tab === 'biblioteca' && (
        <Library state={state} onBook={(id) => setView({ kind: 'book', id })} onAdd={() => setView({ kind: 'add-book' })} />
      )}
      {view.kind === 'tab' && view.tab === 'clube' && <Club state={state} agir={agir} onCourse={(id) => setView({ kind: 'course', id })} />}
      {view.kind === 'tab' && view.tab === 'missoes' && <Missions state={state} onMission={completeMission} />}
      {view.kind === 'book' && <BookDetail key={view.id} state={state} bookId={view.id} agir={agir} onBack={() => go('biblioteca')} />}
      {view.kind === 'add-book' && <AddBook agir={agir} onDone={(id) => setView({ kind: 'book', id })} onBack={() => go('biblioteca')} />}
      {view.kind === 'course' && <CourseDetail course={state.courses.find((c) => c.id === view.id)} agir={agir} onBack={() => go('clube')} />}
      {view.kind === 'messages' && <Messages state={state} agir={agir} onBack={() => go('inicio')} />}
      {view.kind === 'profile' && (
        <Profile
          state={state}
          demo={demo}
          agir={agir}
          onBack={() => go('inicio')}
          onLogout={async () => {
            if (demo) localStorage.removeItem(SESSION_KEY);
            else await api('conta', 'sair').catch(() => {});
            setFase('fora');
            setView({ kind: 'tab', tab: 'inicio' });
          }}
        />
      )}

      {aviso && <p className="toast" role="alert">{aviso}</p>}

      <nav className="tabbar" aria-label="Navegação principal">
        <div className="tabbar-inner">
          {TABS.map((t) => (
            <button
              key={t.id}
              className="tab"
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => go(t.id)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={t.icon} />
              </svg>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {celebrating && (
        <div className="celebrate" role="dialog" aria-label="Missão concluída">
          <div className="card">
            <div className="bubbles" aria-hidden="true">
              {[18, 42, 66, 84].map((left, i) => (
                <i key={left} style={{ left: `${left}%`, width: 10 + i * 4, height: 10 + i * 4 }} />
              ))}
            </div>
            <Mascot size={110} />
            <h2>Missão de hoje feita</h2>
            <p>
              <span className="mark mark-gold">+1</span>
            </p>
            <button className="btn" onClick={() => setCelebrating(false)}>
              Continuar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MissionCard({ state, onMission }: { state: AppState; onMission: () => void }) {
  const verso = versoDoDia(hojeIso());
  const done = state.missions.some((m) => m.date === hojeIso() && m.done);
  return (
    <section className="card mission" aria-label="Missão de hoje">
      <div>
        <p className="eyebrow">Missão de hoje</p>
        <p className="verse">“{verso.text}”</p>
        <p className="ref">{verso.reference}</p>
      </div>
      <div className="side">
        <span className="mark mark-gold">+1</span>
        <div>
          {done ? (
            <span className="done-tag">Feita</span>
          ) : (
            <button className="btn-subtle" onClick={onMission}>
              Li hoje
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function Home({
  state,
  onProfile,
  onMessages,
  onBook,
  onClub,
  onMission,
}: {
  state: AppState;
  onProfile: () => void;
  onMessages: () => void;
  onBook: (id: string) => void;
  onClub: () => void;
  onMission: () => void;
}) {
  const current = state.books.find((b) => b.status === 'Em jornada');
  const novas = state.messages.filter((m) => !m.read).length;
  return (
    <>
      <header className="home-head">
        <button className="avatar-btn" onClick={onProfile} aria-label="Meu perfil">
          <Helmet name={state.user.name} photo={state.user.photo} size={56} level={levelOf(state.points)} />
        </button>
        <div className="who">
          <p className="hello">Olá, {state.user.name}</p>
          <p className="date">{formatarDia(hojeIso())}</p>
        </div>
        {state.messages.length > 0 && (
          <button className="bell" onClick={onMessages} aria-label={novas ? `Mensagens, ${novas} novas` : 'Mensagens'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4" />
            </svg>
            {novas > 0 && <span>{novas}</span>}
          </button>
        )}
        <span className="mark">{state.points} pts</span>
      </header>

      {current ? (
        <section className="hero" aria-label="Onde você parou">
          <p className="eyebrow">Onde você parou</p>
          <div className="hero-row">
            <BookCover title={current.title} author={current.author} large />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2>{current.title}</h2>
              <p className="author">{current.author}</p>
              <span className="mark">
                {current.currentPage}/{current.totalPages}
              </span>
              <div className="bar" style={{ marginTop: 12 }} aria-hidden="true">
                <i style={{ width: `${Math.min(100, (current.currentPage / current.totalPages) * 100)}%` }} />
              </div>
            </div>
          </div>
          <button className="btn" onClick={() => onBook(current.id)}>
            Continuar leitura
          </button>
        </section>
      ) : (
        <section className="card empty">
          <Mascot size={84} />
          <p>Nenhum livro em jornada. Adicione o primeiro na Biblioteca.</p>
        </section>
      )}

      <MissionCard state={state} onMission={onMission} />

      <h2 className="block">Seus clubes</h2>
      {state.clubs.length === 0 ? (
        <section className="card empty">
          <p>Entre num clube pelo convite da sua turma.</p>
          <button className="btn-ghost" onClick={onClub}>Tenho um convite</button>
        </section>
      ) : (
        <div className={`carousel${state.clubs.length === 1 ? ' single' : ''}`}>
          {state.clubs.map((club) => (
            <button key={club.id} className="card club-card" onClick={onClub}>
              <h3>{club.name}</h3>
              <p>
                {club.book}
                <br />
                {club.cadence}
              </p>
              <span className="row">
                <span className="mark">
                  {club.capacity ? `${club.occupied}/${club.capacity}` : club.occupied}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const STATUSES: BookStatus[] = ['Na fila', 'Em jornada', 'Concluído', 'Pausado'];

function Library({
  state,
  onBook,
  onAdd,
}: {
  state: AppState;
  onBook: (id: string) => void;
  onAdd: () => void;
}) {
  const [filter, setFilter] = useState<BookStatus | 'Todos'>('Todos');
  const books = state.books.filter((b) => filter === 'Todos' || b.status === filter);
  return (
    <>
      <p className="eyebrow">Biblioteca</p>
      <h1 className="screen">Seus livros</h1>
      <div className="chips" style={{ marginBottom: 16 }}>
        {(['Todos', ...STATUSES] as const).map((s) => (
          <button key={s} className="chip" aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s}
          </button>
        ))}
      </div>
      {books.length === 0 ? (
        <section className="card empty">
          <Mascot size={84} />
          <p>Nada por aqui ainda.</p>
          <button className="btn" onClick={onAdd}>
            Adicionar livro
          </button>
        </section>
      ) : (
        books.map((book) => (
          <button key={book.id} className="card book-row" onClick={() => onBook(book.id)}>
            <BookCover title={book.title} author={book.author} />
            <span className="grow">
              <span className="status">{book.status}</span>
              <h3>{book.title}</h3>
              <p className="author">{book.author}</p>
              <span className="bar" aria-hidden="true">
                <i style={{ width: `${Math.min(100, (book.currentPage / book.totalPages) * 100)}%` }} />
              </span>
            </span>
            <span className="mark">
              {book.currentPage}/{book.totalPages}
            </span>
          </button>
        ))
      )}
      {books.length > 0 && (
        <button className="btn" style={{ width: '100%', marginTop: 8 }} onClick={onAdd}>
          Adicionar livro
        </button>
      )}
    </>
  );
}

function BookDetail({
  state,
  bookId,
  agir,
  onBack,
}: {
  state: AppState;
  bookId: string;
  agir: Agir;
  onBack: () => void;
}) {
  const book = state.books.find((b) => b.id === bookId);
  const [page, setPage] = useState<string>(String(book?.currentPage ?? 0));
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  if (!book) return <p className="muted">Livro não encontrado.</p>;

  const register = async () => {
    setSaved(false);
    const ok = await agir('leituraRegistrar', { livro: book.id, pagina: Math.min(book.totalPages, Number(page) || 0), minutos: Number(minutes) || 0 });
    if (!ok) return;
    setMinutes('');
    setSaved(true);
  };

  const goalMark =
    state.goal.kind === 'pages'
      ? `${Math.min(state.goal.todayPages, state.goal.value)}/${state.goal.value}`
      : `${state.goal.value} min`;

  return (
    <>
      <button className="btn-subtle" onClick={onBack}>
        ← Biblioteca
      </button>
      <div className="detail-head" style={{ marginTop: 8 }}>
        <BookCover title={book.title} author={book.author} large />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="status">{book.status}</span>
          <h1>{book.title}</h1>
          <p className="muted" style={{ margin: '0 0 10px' }}>
            {book.author}
          </p>
          <span className="mark">
            {book.currentPage}/{book.totalPages}
          </span>
          <div className="bar" style={{ marginTop: 12 }} aria-hidden="true">
            <i style={{ width: `${Math.min(100, (book.currentPage / book.totalPages) * 100)}%` }} />
          </div>
        </div>
      </div>

      <section className="card" style={{ marginTop: 20 }} aria-label="Atualizar leitura">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <strong>Atualizar leitura</strong>
          <span className="mark">{goalMark}</span>
        </div>
        <div className="chips" style={{ marginBottom: 14 }}>
          {[5, 10, 15, 20].map((n) => (
            <button
              key={n}
              className="chip"
              onClick={() => setPage(String(Math.min(book.totalPages, (parseInt(page, 10) || 0) + n)))}
            >
              +{n}
            </button>
          ))}
        </div>
        <div className="page-form">
          <label className="field">
            <span>Página onde parou</span>
            <input inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} />
          </label>
          <label className="field">
            <span>Minutos (opcional)</span>
            <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
          <button className="btn" onClick={register}>
            Registrar
          </button>
        </div>
        {saved && <p className="done-tag" style={{ marginTop: 12 }}>Leitura registrada.</p>}
        <div className="chips" style={{ marginTop: 16 }}>
          {STATUSES.map((s) => (
            <button key={s} className="chip" aria-pressed={book.status === s} onClick={() => agir('livroStatus', { livro: book.id, status: s })}>
              {s}
            </button>
          ))}
        </div>
      </section>

      <h2 className="block">Anotações</h2>
      <section className="card">
        {book.notes.length === 0 && <p className="muted">Anote o que ficar da leitura.</p>}
        {book.notes.map((n) => (
          <div className="note" key={n.id}>
            <p>{n.text}</p>
            <small>
              {n.page != null ? `Pág. ${n.page} · ` : ''}
              {formatarDia(n.date)}
            </small>
          </div>
        ))}
        {book.status === 'Concluído' && book.notes.length > 0 && (
          <p className="muted" style={{ marginTop: 14 }}>
            Compilado pronto: {book.notes.length} anotações deste livro.
          </p>
        )}
        <label className="field" style={{ marginTop: 16 }}>
          <span>Nova anotação</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button
          className="btn-ghost"
          onClick={async () => {
            if (note.trim() && (await agir('notaAdicionar', { livro: book.id, texto: note.trim() }))) setNote('');
          }}
        >
          Guardar anotação
        </button>
      </section>
    </>
  );
}

function AddBook({
  agir,
  onDone,
  onBack,
}: {
  agir: Agir;
  onDone: (id: string) => void;
  onBack: () => void;
}) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [pages, setPages] = useState('');
  const [status, setStatus] = useState<BookStatus>('Na fila');
  return (
    <>
      <button className="btn-subtle" onClick={onBack}>
        ← Biblioteca
      </button>
      <h1 className="screen" style={{ marginTop: 8 }}>
        Adicionar livro
      </h1>
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          const criado = await agir('livroAdicionar', { titulo: title.trim(), autor: author.trim(), isbn: isbn.trim(), paginas: Number(pages), status });
          if (criado) onDone(criado.novo);
        }}
      >
        <label className="field">
          <span>Título</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="field">
          <span>Autor</span>
          <input value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label className="field">
          <span>ISBN</span>
          <input inputMode="numeric" value={isbn} onChange={(e) => setIsbn(e.target.value)} placeholder="978…" />
        </label>
        <label className="field">
          <span>Páginas</span>
          <input type="number" min="1" max="20000" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} required />
        </label>
        <div className="chips" style={{ marginBottom: 16 }}>
          {STATUSES.map((s) => (
            <button type="button" key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
              {s}
            </button>
          ))}
        </div>
        <button className="btn" type="submit" style={{ width: '100%' }}>
          Adicionar
        </button>
      </form>
    </>
  );
}

const arquivosDaBiblia = new Map<string, Promise<string[][]>>();
const abrirLivro = (id: string) => {
  if (!arquivosDaBiblia.has(id)) {
    const pedido = fetch(`/biblia/${id}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('falhou'))));
    pedido.catch(() => arquivosDaBiblia.delete(id));
    arquivosDaBiblia.set(id, pedido);
  }
  return arquivosDaBiblia.get(id)!;
};

function Bible({ state, agir }: { state: AppState; agir: Agir }) {
  const [lugar, setLugar] = useState(() => (BOOKS.some((b) => b.id === state.bible.book) ? state.bible : { book: 'GEN', chapter: 1 }));
  const [versos, setVersos] = useState<string[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const idx = BOOKS.findIndex((b) => b.id === lugar.book);
  const livro = BOOKS[idx];

  useEffect(() => {
    let atual = true;
    setVersos(null);
    setFalhou(false);
    abrirLivro(lugar.book).then((c) => atual && setVersos(c[lugar.chapter - 1]), () => atual && setFalhou(true));
    return () => { atual = false; };
  }, [lugar]);

  const goTo = (book: string, chapter: number) => {
    setLugar({ book, chapter });
    window.scrollTo(0, 0);
    void agir('bibliaPosicao', { livro: book, capitulo: chapter });
  };
  const anterior = lugar.chapter > 1 ? () => goTo(livro.id, lugar.chapter - 1) : idx > 0 ? () => goTo(BOOKS[idx - 1].id, BOOKS[idx - 1].chapters) : null;
  const proximo = lugar.chapter < livro.chapters ? () => goTo(livro.id, lugar.chapter + 1) : idx < BOOKS.length - 1 ? () => goTo(BOOKS[idx + 1].id, 1) : null;

  return (
    <>
      <p className="eyebrow">Bíblia</p>
      <h1 className="screen">
        {livro.name} {lugar.chapter}
      </h1>
      <div className="bible-tools">
        <select aria-label="Livro" value={livro.id} onChange={(e) => goTo(e.target.value, 1)}>
          <optgroup label="Antigo Testamento">
            {BOOKS.slice(0, 39).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </optgroup>
          <optgroup label="Novo Testamento">
            {BOOKS.slice(39).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </optgroup>
        </select>
        <select aria-label="Capítulo" value={lugar.chapter} onChange={(e) => goTo(livro.id, Number(e.target.value))}>
          {Array.from({ length: livro.chapters }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label="Tradução" defaultValue="blivre">
          <option value="blivre">Bíblia Livre</option>
          {['ARA', 'NVI', 'ARC', 'NAA'].map((t) => <option key={t} disabled>{t} · em licenciamento</option>)}
        </select>
      </div>
      <article className="verses" aria-busy={!versos && !falhou}>
        {falhou && <p className="muted">Não deu certo abrir este capítulo. Confira sua internet.</p>}
        {versos?.map((v, i) => (
          <p key={i}>
            <sup>{i + 1}</sup>
            {v}
          </p>
        ))}
      </article>
      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button className="btn-ghost" disabled={!anterior} onClick={() => anterior?.()}>← Anterior</button>
        <button className="btn-ghost" disabled={!proximo} onClick={() => proximo?.()} style={{ marginLeft: 'auto' }}>Próximo →</button>
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 24 }}>Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 BR.</p>
    </>
  );
}

const vagas = (item: { occupied: number; capacity: number | null }) => (item.capacity ? `${item.occupied}/${item.capacity}` : item.occupied);

function Club({ state, agir, onCourse }: { state: AppState; agir: Agir; onCourse: (id: string) => void }) {
  const [codigo, setCodigo] = useState('');
  return (
    <>
      <p className="eyebrow">Clube</p>
      <h1 className="screen">Clube de leitura</h1>
      {state.clubs.map((club) => (
        <section className="card" key={club.id} style={{ marginBottom: 14 }} aria-label={club.name}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: 17 }}>{club.name}</h3>
              <p className="muted" style={{ margin: 0 }}>{[club.book, club.cadence].filter(Boolean).join(' · ')}</p>
            </div>
            <span className="mark">{vagas(club)}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            {club.members.slice(0, 8).map((m, i) => (
              <Helmet key={i} name={m} photo={m === state.user.name ? state.user.photo : null} size={40} />
            ))}
            <span className="muted" style={{ fontSize: 13 }}>
              {club.members.slice(0, 8).join(', ')}{club.members.length > 8 ? ` +${club.members.length - 8}` : ''}
            </span>
          </div>
        </section>
      ))}
      <form
        className="card convite-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (codigo.trim() && (await agir('clubeEntrar', { codigo }))) setCodigo('');
        }}
      >
        <label className="field">
          <span>Código do convite</span>
          <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
        </label>
        <button className="btn-ghost" type="submit">Entrar na turma</button>
      </form>

      <h2 className="block">Aprender</h2>
      {state.courses.length === 0 && <section className="card empty"><p style={{ margin: 0 }}>Nenhum curso aberto agora.</p></section>}
      {state.courses.map((c) => {
        const feitas = c.lessons.filter((l) => l.done).length;
        return (
          <button key={c.id} className="card book-row" onClick={() => onCourse(c.id)}>
            <span className="grow">
              <span className="status">{c.enrolled ? 'Inscrito' : 'Curso'}</span>
              <h3>{c.title}</h3>
              {c.detail && <p className="author">{c.detail}</p>}
              {c.enrolled && c.lessons.length > 0 && <span className="bar" aria-hidden="true"><i style={{ width: `${(feitas / c.lessons.length) * 100}%` }} /></span>}
            </span>
            <span className="mark">{c.enrolled && c.lessons.length > 0 ? `${feitas}/${c.lessons.length}` : vagas(c)}</span>
          </button>
        );
      })}
    </>
  );
}

function CourseDetail({ course, agir, onBack }: { course?: Course; agir: Agir; onBack: () => void }) {
  if (!course) return <><button className="btn-subtle" onClick={onBack}>← Clube</button><p className="muted">Este curso não está mais disponível.</p></>;
  return (
    <>
      <button className="btn-subtle" onClick={onBack}>← Clube</button>
      <h1 className="screen" style={{ margin: '8px 0 6px' }}>{course.title}</h1>
      <p className="muted" style={{ margin: '0 0 14px' }}>{course.detail} <span className="mark">{vagas(course)}</span></p>
      {course.description && <p className="texto">{course.description}</p>}
      {!course.enrolled && <button className="btn" style={{ width: '100%' }} onClick={() => agir('cursoInscrever', { curso: course.id })}>Quero participar</button>}
      {course.enrolled && <h2 className="block">Aulas</h2>}
      {course.enrolled && course.lessons.length === 0 && <section className="card empty"><p style={{ margin: 0 }}>As aulas chegam em breve.</p></section>}
      {course.lessons.map((l) => (
        <details className="card aula" key={l.id}>
          <summary><span>{l.title}</span>{l.done && <span className="done-tag">Feita</span>}</summary>
          {l.body && <p className="texto">{l.body}</p>}
          {l.video && <p><a href={l.video} target="_blank" rel="noopener noreferrer">Assistir ao vídeo</a></p>}
          <button className="btn-ghost" onClick={() => agir('aulaConcluir', { aula: l.id, feita: !l.done })}>{l.done ? 'Marcar como não feita' : 'Concluir aula'}</button>
        </details>
      ))}
    </>
  );
}

function Messages({ state, agir, onBack }: { state: AppState; agir: Agir; onBack: () => void }) {
  return (
    <>
      <button className="btn-subtle" onClick={onBack}>← Início</button>
      <h1 className="screen" style={{ marginTop: 8 }}>Mensagens</h1>
      {state.messages.map((m) => (
        <details className="card aula" key={m.id} onToggle={(e) => { if (e.currentTarget.open && !m.read) void agir('mensagemLer', { mensagem: m.id }); }}>
          <summary>
            <span>{m.title}<small className="muted">{formatarDia(m.date, { day: 'numeric', month: 'long' })}</small></span>
            {!m.read && <span className="nova">Nova</span>}
          </summary>
          <p className="texto">{m.body}</p>
        </details>
      ))}
    </>
  );
}

function Missions({ state, onMission }: { state: AppState; onMission: () => void }) {
  const today = hojeIso();
  const segunda = inicioDaSemana(today);
  const diasFeitos = new Set(state.missions.map((m) => m.date));
  const past = state.missions.filter((m) => m.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const ontem = somarDias(today, -1);
  const last = past[0] && (diasFeitos.has(ontem) ? past[0] : { date: ontem, done: false });
  const weekDone = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)).filter((d) => diasFeitos.has(d)).length;
  let sequencia = 0;
  for (let d = diasFeitos.has(today) ? today : ontem; diasFeitos.has(d); d = somarDias(d, -1)) sequencia += 1;
  const paginas = state.books.reduce((a, b) => a + b.currentPage, 0);
  const level = levelOf(state.points);
  const goalMark =
    state.goal.kind === 'pages'
      ? `${Math.min(state.goal.todayPages, state.goal.value)}/${state.goal.value}`
      : `${state.goal.value} min`;
  const achievements = [
    { name: 'Primeira leitura', unlocked: paginas > 0, progress: '0/1' },
    { name: 'Três dias seguidos', unlocked: sequencia >= 3, progress: `${Math.min(sequencia, 3)}/3` },
    { name: 'Cem páginas', unlocked: paginas >= 100, progress: `${Math.min(paginas, 100)}/100` },
    { name: 'Livro concluído', unlocked: state.books.some((b) => b.status === 'Concluído'), progress: `${state.books.filter((b) => b.status === 'Concluído').length}/1` },
    { name: 'No clube', unlocked: state.clubs.length > 0, progress: `${Math.min(state.clubs.length, 1)}/1` },
  ];
  return (
    <>
      <p className="eyebrow">Missões</p>
      <h1 className="screen">Seu caminho</h1>

      <h2 className="block" style={{ marginTop: 0 }}>Hoje</h2>
      <MissionCard state={state} onMission={onMission} />

      <h2 className="block">Última missão</h2>
      <section className="card">
        {last ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="capitular" style={{ display: 'block' }}>{formatarDia(last.date)}</span>
            {last.done ? <span className="done-tag">Feita · +1</span> : <span className="muted">Não feita</span>}
          </div>
        ) : (
          <p className="muted" style={{ margin: 0 }}>A de hoje é a primeira.</p>
        )}
      </section>

      <h2 className="block">Objetivos</h2>
      <section className="card">
        <div className="obj">
          <div className="grow">
            <p>Meta de hoje</p>
            <div className="bar" aria-hidden="true">
              <i
                style={{
                  width: `${Math.min(100, (state.goal.todayPages / Math.max(1, state.goal.value)) * 100)}%`,
                }}
              />
            </div>
          </div>
          <span className="mark">{goalMark}</span>
        </div>
        <div className="obj">
          <div className="grow">
            <p>Semana</p>
            <div className="bar" aria-hidden="true">
              <i style={{ width: `${(Math.min(weekDone, 7) / 7) * 100}%` }} />
            </div>
          </div>
          <span className="mark">{Math.min(weekDone, 7)}/7</span>
        </div>
        <div className="obj">
          <div className="grow">
            <p>Nível {level}</p>
            <div className="bar" aria-hidden="true">
              <i style={{ width: `${((state.points % 50) / 50) * 100}%` }} />
            </div>
          </div>
          <span className="mark">{state.points % 50}/50</span>
        </div>
      </section>

      <h2 className="block">Conquistas</h2>
      <section className="card">
        {achievements.map((a) => (
          <div className={`ach${a.unlocked ? ' unlocked' : ''}`} key={a.name}>
            <span className="medal" aria-hidden="true">
              {a.unlocked ? '★' : '·'}
            </span>
            <div style={{ flex: 1 }}>
              <p>{a.name}</p>
              <small>{a.unlocked ? 'Conquistada' : a.progress}</small>
            </div>
            {a.unlocked && <span className="mark mark-gold">✓</span>}
          </div>
        ))}
      </section>
    </>
  );
}

function Profile({
  state,
  demo,
  agir,
  onBack,
  onLogout,
}: {
  state: AppState;
  demo: boolean;
  agir: Agir;
  onBack: () => void;
  onLogout: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(state.user.name);
  return (
    <>
      <button className="btn-subtle" onClick={onBack}>
        ← Início
      </button>
      <h1 className="screen" style={{ marginTop: 8 }}>
        Meu perfil
      </h1>
      <div className="profile-head">
        <Helmet name={state.user.name} photo={state.user.photo} size={128} level={levelOf(state.points)} />
        <div>
          <button className="btn-subtle" onClick={() => fileRef.current?.click()}>
            {state.user.photo ? 'Trocar foto' : 'Adicionar foto'}
          </button>
          {state.user.photo && (
            <button
              className="btn-subtle"
              onClick={() => agir('fotoSalvar', { foto: null })}
            >
              Remover
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) await agir('fotoSalvar', { foto: await reduzirFoto(file) });
          }}
        />
      </div>
      {state.user.email && <p className="muted" style={{ textAlign: 'center', margin: '-8px 0 18px' }}>{state.user.email}{state.user.church && <><br />{state.user.church}</>}</p>}
      <section className="card">
        <label className="field">
          <span>Nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          className="btn-ghost"
          onClick={() => name.trim() && agir('perfilSalvar', { nome: name.trim() })}
        >
          Salvar nome
        </button>
        <h2 className="block">Tema</h2>
        <div className="seg" role="group" aria-label="Tema">
          <button aria-pressed={state.theme === 'light'} onClick={() => agir('temaSalvar', { tema: 'light' })}>
            Claro
          </button>
          <button aria-pressed={state.theme === 'dark'} onClick={() => agir('temaSalvar', { tema: 'dark' })}>
            Escuro
          </button>
        </div>
        <h2 className="block">Meta do dia</h2>
        <div className="seg" role="group" aria-label="Meta do dia">
          <button
            aria-pressed={state.goal.kind === 'pages'}
            onClick={() => agir('metaSalvar', { tipo: 'pages', valor: 20 })}
          >
            20 páginas
          </button>
          <button
            aria-pressed={state.goal.kind === 'minutes'}
            onClick={() => agir('metaSalvar', { tipo: 'minutes', valor: 20 })}
          >
            20 min
          </button>
        </div>
      </section>
      {!demo && <TrocarSenha />}
      {state.user.role !== 'aluno' && <a className="btn" style={{ width: '100%', marginTop: 16 }} href="/painel">Abrir o painel</a>}
      <button className="btn-ghost" style={{ width: '100%', marginTop: 16 }} onClick={onLogout}>
        Sair
      </button>
    </>
  );
}

/** Corta em quadrado e reduz a 320px, para carregar rápido e caber no banco. */
async function reduzirFoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    canvas.getContext('2d')!.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 320, 320);
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}

function TrocarSenha() {
  const [aviso, setAviso] = useState('');
  return (
    <details className="card aula" style={{ marginTop: 16 }}>
      <summary><span>Trocar senha</span></summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            await api('conta', 'trocarSenha', Object.fromEntries(new FormData(form)));
            form.reset();
            setAviso('Senha trocada. Os outros aparelhos foram desconectados.');
          } catch (erro) {
            setAviso((erro as Error).message);
          }
        }}
      >
        <label className="field"><span>Senha atual</span><input name="atual" type="password" autoComplete="current-password" required /></label>
        <label className="field"><span>Nova senha</span><input name="senha" type="password" autoComplete="new-password" minLength={8} required /></label>
        {aviso && <p role="status" style={{ margin: '0 0 12px' }}>{aviso}</p>}
        <button className="btn-ghost" type="submit">Salvar senha</button>
      </form>
    </details>
  );
}
