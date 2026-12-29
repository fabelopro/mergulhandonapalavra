import { useEffect, useRef, useState } from 'react';
import '../styles/app.css';
import { BookCover, Helmet, Icone, MESTRE } from './brand';
import { BoasVindas } from './BoasVindas';
import { Biblia, type Destino } from './Biblia';
import { Celebracao, montarFesta, type Festa } from './Celebracao';
import { Banners, type Abrir } from './Banners';
import { Setas } from './Setas';
import { EventosTab, vagas } from './Eventos';
import { ClubesNoInicio, ClubTab, SalaDoClube } from './Clube';
import { ritmoDoPrazo } from '../lib/ritmo';
import { diaCurto, paginas } from './Prazo';
import { BookDetail, BookForm, Library, metaDeHoje, ritmoDe, Sessions, type Agir } from './Livros';
import { Garrafa } from './Garrafa';
import { Inspiracao } from './Inspiracao';
import { Missions, PlanoAnual, PlanoNoInicio } from './Missoes';
import { Profile } from './Perfil';
import { aplicarLocal, loadState, saveState, SESSION_KEY } from '../lib/store';
import { nivelDe, sequencia } from '../lib/pontos';
import type { Book, AppState, Course } from '../lib/tipos';
import { api, aplicarTema, temaSalvo } from '../lib/api';
import { formatarDia, hojeIso } from '../lib/datas';
import { AcharLivro, type Escolhido } from './AcharLivro';
import { Conta, type Indicacao } from './Conta';
import { AvisoDoFolego, Folego } from './Folego';

/**
 * App do aluno (ilha React em /app). Com banco, fala com /api/app; sem banco,
 * roda em demonstração no aparelho (src/lib/store.ts). As telas são as mesmas.
 */

type Tab = 'inicio' | 'biblia' | 'biblioteca' | 'clube' | 'eventos';
type View =
  | { kind: 'tab'; tab: Tab; destino?: Destino; evento?: string }
  | { kind: 'missoes' }
  | { kind: 'book'; id: string }
  | { kind: 'profile' }
  | { kind: 'find-book'; camera?: boolean }
  | { kind: 'add-book'; inicial: Escolhido | null }
  | { kind: 'edit-book'; id: string }
  | { kind: 'sessions' }
  | { kind: 'plano' }
  | { kind: 'folego' }
  | { kind: 'club'; id: string }
  | { kind: 'course'; id: string }
  | { kind: 'messages' };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z' },
  { id: 'biblia', label: 'Bíblia', icon: 'M6 3h13v18H6zM6 3v18M10 8h5M10 12h5' },
  { id: 'biblioteca', label: 'Biblioteca', icon: 'M5 4v16M10 4v16M15 5l4 15' },
  { id: 'clube', label: 'Clubes', icon: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 11a3.5 3.5 0 1 0-1.6-6.6M17.5 15.2c2 .5 3.5 2.1 4 4.8' },
  { id: 'eventos', label: 'Eventos', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M12 12.6l.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z' },
];

export default function AppShell({ modo, convite, indicacao, correio = false }: { modo: 'demo' | 'servidor'; convite?: string; indicacao?: Indicacao; correio?: boolean }) {
  const [state, setState] = useState<AppState | null>(null);
  const [fase, setFase] = useState<'abrindo' | 'fora' | 'dentro' | 'falha'>('abrindo');
  const [view, setView] = useState<View>({ kind: 'tab', tab: 'inicio' });
  const [festa, setFesta] = useState<Festa | null>(null);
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

  // Conquistas novas viram uma festa só.
  useEffect(() => {
    if (!state?.welcomed || festa) return;
    const nova = montarFesta(state.celebrate);
    if (!nova) return;
    setFesta(nova);
  }, [state, festa]);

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
        indicacao={indicacao}
        correio={correio}
        onEnter={(papel) => {
          if (demo) localStorage.setItem(SESSION_KEY, '1');
          if (papel === 'master' || papel === 'moderador') location.href = '/painel';
          else void abrir();
        }}
      />
    );
  }

  if (!state.welcomed) return <><BoasVindas state={state} agir={agir} onFim={(livro) => setView(livro ? { kind: 'find-book' } : { kind: 'tab', tab: 'inicio' })} />{aviso && <p className="toast" role="alert">{aviso}</p>}</>;

  const tab: Tab = view.kind === 'tab' ? view.tab : ['book', 'find-book', 'add-book', 'edit-book', 'sessions'].includes(view.kind) ? 'biblioteca' : view.kind === 'club' ? 'clube' : view.kind === 'course' ? 'eventos' : 'inicio';
  const go = (t: Tab) => { setView({ kind: 'tab', tab: t }); window.scrollTo(0, 0); };

  const ler = (destino: Destino) => { setView({ kind: 'tab', tab: 'biblia', destino }); window.scrollTo(0, 0); };

  const missoes = () => { setView({ kind: 'missoes' }); window.scrollTo(0, 0); };
  const abrirItem: Abrir = (tipo, id) => { setView(tipo === 'curso' ? { kind: 'course', id } : { kind: 'tab', tab: 'eventos', evento: id }); window.scrollTo(0, 0); };


  return (
    <div className={`app-wrap${['find-book', 'add-book', 'edit-book', 'messages'].includes(view.kind) ? '' : ' amplo'}`}>
      {demo && <p className="demo-tag">Demonstração: os dados ficam só neste aparelho.</p>}
      {view.kind === 'tab' && view.tab === 'inicio' && (
        <Home
          state={state}
          agir={agir}
          onProfile={() => setView({ kind: 'profile' })}
          onMessages={() => setView({ kind: 'messages' })}
          onBook={(id) => setView({ kind: 'book', id })}
          onAdd={() => setView({ kind: 'find-book' })}
          onClub={(id) => { setView({ kind: 'club', id }); window.scrollTo(0, 0); }}
          onAbrir={abrirItem}
          onMissoes={missoes}
          onLer={ler}
          onPlano={() => { setView({ kind: 'plano' }); window.scrollTo(0, 0); }}
          onFolego={() => { setView({ kind: 'folego' }); window.scrollTo(0, 0); }}
          onLibrary={() => go('biblioteca')}
        />
      )}
      {view.kind === 'tab' && view.tab === 'biblia' && <Biblia state={state} agir={agir} destino={view.destino} />}
      {view.kind === 'tab' && view.tab === 'biblioteca' && (
        <Library state={state} agir={agir} onBook={(id) => setView({ kind: 'book', id })} onAdd={() => setView({ kind: 'find-book' })} onScan={() => setView({ kind: 'find-book', camera: true })} onSessions={() => setView({ kind: 'sessions' })} />
      )}
      {view.kind === 'tab' && view.tab === 'clube' && <ClubTab state={state} agir={agir} onClub={(id) => setView({ kind: 'club', id })} />}
      {view.kind === 'tab' && view.tab === 'eventos' && <EventosTab state={state} agir={agir} abrir={view.evento} onCourse={(id) => setView({ kind: 'course', id })} />}
      {view.kind === 'missoes' && <Missions onBack={() => go('inicio')} state={state} agir={agir} />}
      {view.kind === 'plano' && <PlanoAnual state={state} agir={agir} onLer={ler} onBack={() => go('inicio')} />}
      {view.kind === 'folego' && <Folego state={state} agir={agir} onBack={() => go('inicio')} />}
      {view.kind === 'book' && <BookDetail key={view.id} state={state} bookId={view.id} agir={agir} onAgenda={() => { setView({ kind: 'folego' }); window.scrollTo(0, 0); }} onBack={() => go('biblioteca')} onEdit={() => setView({ kind: 'edit-book', id: view.id })} />}
      {view.kind === 'find-book' && <AcharLivro state={state} camera={view.camera} onEscolher={(inicial) => setView({ kind: 'add-book', inicial })} onBook={(id) => setView({ kind: 'book', id })} onBack={() => go('biblioteca')} />}
      {(view.kind === 'add-book' || view.kind === 'edit-book') && (
        <BookForm
          state={state}
          livro={view.kind === 'edit-book' ? state.books.find((b) => b.id === view.id) : undefined}
          inicial={view.kind === 'add-book' ? view.inicial : null}
          agir={agir}
          onDone={(id) => setView({ kind: 'book', id })}
          onBack={() => (view.kind === 'edit-book' ? setView({ kind: 'book', id: view.id }) : setView({ kind: 'find-book' }))}
          onDeleted={() => go('biblioteca')}
        />
      )}
      {view.kind === 'club' && <SalaDoClube key={view.id} id={view.id} state={state} agir={agir} onBack={() => go('clube')} />}
      {view.kind === 'sessions' && <Sessions state={state} onBack={() => go('biblioteca')} />}
      {view.kind === 'course' && <CourseDetail course={state.courses.find((c) => c.id === view.id)} agir={agir} onBack={() => go('eventos')} />}
      {view.kind === 'messages' && <Messages state={state} agir={agir} onBack={() => go('inicio')} />}
      {view.kind === 'profile' && (
        <Profile
          state={state}
          demo={demo}
          agir={agir}
          onBack={() => go('inicio')}
          onFolego={() => { setView({ kind: 'folego' }); window.scrollTo(0, 0); }}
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
        <button className="barra-marca" onClick={() => go('inicio')}><img src="/marca/icone.svg" alt="" width={30} height={30} />Mergulhando</button>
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
        <div className="barra-conta">
          <button className="barra-pontos" onClick={missoes}>{state.points.toLocaleString('pt-BR')} pts</button>
          <button className="barra-perfil" onClick={() => { setView({ kind: 'profile' }); window.scrollTo(0, 0); }} aria-label="Meu perfil"><Helmet {...state.user} size={44} /></button>
        </div>
      </nav>

      {festa && (
        <Celebracao
          aoPartilhar={() => void agir('conquistaCompartilhar')}
          festa={festa}
          nome={state.user.name.split(' ')[0]}
          aoFechar={() => {
            const ids = festa.itens.map((i) => i.id);
            if (ids.length) {
              setState((x) => (x ? { ...x, celebrate: x.celebrate.filter((c) => !ids.includes(c.id)) } : x));
              void agir('celebrado', { ids });
            }
            setFesta(null);
          }}
        />
      )}
    </div>
  );
}

function Home({
  state,
  agir,
  onProfile,
  onMessages,
  onBook,
  onAdd,
  onClub,
  onAbrir,
  onMissoes,
  onLer,
  onPlano,
  onFolego,
  onLibrary,
}: {
  state: AppState;
  agir: Agir;
  onProfile: () => void;
  onMessages: () => void;
  onBook: (id: string) => void;
  onAdd: () => void;
  onClub: (id: string) => void;
  onAbrir: Abrir;
  onMissoes: () => void;
  onLer: (d: Destino) => void;
  onPlano: () => void;
  onFolego: () => void;
  onLibrary: () => void;
}) {
  const [current, ...tambem] = state.books.filter((b) => b.status === 'Em jornada') as [Book | undefined, ...Book[]];
  // Quem tem data para começar vem antes, na ordem do plano.
  const naOrdem = (a: Book, b: Book) => (a.startOn ?? '9').localeCompare(b.startOn ?? '9');
  const naFila = state.books.filter((b) => b.status === 'Na fila').sort(naOrdem);
  const espera = state.books.filter((b) => b.status === 'Na fila' || b.status === 'Pausado').sort(naOrdem).slice(0, 3);
  const seguidos = sequencia(state.missions.map((m) => m.date), hojeIso()).atual;
  // Quem só lê a Bíblia vê o plano no lugar de destaque; quem lê um livro vê os dois.
  const soBiblia = !current && Boolean(state.plan.start);
  const plano = <PlanoNoInicio state={state} agir={agir} onLer={onLer} onPlano={onPlano} principal={soBiblia} />;
  const faltam = current ? current.totalPages - current.currentPage : 0;
  const ritmo = current ? ritmoDe(state, current) : 0;
  const doPrazo = current?.finishBy ? ritmoDoPrazo(current, current.finishBy, hojeIso()) : null;
  const novas = state.messages.filter((m) => !m.read).length;
  return (
    <div className="inicio">
      <header className="home-head">
        <button className="avatar-btn" onClick={onProfile} aria-label="Meu perfil">
          <Helmet {...state.user} size={84} level={nivelDe(state.points).n} />
        </button>
        <div className="who">
          <h1 className="hello">Olá, {state.user.name.split(' ')[0]}</h1>
          <button className="placar" onClick={onMissoes}>{seguidos > 1 ? <span>{seguidos} dias<i> seguidos</i></span> : 'Minhas missões'}{state.points > 0 && <b>{state.points.toLocaleString('pt-BR')} pts</b>}<Icone nome="avanca" tamanho={16} /></button>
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

      <Banners state={state} abrir={onAbrir} />

      {soBiblia && plano}
      <div className="leituras-do-dia">
      {current ? (
        <section className="hero lendo" aria-label="Onde você parou">
          <BookCover {...current} large />
          <div className="hero-texto">
            <h2>{current.title}</h2>
            <p className="author">{current.author}</p>
            <p className="dica-ritmo">{doPrazo?.porDia ? `${paginas(doPrazo.porDia)} por dia até ${diaCurto(current.finishBy!)}` : ritmo > 0 ? `${Math.ceil(faltam / ritmo)} ${Math.ceil(faltam / ritmo) === 1 ? 'dia' : 'dias'} no seu ritmo` : `Faltam ${faltam} páginas`}</p>
          </div>
          <div className="hero-pe">
            <p className="parou"><b>{current.currentPage}</b>/{current.totalPages}{(doPrazo?.porDia || state.goal.kind === 'pages') && <small>{doPrazo?.porDia ? `${Math.min(current.readToday, doPrazo.porDia)}/${doPrazo.porDia}` : tambem.length ? current.readToday : metaDeHoje(state)} páginas hoje</small>}</p>
            <button className="btn" onClick={() => onBook(current.id)}>Continuar</button>
          </div>
          <i className="mare" style={{ width: `${Math.min(100, (current.currentPage / current.totalPages) * 100)}%` }} aria-hidden="true" />
        </section>
      ) : soBiblia ? (
        <button className="outro-livro" onClick={espera.length ? onLibrary : onAdd}><span><strong>{espera.length ? 'Quer ler um livro também?' : 'Lendo algum livro também?'}</strong><small>{espera.length ? `${espera.length} ${espera.length === 1 ? 'livro espera' : 'livros esperam'} na sua Biblioteca` : 'Adicione e acompanhe os dois'}</small></span><Icone nome="avanca" tamanho={20} /></button>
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

      {!soBiblia && plano}
      {current && <AvisoDoFolego state={state} agir={agir} abrir={onFolego} />}
      {tambem.length > 0 && <LendoTambem livros={tambem} onBook={onBook} onLibrary={onLibrary} onFolego={onFolego} />}
      </div>

      <Inspiracao onLer={onLer} />
      <Garrafa state={state} agir={agir} />

      <ClubesNoInicio state={state} agir={agir} onAbrir={onClub} />
      {/* Sem livro em andamento, o destaque lá em cima já mostra até três da fila. */}
      {naFila.length > (current || soBiblia ? 0 : 3) && <NaFila livros={naFila} onBook={onBook} onLibrary={onLibrary} />}
    </div>
  );
}

/** Os outros livros em leitura, logo abaixo do principal, que é o lido por último. */
function LendoTambem({ livros, onBook, onLibrary, onFolego }: { livros: Book[]; onBook: (id: string) => void; onLibrary: () => void; onFolego: () => void }) {
  const trilho = useRef<HTMLUListElement>(null);
  // No celular, muitos ao mesmo tempo empurrariam o plano para longe: o resto abre na Biblioteca. No computador, todos passam no carrossel.
  const noCelular = livros.length > 4 ? 3 : 4;
  return (
    <section className={`tambem${livros.length > 1 ? ' varios' : ''}${livros.length > 2 ? ' quadro' : ''}`} aria-label="Lendo também">
      {livros.length > 2 && <div className="linha cabeca"><h2>Lendo também</h2><button type="button" className="btn-subtle" onClick={onFolego}>Agenda de leitura</button><Setas trilho={trilho} itens={livros.length} /></div>}
      <ul ref={trilho} style={{ '--n': Math.min(4, livros.length) } as React.CSSProperties}>
        {livros.map((b, i) => {
          const porDia = b.finishBy ? ritmoDoPrazo(b, b.finishBy, hojeIso()).porDia : 0;
          return (
            <li key={b.id} className={i >= noCelular ? 'so-largo' : undefined}>
              <button type="button" onClick={() => onBook(b.id)} aria-label={`Continuar ${b.title}, página ${b.currentPage} de ${b.totalPages}`}>
                <BookCover {...b} />
                {livros.length > 2 && <span className="hoje-no-livro" aria-hidden="true">{porDia > 0 ? <><b>{Math.min(b.readToday, porDia)}<i>/{porDia}</i></b>páginas hoje</> : <><b>{b.readToday}</b>{b.readToday === 1 ? 'página hoje' : 'páginas hoje'}</>}</span>}
                <span className="tambem-texto">
                  <strong>{b.title}</strong>
                  <small>{b.currentPage}/{b.totalPages} páginas{porDia > 0 && <span className="hoje"> · hoje {Math.min(b.readToday, porDia)}/{porDia}</span>}</small>
                  <i className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (b.currentPage / b.totalPages) * 100)}%` }} /></i>
                </span>
                <b className="continuar">Continuar</b>
              </button>
            </li>
          );
        })}
        {livros.length > noCelular && <li className="so-estreito"><button type="button" className="mais-livros" onClick={onLibrary}>Mais {livros.length - noCelular} em leitura</button></li>}
      </ul>
    </section>
  );
}
function NaFila({ livros, onBook, onLibrary }: { livros: Book[]; onBook: (id: string) => void; onLibrary: () => void }) {
  return (
    <section className="turmas na-fila">
      <div className="linha"><h2>Na fila</h2><button type="button" className="btn-subtle" onClick={onLibrary}>Ver a Biblioteca</button></div>
      <ul>
        {livros.slice(0, 12).map((b) => <li key={b.id}><button type="button" onClick={() => onBook(b.id)}><BookCover {...b} large /><strong>{b.title}</strong><small>{!b.startOn ? b.author : b.startOn > hojeIso() ? `Em ${diaCurto(b.startOn)}` : 'Vem a seguir'}</small></button></li>)}
      </ul>
    </section>
  );
}

function CourseDetail({ course, agir, onBack }: { course?: Course; agir: Agir; onBack: () => void }) {
  if (!course) return <><button className="btn-subtle" onClick={onBack}><Icone nome="volta" tamanho={18} /> Eventos</button><p className="muted">Este curso não está mais disponível.</p></>;
  return (
    <>
      <button className="btn-subtle" onClick={onBack}><Icone nome="volta" tamanho={18} /> Eventos</button>
      <div className="duas">
        <div>
      {course.cover && <img className="evento-capa" src={course.cover} alt="" />}
      <h1 className="screen" style={{ margin: '8px 0 6px' }}>{course.title}</h1>
      <p className="muted" style={{ margin: '0 0 14px' }}>{course.detail} <span className="mark">{vagas(course)}</span></p>
      {course.description && <p className="texto">{course.description}</p>}
      {!course.enrolled && <button className="btn" style={{ width: '100%' }} onClick={() => agir('cursoInscrever', { curso: course.id })}>Quero participar</button>}
        </div>
        <div>
      {course.enrolled ? <h2 className="block">Aulas</h2> : course.lessons.length === 0 && <p className="muted so-pc">As aulas aparecem aqui depois da inscrição.</p>}
      {course.enrolled && course.lessons.length === 0 && <section className="card empty"><p style={{ margin: 0 }}>As aulas chegam em breve.</p></section>}
      {course.lessons.map((l) => (
        <details className="card aula" key={l.id}>
          <summary><span>{l.title}</span>{l.done && <span className="done-tag">Feita</span>}</summary>
          {l.body && <p className="texto">{l.body}</p>}
          {l.video && <p><a href={l.video} target="_blank" rel="noopener noreferrer">Assistir ao vídeo</a></p>}
          <button className="btn-ghost" onClick={() => agir('aulaConcluir', { aula: l.id, feita: !l.done })}>{l.done ? 'Marcar como não feita' : 'Concluir aula'}</button>
        </details>
      ))}
        </div>
      </div>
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
