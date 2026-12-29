import { useEffect, useRef, useState } from 'react';
import type { AppState, Book, BookStatus } from '../lib/tipos';
import { formatarDia, hojeIso } from '../lib/datas';
import type { Escolhido } from './AcharLivro';
import { reduzirImagem } from '../lib/imagem';
import { BookCover, Icone } from './brand';
import { primeiraVaga, sugerir, type Datas } from '../lib/jornada';
import { Data, HojeNoLivro, JornadaDoLivro, Planejar } from './Jornada';
import { CapasAchadas, capaParaDepois, naoProcurarCapa, useCapasQueFaltam } from './CapaDoLivro';
import { Calendario } from './Calendario';
import { TrocarVista, useVista } from './Vista';

export type Agir = (acao: string, dados?: Record<string, unknown>) => Promise<any>;

export const STATUSES: BookStatus[] = ['Na fila', 'Em jornada', 'Concluído', 'Pausado', 'Abandonado'];
const parte = (b: Book) => `${Math.min(100, (b.currentPage / b.totalPages) * 100)}%`;
/** Páginas por dia de leitura neste livro, nos últimos 30 dias em que leu. */
export const ritmoDe = (state: AppState, livro: Book) => {
  const dias = new Map<string, number>();
  for (const s of state.sessions) if (s.book === livro.title && s.pages > 0) dias.set(s.date, (dias.get(s.date) ?? 0) + s.pages);
  const ultimos = [...dias].sort(([a], [b]) => b.localeCompare(a)).slice(0, 30);
  return ultimos.length ? ultimos.reduce((n, [, p]) => n + p, 0) / ultimos.length : 0;
};
const porcento = (b: Book) => Math.min(100, Math.floor((b.currentPage / b.totalPages) * 100));

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const metaDeHoje = ({ goal }: AppState) =>
  goal.kind === 'pages' ? `${Math.min(goal.todayPages, goal.value)}/${goal.value}` : `${goal.value} min`;

const ORDENS = {
  recentes: { nome: 'Mexidos por último', fn: () => 0 },
  titulo: { nome: 'Título, de A a Z', fn: (a: Book, b: Book) => a.title.localeCompare(b.title, 'pt-BR') },
  autor: { nome: 'Autor, de A a Z', fn: (a: Book, b: Book) => a.author.localeCompare(b.author, 'pt-BR') },
  perto: { nome: 'Mais perto do fim', fn: (a: Book, b: Book) => b.currentPage / b.totalPages - a.currentPage / a.totalPages },
};

// ---- Biblioteca ----

export function Library({ state, agir, onBook, onAdd, onScan, onSessions }: { state: AppState; agir: Agir; onBook: (id: string) => void; onAdd: () => void; onScan: () => void; onSessions: () => void }) {
  useCapasQueFaltam(state, agir);
  const [filtro, setFiltro] = useState<BookStatus | 'Todos'>('Todos');
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<keyof typeof ORDENS>('recentes');
  const [vista, setVista] = useVista('biblioteca');
  const termo = semAcento(busca.trim());
  const livros = state.books
    .filter((b) => (filtro === 'Todos' || b.status === filtro) && (!termo || semAcento(`${b.title} ${b.author}`).includes(termo)))
    .sort(ORDENS[ordem].fn);
  const vazia = state.books.length === 0;
  return (
    <>
      <header className="topo">
        <h1 className="screen">Biblioteca</h1>
        <button className="icone" onClick={onSessions} aria-label="Dias de leitura"><Icone nome="calendario" /></button>
        {state.books.length > 1 && (
          <label className="icone">
            <Icone nome="ordem" />
            <select aria-label="Ordenar" value={ordem} onChange={(e) => setOrdem(e.target.value as 'recentes')}>
              {Object.entries(ORDENS).map(([id, o]) => <option key={id} value={id}>{o.nome}</option>)}
            </select>
          </label>
        )}
        <button className="icone" onClick={onScan} aria-label="Ler código de barras"><Icone nome="codigo" /></button>
        <button className="icone cheio" onClick={onAdd} aria-label="Adicionar livro"><Icone nome="mais" /></button>
      </header>
      {vazia ? (
        <section className="estreia">
          <h2>Que livro está com você agora?</h2>
          <button className="escanear" onClick={onScan}><span className="barras" aria-hidden="true" /><strong>Ler o código de barras</strong><small>Fica na contracapa do livro</small></button>
          <button className="btn-subtle a-mao" onClick={onAdd}>Procurar por título ou autor</button>
        </section>
      ) : (
        <>
          <div className="controles">
          <label className="busca"><Icone nome="busca" tamanho={18} /><input type="search" aria-label="Buscar livro ou autor" placeholder="Livro ou autor" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
          <div className="filtro-vista">
            <div className="seg rolavel" role="group" aria-label="Status">
              {(['Todos', ...STATUSES] as const).map((s) => <button key={s} aria-pressed={filtro === s} onClick={() => setFiltro(s)}>{s}</button>)}
            </div>
            <TrocarVista vista={vista} mudar={setVista} />
          </div>
          </div>
          {livros.length === 0 ? (
            <section className="card empty">
              <h2>{termo ? `Nada com “${busca.trim()}”` : 'Nenhum livro aqui'}</h2>
              <p>{termo ? 'Confira a escrita ou busque pelo autor.' : `Você não tem livros com o status ${filtro}.`}</p>
              <button className="btn-ghost" onClick={() => { setBusca(''); setFiltro('Todos'); }}>Ver todos</button>
            </section>
          ) : vista === 'grade' ? (
            <ul className="estantes">
              {livros.map((b) => (
                <li key={b.id}>
                  <button onClick={() => onBook(b.id)}>
                    <BookCover {...b} large />
                    <strong>{b.title.split(':')[0]}</strong>
                    {b.status === 'Em jornada' ? (
                      <><small className="num">{b.currentPage}/{b.totalPages}</small><span className="bar" aria-hidden="true"><i style={{ width: parte(b) }} /></span></>
                    ) : b.status === 'Concluído' && b.rating ? <Estrelas nota={b.rating} /> : <small>{b.status}</small>}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grupo">
              {livros.map((b) => (
                <li key={b.id}>
                  <button className="livro" onClick={() => onBook(b.id)}>
                    <BookCover {...b} />
                    <span className="grow">
                      <strong>{b.title}</strong>
                      <small>{b.author}</small>
                      <span className="linha"><span>{b.status === 'Em jornada' || b.status === 'Pausado' ? `${b.status === 'Pausado' ? 'Pausado, faltam' : 'Faltam'} ${b.totalPages - b.currentPage} páginas` : b.status === 'Na fila' ? `Na fila, ${b.totalPages} páginas` : b.status === 'Abandonado' ? `Abandonado na página ${b.currentPage}` : b.rating ? <Estrelas nota={b.rating} /> : 'Concluído'}</span><span className="num">{porcento(b)}%</span></span>
                      <span className="bar" aria-hidden="true"><i style={{ width: parte(b) }} /></span>
                    </span>
                    <Icone nome="avanca" tamanho={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

const NOTAS = [1, 2, 3, 4, 5];
const Estrelas = ({ nota }: { nota: number }) => <span className="estrelas" role="img" aria-label={`Nota ${nota} de 5`}>{NOTAS.map((n) => <span key={n} className={n <= nota ? 'cheia' : ''}><Icone nome="estrela" tamanho={14} /></span>)}</span>;

// ---- Detalhe ----

export function BookDetail({ state, bookId, agir, onBack, onEdit, onAgenda }: { onAgenda: () => void; state: AppState; bookId: string; agir: Agir; onBack: () => void; onEdit: () => void }) {
  const livro = state.books.find((b) => b.id === bookId);
  const [nota, setNota] = useState('');
  const [copiado, setCopiado] = useState(false);
  if (!livro) return <><button className="btn-subtle" onClick={onBack}>← Biblioteca</button><p className="muted">Livro não encontrado.</p></>;

  const compilado = () => [livro.title, livro.author, '', ...livro.notes.map((n) => `${n.page != null ? `p. ${n.page}: ` : ''}${n.text}`)].join('\n');

  return (
    <>
      <header className="topo barra">
        <button className="icone" onClick={onBack} aria-label="Voltar para a Biblioteca"><Icone nome="volta" /></button>
        <button className="btn-subtle" onClick={onEdit}>Editar</button>
      </header>
      <div className="duas livro-aberto">
        <div>
      <div className={`palco${livro.cover ? ' com-capa' : ''}`} style={livro.cover ? ({ '--capa': `url("${livro.cover}")` } as React.CSSProperties) : undefined}><BookCover {...livro} large />{!livro.cover && <button className="por-capa" aria-label="Pôr capa" onClick={onEdit}><Icone nome="camera" tamanho={20} /><span>Pôr capa</span></button>}</div>
        </div>
        <div>
      <div className="ficha">
        <h1>{livro.title}</h1>
        <p>{livro.author}</p>
        <div className="ficha-acoes">
          <label className="pilula">
            <span className="sr">Status</span>
            <select value={livro.status} onChange={(e) => agir('livroStatus', { livro: livro.id, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        </div>
        {livro.status === 'Concluído' && (
          <div className="avaliar" role="group" aria-label="Sua nota">
            {NOTAS.map((n) => <button key={n} type="button" className={n <= (livro.rating ?? 0) ? 'cheia' : ''} aria-label={`${n} de 5`} aria-pressed={livro.rating === n} onClick={() => agir('livroAvaliar', { livro: livro.id, nota: livro.rating === n ? null : n })}><Icone nome="estrela" tamanho={30} /></button>)}
          </div>
        )}
      </div>
      {livro.status === 'Em jornada' && livro.finishBy && <HojeNoLivro key={`${livro.id}-${livro.currentPage}`} state={state} livro={livro} agir={agir} />}
      <JornadaDoLivro state={state} livro={livro} agir={agir} onAgenda={onAgenda} />
      {livro.status === 'Em jornada' && !livro.finishBy && <HojeNoLivro key={`${livro.id}-${livro.currentPage}`} state={state} livro={livro} agir={agir} />}
      <div className="linha titulo-bloco"><h2 className="block">Anotações</h2>
        {livro.status === 'Concluído' && livro.notes.length > 0 && <button className="btn-subtle" onClick={() => navigator.clipboard.writeText(compilado()).then(() => setCopiado(true), () => {})}>{copiado ? 'Copiado' : 'Copiar compilado'}</button>}
      </div>
      <section className="card">
        {livro.notes.map((n) => (
          <div className="note" key={n.id}>
            <p>{n.text}</p>
            <small>{n.page != null ? `p. ${n.page} · ` : ''}{formatarDia(n.date, { day: 'numeric', month: 'long' })}</small>
          </div>
        ))}
        <form className="nota-form" onSubmit={async (e) => { e.preventDefault(); if (nota.trim() && (await agir('notaAdicionar', { livro: livro.id, texto: nota.trim() }))) setNota(''); }}>
          <textarea rows={nota ? 4 : 2} aria-label="Nova anotação" placeholder="O que ficou desta leitura?" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={5000} />
          {nota.trim() && <button className="btn-ghost" type="submit">Guardar anotação</button>}
        </form>
      </section>
        </div>
      </div>
    </>
  );
}

// ---- Adicionar e editar ----

export function BookForm({ state, livro, inicial, agir, onDone, onBack, onDeleted }: { state: AppState; livro?: Book; inicial?: Escolhido | null; agir: Agir; onDone: (id: string) => void; onBack: () => void; onDeleted: () => void }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [capa, setCapa] = useState<string | null>(livro?.cover ?? inicial?.cover ?? null);
  const hoje = hojeIso();
  const [situacao, setSituacao] = useState<'vou' | 'comecei' | 'li'>('vou');
  // Enquanto a pessoa não mexe, vale a proposta do app; nulo é "só guardar".
  const [datas, setDatas] = useState<Datas | null | undefined>(undefined);
  const [desde, setDesde] = useState(hoje);
  const [ate, setAte] = useState(hoje);
  const [pagina, setPagina] = useState(0);
  const [aviso, setAviso] = useState('');
  const [total, setTotal] = useState(inicial?.pages ?? 0);
  const atual = situacao === 'comecei' ? Math.min(pagina, Math.max(0, total - 1)) : 0;
  const novo = { totalPages: total, currentPage: atual, readToday: 0 };
  const plano = datas === undefined && total > 0 ? sugerir(state, novo, situacao === 'vou' ? primeiraVaga(state, novo, hoje).dia : hoje, hoje) : (datas ?? null);
  const mudarSituacao = (s: typeof situacao) => { setSituacao(s); setDatas(undefined); };
  const [dados, setDados] = useState({ titulo: livro?.title ?? inicial?.title ?? '', autor: livro?.author ?? inicial?.author ?? '', isbn: livro?.isbn ?? inicial?.isbn ?? '' });
  // Só livro novo ganha capa sozinho, e só até a pessoa escolher ou remover uma.
  const [sozinha, setSozinha] = useState(!livro && !inicial?.cover);
  const minha = (nova: string | null) => { setSozinha(false); setCapa(nova); };
  const [enviando, setEnviando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  return (
    <>
      <header className="topo barra">
        <button className="icone" onClick={onBack} aria-label="Voltar"><Icone nome="volta" /></button>
        <h1>{livro ? 'Editar livro' : 'Adicionar livro'}</h1>
        {livro ? <button className="icone perigo" onClick={() => setExcluindo(true)} aria-label="Excluir livro"><Icone nome="lixo" /></button> : <span className="icone" />}
      </header>
      {excluindo && livro && (
        <section className="card confirma" role="alertdialog" aria-label="Excluir livro">
          <p>Excluir <strong>{livro.title}</strong>? As anotações e os dias de leitura dele também serão apagados, sem volta.</p>
          <div><button className="btn-ghost" onClick={() => setExcluindo(false)}>Manter</button><button className="btn vermelho" onClick={async () => { if (await agir('livroExcluir', { livro: livro.id })) onDeleted(); }}>Excluir</button></div>
        </section>
      )}
      <form onChange={(e) => { const f = new FormData(e.currentTarget); setDados({ titulo: String(f.get('titulo') ?? ''), autor: String(f.get('autor') ?? ''), isbn: String(f.get('isbn') ?? '') }); setTotal(Number(f.get('paginas')) || 0); }} onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const dados = { titulo: f.titulo.trim(), autor: f.autor.trim(), isbn: f.isbn.trim(), paginas: Number(f.paginas) };
        setEnviando(true);
        const ok = livro ? await agir('livroEditar', { ...dados, livro: livro.id }) : await agir('livroAdicionar', { ...dados, ...(situacao === 'li' ? { status: 'Concluído', inicio: desde, fim: ate } : situacao === 'comecei' ? { status: 'Em jornada', pagina: atual, inicio: desde, prazo: plano?.prazo ?? null } : plano ? { status: plano.inicio > hoje ? 'Na fila' : 'Em jornada', ...plano } : { status: 'Na fila' }) });
        const id = livro?.id ?? ok?.novo;
        if (ok && capa !== (livro?.cover ?? null)) { await agir('capaSalvar', { livro: id, capa }); if (!capa) naoProcurarCapa(id); }
        setEnviando(false);
        if (ok) onDone(id);
        // Salvou antes de a busca terminar: a capa chega em seguida, sem a pessoa esperar.
        if (ok && !livro && !capa && sozinha) void capaParaDepois(id, dados, agir);
      }}>
        <section className="card capa-form">
          <BookCover title={dados.titulo || 'Sua capa'} author={dados.autor} cover={capa} />
          <div>
            <button type="button" className="btn-ghost" onClick={() => arquivo.current?.click()}><Icone nome="camera" tamanho={18} /> {capa ? 'Trocar capa' : 'Foto da capa'}</button>
            {capa && <button type="button" className="btn-subtle" onClick={() => minha(null)}>Remover</button>}
            {aviso && <p className="error" role="alert">{aviso}</p>}
          </div>
          <input ref={arquivo} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const r = await reduzirImagem(f, 1000);
            setAviso(r ? '' : 'Não deu certo abrir esta imagem. Tente outra.');
            if (r) minha(r.dados);
          }} />
        </section>
        <CapasAchadas dados={dados} sozinha={sozinha} escolher={(nova, porMim) => (porMim ? minha(nova) : setCapa(nova))} />
        <section className="grupo campos">
          <label><span>Título</span><input name="titulo" defaultValue={livro?.title ?? inicial?.title} required maxLength={255} /></label>
          <label><span>Autor</span><input name="autor" defaultValue={livro?.author ?? inicial?.author} maxLength={180} /></label>
          <label><span>Páginas</span><input name="paginas" type="number" inputMode="numeric" min={Math.max(1, livro?.currentPage ?? 1)} max={20000} defaultValue={livro?.totalPages ?? inicial?.pages ?? undefined} placeholder="total do livro" autoFocus={Boolean(inicial?.title && !inicial.pages)} required /></label>
          <label><span>ISBN</span><input name="isbn" inputMode="numeric" placeholder="opcional" defaultValue={livro?.isbn ?? inicial?.isbn} /></label>
        </section>
        {!livro && (
          <section className="card jornada livro-novo" aria-label="Sua leitura">
            <div className="seg" role="group" aria-label="Situação do livro">{([['vou', 'Vou ler'], ['comecei', 'Já comecei'], ['li', 'Já li']] as const).map(([id, nome]) => <button type="button" key={id} aria-pressed={situacao === id} onClick={() => mudarSituacao(id)}>{nome}</button>)}</div>
            {situacao === 'li' ? (
              <div className="jornada-datas"><Data rotulo="Comecei" valor={desde} max={ate} mudar={setDesde} /><i className="cheia" aria-hidden="true" /><Data rotulo="Terminei" valor={ate} min={desde} max={hoje} mudar={setAte} /></div>
            ) : total < 1 ? <p className="muted">Diga quantas páginas o livro tem, e o app propõe um plano.</p> : (
              <>
                {situacao === 'comecei' && (
                  <div className="ja-comecei">
                    <Data rotulo="Comecei" valor={desde} max={hoje} mudar={setDesde} />
                    <label className="ate"><span>Estou na página</span><input inputMode="numeric" value={atual} onChange={(e) => { setPagina(Number(e.target.value.replace(/\D/g, ''))); setDatas(undefined); }} onFocus={(e) => e.target.select()} /></label>
                    <input className="trilho" type="range" min={0} max={Math.max(1, total - 1)} value={atual} aria-label="Página onde estou" onChange={(e) => { setPagina(Number(e.target.value)); setDatas(undefined); }} style={{ '--p': `${(atual / Math.max(1, total - 1)) * 100}%` } as React.CSSProperties} />
                  </div>
                )}
                <Planejar state={state} livro={novo} datas={plano} mudar={setDatas} comecou={situacao === 'comecei'} guardar={situacao === 'vou'} />
              </>
            )}
          </section>
        )}
        <button className="btn largo" type="submit" disabled={enviando}>{livro ? 'Salvar' : 'Adicionar livro'}</button>
      </form>
    </>
  );
}

// ---- Dias de leitura ----

export function Sessions({ state, onBack }: { state: AppState; onBack: () => void }) {
  const hoje = hojeIso();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [dia, setDia] = useState<string | null>(null);
  useEffect(() => setDia(null), [mes]);
  const dias = new Map<string, number>();
  for (const s of state.sessions) dias.set(s.date, (dias.get(s.date) ?? 0) + s.pages);
  const lista = state.sessions.filter((s) => (dia ? s.date === dia : s.date.startsWith(mes)));
  const doMes = state.sessions.filter((s) => s.date.startsWith(mes));
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar para a Biblioteca"><Icone nome="volta" /></button><h1>Dias de leitura</h1><span className="icone" /></header>
      <div className="duas">
        <div>
      <Calendario mes={mes} mudar={setMes} ate={hoje.slice(0, 7)} dia={(data) => (dias.has(data) ? { classe: 'leu', nome: `${dias.get(data)} páginas`, aberto: dia === data, abrir: () => setDia(dia === data ? null : data) } : null)}>
        <dl className="trio">
          <div><dt>Dias</dt><dd>{new Set(doMes.map((s) => s.date)).size}</dd></div>
          <div><dt>Páginas</dt><dd>{doMes.reduce((n, s) => n + s.pages, 0)}</dd></div>
          <div><dt>Minutos</dt><dd>{doMes.reduce((n, s) => n + s.minutes, 0)}</dd></div>
        </dl>
      </Calendario>
        </div>
        <div>
      {lista.length === 0 ? <p className="muted centro">Nenhuma leitura registrada neste mês.</p> : (
        <ul className="grupo sessoes">{lista.map((s, i) => (
          <li key={i}><span><strong>{s.book}</strong><small className="capitular">{formatarDia(s.date, { weekday: 'short', day: 'numeric', month: 'long' })}</small></span><span className="num">{[s.pages ? `${s.pages} p.` : '', s.minutes ? `${s.minutes} min` : ''].filter(Boolean).join(' · ') || 'ajuste'}</span></li>
        ))}</ul>
      )}
        </div>
      </div>
    </>
  );
}
