import { useEffect, useRef, useState } from 'react';
import '../styles/app.css';
import { Helmet, Mascot, BookCover } from './brand';
import {
  type AppState,
  type Book,
  type BookStatus,
  loadState,
  saveState,
  todayIso,
  levelOf,
  SESSION_KEY,
} from '../lib/store';
import { DEMO_CHAPTERS, TRANSLATIONS, DAILY_VERSE } from '../lib/bible-demo';

/**
 * App Mergulhando na Palavra (ilha React em /app).
 *
 * Etapa atual: estado local persistido no aparelho (src/lib/store.ts).
 * A autenticação aqui é de demonstração — aceita qualquer e-mail/senha
 * para o Fabio navegar o app hospedado. A conta real (hash, sessão no
 * servidor, confirmação por e-mail) entra com o MySQL, sem mudar as telas.
 */

type Tab = 'inicio' | 'biblia' | 'biblioteca' | 'clube' | 'missoes';
type View =
  | { kind: 'tab'; tab: Tab }
  | { kind: 'book'; id: string }
  | { kind: 'profile' }
  | { kind: 'add-book' };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z' },
  { id: 'biblia', label: 'Bíblia', icon: 'M6 3h13v18H6zM6 3v18M10 8h5M10 12h5' },
  { id: 'biblioteca', label: 'Biblioteca', icon: 'M5 4v16M10 4v16M15 5l4 15' },
  { id: 'clube', label: 'Clube', icon: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 11a3.5 3.5 0 1 0-1.6-6.6M17.5 15.2c2 .5 3.5 2.1 4 4.8' },
  { id: 'missoes', label: 'Missões', icon: 'M12 3l2.5 5.3 5.5.7-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.5-.7z' },
];

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export default function AppShell() {
  const [state, setState] = useState<AppState | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [view, setView] = useState<View>({ kind: 'tab', tab: 'inicio' });
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    setState(loadState());
    setLoggedIn(localStorage.getItem(SESSION_KEY) === '1');
  }, []);

  useEffect(() => {
    if (state) {
      saveState(state);
      document.documentElement.dataset.theme = state.theme;
    }
  }, [state]);

  if (!state) return <div className="app-wrap" aria-busy="true" />;

  const update = (fn: (s: AppState) => AppState) => setState((s) => (s ? fn(s) : s));

  if (!loggedIn) {
    return (
      <Login
        state={state}
        onEnter={() => {
          localStorage.setItem(SESSION_KEY, '1');
          setLoggedIn(true);
        }}
      />
    );
  }

  const tab: Tab = view.kind === 'tab' ? view.tab : view.kind === 'book' || view.kind === 'add-book' ? 'biblioteca' : 'inicio';
  const go = (t: Tab) => setView({ kind: 'tab', tab: t });

  const completeMission = () => {
    const today = todayIso();
    if (state.missions.some((m) => m.date === today && m.done)) return;
    update((s) => ({
      ...s,
      points: s.points + 1,
      missions: [...s.missions.filter((m) => m.date !== today), { date: today, done: true }],
    }));
    setCelebrating(true);
  };

  return (
    <div className="app-wrap">
      {view.kind === 'tab' && view.tab === 'inicio' && (
        <Home
          state={state}
          onProfile={() => setView({ kind: 'profile' })}
          onBook={(id) => setView({ kind: 'book', id })}
          onClub={() => go('clube')}
          onMission={completeMission}
        />
      )}
      {view.kind === 'tab' && view.tab === 'biblia' && (
        <Bible state={state} update={update} />
      )}
      {view.kind === 'tab' && view.tab === 'biblioteca' && (
        <Library
          state={state}
          onBook={(id) => setView({ kind: 'book', id })}
          onAdd={() => setView({ kind: 'add-book' })}
        />
      )}
      {view.kind === 'tab' && view.tab === 'clube' && <Club state={state} />}
      {view.kind === 'tab' && view.tab === 'missoes' && (
        <Missions state={state} onMission={completeMission} />
      )}
      {view.kind === 'book' && (
        <BookDetail
          state={state}
          bookId={view.id}
          update={update}
          onBack={() => go('biblioteca')}
        />
      )}
      {view.kind === 'add-book' && (
        <AddBook
          update={update}
          onDone={(id) => setView({ kind: 'book', id })}
          onBack={() => go('biblioteca')}
        />
      )}
      {view.kind === 'profile' && (
        <Profile
          state={state}
          update={update}
          onBack={() => go('inicio')}
          onLogout={() => {
            localStorage.removeItem(SESSION_KEY);
            setLoggedIn(false);
            setView({ kind: 'tab', tab: 'inicio' });
          }}
        />
      )}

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

function Login({ state, onEnter }: { state: AppState; onEnter: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  return (
    <main className="login">
      <div className="mascot-row">
        <Mascot size={128} />
      </div>
      <p className="eyebrow">Mergulhando na Palavra</p>
      <h1>A Palavra, com calma.</h1>
      <p className="lead">Leitura acompanhada, clube de leitura e uma missão por dia.</p>
      <div className="helmet-big">
        <Helmet name={state.user.name} photo={state.user.photo} size={92} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!email.includes('@') || password.length < 1) {
            setError('E-mail ou senha não conferem.');
            return;
          }
          onEnter();
        }}
      >
        {error && <p className="error">{error}</p>}
        <label className="field">
          <span>E-mail</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
          />
        </label>
        <label className="field">
          <span>Senha</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
          />
        </label>
        <button className="btn" type="submit">
          Entrar
        </button>
      </form>
    </main>
  );
}

function MissionCard({ state, onMission }: { state: AppState; onMission: () => void }) {
  const done = state.missions.some((m) => m.date === todayIso() && m.done);
  return (
    <section className="card mission" aria-label="Missão de hoje">
      <div>
        <p className="eyebrow">Missão de hoje</p>
        <p className="verse">“{DAILY_VERSE.text}”</p>
        <p className="ref">{DAILY_VERSE.reference}</p>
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
  onBook,
  onClub,
  onMission,
}: {
  state: AppState;
  onProfile: () => void;
  onBook: (id: string) => void;
  onClub: () => void;
  onMission: () => void;
}) {
  const current = state.books.find((b) => b.status === 'Em jornada') ?? state.books[0];
  return (
    <>
      <header className="home-head">
        <button className="avatar-btn" onClick={onProfile} aria-label="Meu perfil">
          <Helmet name={state.user.name} photo={state.user.photo} size={56} level={levelOf(state.points)} />
        </button>
        <div className="who">
          <p className="hello">Olá, {state.user.name}</p>
          <p className="date">{fmtDate(todayIso())}</p>
        </div>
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
  update,
  onBack,
}: {
  state: AppState;
  bookId: string;
  update: (fn: (s: AppState) => AppState) => void;
  onBack: () => void;
}) {
  const book = state.books.find((b) => b.id === bookId);
  const [page, setPage] = useState<string>(String(book?.currentPage ?? 0));
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  if (!book) return <p className="muted">Livro não encontrado.</p>;

  const patchBook = (patch: Partial<Book>) =>
    update((s) => ({ ...s, books: s.books.map((b) => (b.id === book.id ? { ...b, ...patch } : b)) }));

  const register = () => {
    const target = Math.max(0, Math.min(book.totalPages, parseInt(page, 10) || 0));
    const gained = Math.max(0, target - book.currentPage);
    const mins = Math.max(0, parseInt(minutes, 10) || 0);
    update((s) => ({
      ...s,
      goal: {
        ...s.goal,
        todayPages: s.goal.todayPages + gained,
        todayMinutes: s.goal.todayMinutes + mins,
      },
      books: s.books.map((b) =>
        b.id === book.id
          ? {
              ...b,
              currentPage: target,
              status: target >= b.totalPages ? 'Concluído' : b.status === 'Na fila' ? 'Em jornada' : b.status,
            }
          : b,
      ),
    }));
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
            <button key={s} className="chip" aria-pressed={book.status === s} onClick={() => patchBook({ status: s })}>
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
              {fmtDate(n.date)}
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
          onClick={() => {
            if (!note.trim()) return;
            patchBook({
              notes: [
                ...book.notes,
                { id: `n${Date.now()}`, page: book.currentPage, text: note.trim(), date: todayIso() },
              ],
            });
            setNote('');
          }}
        >
          Guardar anotação
        </button>
      </section>
    </>
  );
}

function AddBook({
  update,
  onDone,
  onBack,
}: {
  update: (fn: (s: AppState) => AppState) => void;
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
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const id = `livro-${Date.now()}`;
          update((s) => ({
            ...s,
            books: [
              ...s.books,
              {
                id,
                title: title.trim(),
                author: author.trim() || 'Autor não informado',
                isbn: isbn.trim(),
                totalPages: Math.max(1, parseInt(pages, 10) || 1),
                currentPage: 0,
                status,
                rating: null,
                startedAt: status === 'Em jornada' ? todayIso() : null,
                notes: [],
              },
            ],
          }));
          onDone(id);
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
          <input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} />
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

function Bible({ state, update }: { state: AppState; update: (fn: (s: AppState) => AppState) => void }) {
  const [translation, setTranslation] = useState('blivre');
  const idx = Math.max(
    0,
    DEMO_CHAPTERS.findIndex((c) => c.book === state.bible.book && c.chapter === state.bible.chapter),
  );
  const chapter = DEMO_CHAPTERS[idx];
  const goTo = (i: number) => {
    const c = DEMO_CHAPTERS[Math.max(0, Math.min(DEMO_CHAPTERS.length - 1, i))];
    update((s) => ({ ...s, bible: { book: c.book, chapter: c.chapter } }));
  };
  return (
    <>
      <p className="eyebrow">Bíblia</p>
      <h1 className="screen">
        {chapter.book} {chapter.chapter}
      </h1>
      <div className="bible-tools">
        <select
          aria-label="Livro e capítulo"
          value={idx}
          onChange={(e) => goTo(parseInt(e.target.value, 10))}
        >
          {DEMO_CHAPTERS.map((c, i) => (
            <option key={`${c.book}-${c.chapter}`} value={i}>
              {c.book} {c.chapter}
            </option>
          ))}
        </select>
        <select
          aria-label="Tradução"
          value={translation}
          onChange={(e) => setTranslation(e.target.value)}
        >
          {TRANSLATIONS.map((t) => (
            <option key={t.id} value={t.id} disabled={!t.available}>
              {t.label}
              {t.available ? '' : ' · em licenciamento'}
            </option>
          ))}
        </select>
      </div>
      <article className="verses">
        {chapter.verses.map((v, i) => (
          <p key={i}>
            <sup>{i + 1}</sup>
            {v}
          </p>
        ))}
      </article>
      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button className="btn-ghost" disabled={idx === 0} onClick={() => goTo(idx - 1)}>
          ← Anterior
        </button>
        <button
          className="btn-ghost"
          disabled={idx === DEMO_CHAPTERS.length - 1}
          onClick={() => goTo(idx + 1)}
          style={{ marginLeft: 'auto' }}
        >
          Próximo →
        </button>
      </div>
    </>
  );
}

function Club({ state }: { state: AppState }) {
  return (
    <>
      <p className="eyebrow">Clube</p>
      <h1 className="screen">Clube de leitura</h1>
      {state.clubs.map((club) => (
        <section className="card" key={club.id} style={{ marginBottom: 14 }} aria-label={club.name}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: 17 }}>{club.name}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {club.book} · {club.cadence}
              </p>
            </div>
            <span className="mark">
              {club.capacity ? `${club.occupied}/${club.capacity}` : club.occupied}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center' }}>
            {club.members.map((m) => (
              <Helmet key={m} name={m} photo={m === state.user.name ? state.user.photo : null} size={40} />
            ))}
            <span className="muted" style={{ fontSize: 13 }}>
              {club.members.join(', ')}
            </span>
          </div>
        </section>
      ))}

      <h2 className="block">Aprender</h2>
      <section className="card" style={{ marginBottom: 12 }}>
        <p className="eyebrow">Curso</p>
        <h3 style={{ margin: '6px 0 4px' }}>Como ler a Bíblia todos os dias</h3>
        <p className="muted" style={{ margin: '0 0 12px' }}>4 encontros · online</p>
        <span className="mark">12/30</span>
      </section>
      <section className="card">
        <p className="eyebrow">Evento</p>
        <h3 style={{ margin: '6px 0 4px' }}>Encontro do Mergulhando</h3>
        <p className="muted" style={{ margin: '0 0 12px' }}>Sábado · presencial</p>
        <span className="mark">8/40</span>
      </section>
    </>
  );
}

function Missions({ state, onMission }: { state: AppState; onMission: () => void }) {
  const today = todayIso();
  const past = state.missions.filter((m) => m.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const last = past[0];
  const weekDone = state.missions.filter((m) => m.done).length % 8;
  const level = levelOf(state.points);
  const goalMark =
    state.goal.kind === 'pages'
      ? `${Math.min(state.goal.todayPages, state.goal.value)}/${state.goal.value}`
      : `${state.goal.value} min`;
  const achievements = [
    { name: 'Primeira leitura', unlocked: state.points >= 1, progress: `${Math.min(state.points, 1)}/1` },
    { name: 'Três dias seguidos', unlocked: state.missions.filter((m) => m.done).length >= 3, progress: `${Math.min(state.missions.filter((m) => m.done).length, 3)}/3` },
    { name: 'Cem páginas', unlocked: false, progress: `${Math.min(state.books.reduce((a, b) => a + b.currentPage, 0), 100)}/100` },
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
            <span style={{ textTransform: 'capitalize' }}>{fmtDate(last.date)}</span>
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
            <p>Plano anual</p>
            <div className="bar" aria-hidden="true">
              <i style={{ width: '2%' }} />
            </div>
          </div>
          <span className="mark">7/365</span>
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
  update,
  onBack,
  onLogout,
}: {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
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
              onClick={() => update((s) => ({ ...s, user: { ...s.user, photo: null } }))}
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
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () =>
              update((s) => ({ ...s, user: { ...s.user, photo: String(reader.result) } }));
            reader.readAsDataURL(file);
          }}
        />
      </div>
      <section className="card">
        <label className="field">
          <span>Nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          className="btn-ghost"
          onClick={() => name.trim() && update((s) => ({ ...s, user: { ...s.user, name: name.trim() } }))}
        >
          Salvar nome
        </button>
        <h2 className="block">Tema</h2>
        <div className="seg" role="group" aria-label="Tema">
          <button aria-pressed={state.theme === 'light'} onClick={() => update((s) => ({ ...s, theme: 'light' }))}>
            Claro
          </button>
          <button aria-pressed={state.theme === 'dark'} onClick={() => update((s) => ({ ...s, theme: 'dark' }))}>
            Escuro
          </button>
        </div>
        <h2 className="block">Meta do dia</h2>
        <div className="seg" role="group" aria-label="Meta do dia">
          <button
            aria-pressed={state.goal.kind === 'pages'}
            onClick={() => update((s) => ({ ...s, goal: { ...s.goal, kind: 'pages', value: 20 } }))}
          >
            20 páginas
          </button>
          <button
            aria-pressed={state.goal.kind === 'minutes'}
            onClick={() => update((s) => ({ ...s, goal: { ...s.goal, kind: 'minutes', value: 20 } }))}
          >
            20 min
          </button>
        </div>
      </section>
      <button className="btn-ghost" style={{ width: '100%', marginTop: 16 }} onClick={onLogout}>
        Sair
      </button>
    </>
  );
}
