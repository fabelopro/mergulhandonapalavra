import { useEffect, useState } from 'react';
import '../styles/app.css';
import { BookCover, Helmet, Icone, MESTRE, Mestre } from './brand';
import { BoasVindas } from './BoasVindas';
import { BookDetail, BookForm, Library, metaDeHoje, Sessions, type Agir } from './Livros';
import { Profile } from './Perfil';
import { aplicarLocal, loadState, saveState, levelOf, SESSION_KEY } from '../lib/store';
import type { AppState, Course, OpenClub } from '../lib/tipos';
import { api, aplicarTema, temaSalvo } from '../lib/api';
import { formatarDia, hojeIso, inicioDaSemana, somarDias } from '../lib/datas';
import { versoDoDia } from '../lib/versiculos';
import { SUGESTOES_DE_CLUBE } from '../lib/sugestoes';
import { BOOKS } from '../lib/bible-books';
import { AcharLivro, type Escolhido } from './AcharLivro';
import { Conta } from './Conta';

/**
 * App do aluno (ilha React em /app). Com banco, fala com /api/app; sem banco,
 * roda em demonstração no aparelho (src/lib/store.ts). As telas são as mesmas.
 */

type Tab = 'inicio' | 'biblia' | 'biblioteca' | 'clube' | 'missoes';
type View =
  | { kind: 'tab'; tab: Tab }
  | { kind: 'book'; id: string }
  | { kind: 'profile' }
  | { kind: 'find-book'; camera?: boolean }
  | { kind: 'add-book'; inicial: Escolhido | null }
  | { kind: 'edit-book'; id: string }
  | { kind: 'sessions' }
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
    if (state && fase === 'dentro') {
      aplicarTema(state.theme);
      try { localStorage.setItem('mergulhando-nome', state.user.name.split(' ')[0]); } catch { /* sem armazenamento */ }
    }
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

  if (!state.welcomed) return <><BoasVindas state={state} agir={agir} onFim={(livro) => setView(livro ? { kind: 'find-book' } : { kind: 'tab', tab: 'inicio' })} />{aviso && <p className="toast" role="alert">{aviso}</p>}</>;

  const tab: Tab = view.kind === 'tab' ? view.tab : ['book', 'find-book', 'add-book', 'edit-book', 'sessions'].includes(view.kind) ? 'biblioteca' : view.kind === 'course' ? 'clube' : 'inicio';
  const go = (t: Tab) => { setView({ kind: 'tab', tab: t }); window.scrollTo(0, 0); };

  const completeMission = async () => {
    if (state.missions.some((m) => m.date === hojeIso())) return;
    if (await agir('missaoConcluir')) setCelebrating(true);
  };

  return (
    <div className={`app-wrap${view.kind === 'tab' && tab === 'inicio' ? ' amplo' : ''}`}>
      {demo && <p className="demo-tag">Demonstração: os dados ficam só neste aparelho.</p>}
      {view.kind === 'tab' && view.tab === 'inicio' && (
        <Home
          state={state}
          onProfile={() => setView({ kind: 'profile' })}
          onMessages={() => setView({ kind: 'messages' })}
          onBook={(id) => setView({ kind: 'book', id })}
          onAdd={() => setView({ kind: 'find-book' })}
          onClub={() => go('clube')}
          onEnterClub={(id) => agir('clubeParticipar', { clube: id })}
          onLibrary={() => go('biblioteca')}
          onMission={completeMission}
        />
      )}
      {view.kind === 'tab' && view.tab === 'biblia' && <Bible state={state} agir={agir} />}
      {view.kind === 'tab' && view.tab === 'biblioteca' && (
        <Library state={state} onBook={(id) => setView({ kind: 'book', id })} onAdd={() => setView({ kind: 'find-book' })} onScan={() => setView({ kind: 'find-book', camera: true })} onSessions={() => setView({ kind: 'sessions' })} />
      )}
      {view.kind === 'tab' && view.tab === 'clube' && <Club state={state} agir={agir} onCourse={(id) => setView({ kind: 'course', id })} />}
      {view.kind === 'tab' && view.tab === 'missoes' && <Missions state={state} onMission={completeMission} />}
      {view.kind === 'book' && <BookDetail key={view.id} state={state} bookId={view.id} agir={agir} onBack={() => go('biblioteca')} onEdit={() => setView({ kind: 'edit-book', id: view.id })} />}
      {view.kind === 'find-book' && <AcharLivro state={state} camera={view.camera} onEscolher={(inicial) => setView({ kind: 'add-book', inicial })} onBook={(id) => setView({ kind: 'book', id })} onBack={() => go('biblioteca')} />}
      {(view.kind === 'add-book' || view.kind === 'edit-book') && (
        <BookForm
          livro={view.kind === 'edit-book' ? state.books.find((b) => b.id === view.id) : undefined}
          inicial={view.kind === 'add-book' ? view.inicial : null}
          agir={agir}
          onDone={(id) => setView({ kind: 'book', id })}
          onBack={() => (view.kind === 'edit-book' ? setView({ kind: 'book', id: view.id }) : setView({ kind: 'find-book' }))}
          onDeleted={() => go('biblioteca')}
        />
      )}
      {view.kind === 'sessions' && <Sessions state={state} onBack={() => go('biblioteca')} />}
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
            <Mestre altura={220} />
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

function MissaoDeHoje({ state, onMission }: { state: AppState; onMission: () => void }) {
  const verso = versoDoDia(hojeIso());
  const done = state.missions.some((m) => m.date === hojeIso() && m.done);
  return (
    <section className={`palavra${done ? ' feita' : ''}`} aria-label="Missão de hoje">
      <blockquote>{verso.text}</blockquote>
      <div className="linha">
        <cite>{verso.reference}</cite>
        {done ? <span className="done-tag"><Icone nome="certo" tamanho={18} /> Missão feita</span> : <button className="btn-ouro" onClick={onMission}>Li hoje <b>+1</b></button>}
      </div>
    </section>
  );
}

function Home({
  state,
  onProfile,
  onMessages,
  onBook,
  onAdd,
  onClub,
  onEnterClub,
  onLibrary,
  onMission,
}: {
  state: AppState;
  onProfile: () => void;
  onMessages: () => void;
  onBook: (id: string) => void;
  onAdd: () => void;
  onClub: () => void;
  onEnterClub: (id: string) => Promise<unknown>;
  onLibrary: () => void;
  onMission: () => void;
}) {
  const current = state.books.find((b) => b.status === 'Em jornada');
  const espera = state.books.filter((b) => b.status === 'Na fila' || b.status === 'Pausado').slice(0, 3);
  const novas = state.messages.filter((m) => !m.read).length;
  return (
    <div className="inicio">
      <header className="home-head">
        <button className="avatar-btn" onClick={onProfile} aria-label="Meu perfil">
          <Helmet {...state.user} size={84} level={levelOf(state.points)} />
        </button>
        <div className="who">
          <h1 className="hello">Olá, {state.user.name.split(' ')[0]}</h1>
          <p className="date">{formatarDia(hojeIso()).replace('-feira', '')}{state.points > 0 && <> · <b>{state.points} {state.points === 1 ? 'pt' : 'pts'}</b></>}</p>
        </div>
        {state.messages.length > 0 && (
          <button className="bell" onClick={onMessages} aria-label={novas ? `Mensagens, ${novas} novas` : 'Mensagens'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4" />
            </svg>
            {novas > 0 && <span>{novas}</span>}
          </button>
        )}
      </header>

      {current ? (
        <section className="hero lendo" aria-label="Onde você parou">
          <BookCover {...current} large />
          <div className="hero-texto">
            <h2>{current.title}</h2>
            <p className="author">{current.author}</p>
          </div>
          <div className="hero-pe">
            <p className="parou"><b>{current.currentPage}</b>/{current.totalPages}</p>
            <button className="btn" onClick={() => onBook(current.id)}>Continuar</button>
          </div>
          <i className="mare" style={{ width: `${Math.min(100, (current.currentPage / current.totalPages) * 100)}%` }} aria-hidden="true" />
        </section>
      ) : espera.length > 0 ? (
        <section className="hero escolha">
          <h2>Qual vem agora?</h2>
          <div className="estante">
            {espera.map((b) => <button key={b.id} onClick={() => onBook(b.id)} aria-label={`${b.title}, ${b.author}`}><BookCover {...b} large /></button>)}
          </div>
          <button className="hero-link" onClick={onLibrary}>Ver a Biblioteca</button>
        </section>
      ) : (
        <section className="hero mergulho">
          <div>
            <h2>Escolha o livro do próximo mergulho</h2>
            <button className="btn" onClick={onAdd}>Adicionar livro</button>
          </div>
          <img src={MESTRE.src} alt="" width={MESTRE.width} height={MESTRE.height} />
        </section>
      )}

      <MissaoDeHoje state={state} onMission={onMission} />

      {state.clubs.length > 0 ? (
        <section className="turmas">
          <h2>{state.clubs.length === 1 ? 'Seu clube' : 'Seus clubes'}</h2>
          {state.clubs.map((club) => (
            <button key={club.id} className="turma" onClick={onClub}>
              <span><strong>{club.name}</strong><small>{[club.book, club.cadence].filter(Boolean).join(' · ')}</small></span>
              <span className="fila">{club.members.slice(0, 4).map((m, i) => <Helmet key={i} {...m} size={44} />)}{club.occupied > 4 && <b>+{club.occupied - 4}</b>}</span>
            </button>
          ))}
        </section>
      ) : state.openClubs.length > 0 ? (
        <section className="turmas">
          <h2>Clubes abertos</h2>
          <ClubesAbertos clubes={state.openClubs} onEntrar={onEnterClub} />
        </section>
      ) : state.user.role !== 'aluno' && <ClubesSugeridos />}
    </div>
  );
}

/** Só a liderança vê, enquanto não há clube: abre o painel com o clube já preenchido. */
function ClubesSugeridos() {
  return (
    <section className="turmas">
      <h2>Sugestões de clubes</h2>
      <div className="abertos">
        {SUGESTOES_DE_CLUBE.map((c) => (
          <article key={c.id}>
            <h3>{c.nome}</h3>
            <p className="lendo-agora">{c.livro ? `Lendo ${c.livro}` : c.descricao}</p>
            <footer><small>{c.resumo}</small><a className="btn-ghost" href={`/painel?clube=${c.id}`}>Criar clube</a></footer>
          </article>
        ))}
      </div>
    </section>
  );
}

function ClubesAbertos({ clubes, onEntrar }: { clubes: OpenClub[]; onEntrar: (id: string) => Promise<unknown> }) {
  const [indo, setIndo] = useState('');
  return (
    <div className="abertos">
      {clubes.map((c) => (
        <article key={c.id}>
          <h3>{c.name}</h3>
          {c.book && <p className="lendo-agora">Lendo {c.book}</p>}
          {c.description && <p>{c.description}</p>}
          <footer>
            <small>{[c.cadence, c.capacity ? `${c.occupied}/${c.capacity}` : null].filter(Boolean).join(' · ')}</small>
            <button className="btn-ghost" disabled={Boolean(indo)} onClick={async () => { setIndo(c.id); await onEntrar(c.id); setIndo(''); }}>Participar</button>
          </footer>
        </article>
      ))}
    </div>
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
  const sozinho = state.clubs.length === 0;
  const convite = (
    <form
      className="convite-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (codigo.trim() && (await agir('clubeEntrar', { codigo }))) setCodigo('');
      }}
    >
      <label className="field">
        <span>Código do convite</span>
        <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
      </label>
      <button className="btn-ghost" type="submit">Entrar</button>
    </form>
  );
  return (
    <>
      <h1 className="screen">Clube</h1>
      {state.clubs.map((club) => (
        <section className="formatura" key={club.id} aria-label={club.name}>
          <h2>{club.name}</h2>
          <p>{[club.book, club.cadence].filter(Boolean).join(' · ')}</p>
          <div className="formacao">
            {club.members.slice(0, 11).map((m, i) => <Helmet key={i} {...m} size={56} />)}
            {club.members.length > 11 && <span className="num">+{club.members.length - 11}</span>}
          </div>
          {club.capacity && <small className="num">{vagas(club)}</small>}
        </section>
      ))}

      {state.openClubs.length > 0 && (
        <section className="turmas">
          <h2>{sozinho ? 'Clubes abertos' : 'Outros clubes abertos'}</h2>
          <ClubesAbertos clubes={state.openClubs} onEntrar={(id) => agir('clubeParticipar', { clube: id })} />
        </section>
      )}

      {sozinho && state.openClubs.length === 0 && state.user.role !== 'aluno' && <ClubesSugeridos />}

      {sozinho && state.openClubs.length === 0 && state.user.role === 'aluno' ? (
        <section className="chegada"><Mestre altura={210} /><h2>Entre na sua turma</h2>{convite}</section>
      ) : (
        <details className="convite"><summary>Tenho um convite</summary>{convite}</details>
      )}

      {state.courses.length > 0 && (
        <section className="turmas">
          <h2>Aprender</h2>
          {state.courses.map((c) => {
            const feitas = c.lessons.filter((l) => l.done).length;
            const comAulas = c.enrolled && c.lessons.length > 0;
            return (
              <button key={c.id} className="turma" onClick={() => onCourse(c.id)}>
                <span>
                  <strong>{c.title}</strong>
                  <small>{[c.detail, comAulas ? null : c.enrolled ? 'Inscrito' : null].filter(Boolean).join(' · ')}</small>
                  {comAulas && <span className="bar" aria-hidden="true"><i style={{ width: `${(feitas / c.lessons.length) * 100}%` }} /></span>}
                </span>
                <b className="num">{comAulas ? `${feitas}/${c.lessons.length}` : vagas(c)}</b>
              </button>
            );
          })}
        </section>
      )}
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
  const goalMark = metaDeHoje(state);
  const achievements = [
    { name: 'Primeira leitura', unlocked: paginas > 0, progress: '0/1' },
    { name: 'Três dias seguidos', unlocked: sequencia >= 3, progress: `${Math.min(sequencia, 3)}/3` },
    { name: 'Cem páginas', unlocked: paginas >= 100, progress: `${Math.min(paginas, 100)}/100` },
    { name: 'Livro concluído', unlocked: state.books.some((b) => b.status === 'Concluído'), progress: `${state.books.filter((b) => b.status === 'Concluído').length}/1` },
    { name: 'No clube', unlocked: state.clubs.length > 0, progress: `${Math.min(state.clubs.length, 1)}/1` },
  ];
  const parte = Math.min(1, (state.goal.kind === 'pages' ? state.goal.todayPages : state.goal.todayMinutes) / Math.max(1, state.goal.value));
  const [feito, total] = goalMark.split('/');
  return (
    <>
      <h1 className="screen">Missões</h1>
      <MissaoDeHoje state={state} onMission={onMission} />

      {last && (
        <p className="ultima">
          <span className="capitular">{formatarDia(last.date)}</span>
          {last.done ? <span className="done-tag"><Icone nome="certo" tamanho={18} /> +1</span> : <span className="muted">Não feita</span>}
        </p>
      )}

      <section className="objetivos">
        <h2>Objetivos</h2>
        <div className="meta-dia">
          <p><b>{feito}</b>{total && `/${total}`}<small>{state.goal.kind === 'pages' ? 'páginas hoje' : 'por dia'}</small></p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${parte * 100}%` }} /></div>
        </div>
        <div className="semana">
          <p>Semana <span className="num">{weekDone}/7</span></p>
          <ol aria-hidden="true">{Array.from({ length: 7 }, (_, i) => somarDias(segunda, i)).map((d, i) => <li key={d} className={diasFeitos.has(d) ? 'feito' : d === today ? 'hoje' : ''}>{'STQQSSD'[i]}</li>)}</ol>
        </div>
        <div className="semana">
          <p>Nível {level} <span className="num">{state.points % 50}/50</span></p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${((state.points % 50) / 50) * 100}%` }} /></div>
        </div>
      </section>

      <section className="medalhas">
        <h2>Conquistas</h2>
        <ul>
          {achievements.map((a) => (
            <li className={a.unlocked ? 'ganha' : ''} key={a.name}>
              <span aria-hidden="true">{a.unlocked ? <Icone nome="certo" tamanho={26} /> : a.progress}</span>
              {a.name}
              <span className="sr">{a.unlocked ? 'Conquistada' : a.progress}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
