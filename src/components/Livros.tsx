import { useEffect, useRef, useState } from 'react';
import type { AppState, Book, BookStatus } from '../lib/tipos';
import { formatarDia, hojeIso } from '../lib/datas';
import type { Escolhido } from './AcharLivro';
import { reduzirImagem } from '../lib/imagem';
import { BookCover, Icone } from './brand';
import { ritmoDoPrazo } from '../lib/ritmo';
import { diaCurto, EscolherPrazo, paginas } from './Prazo';
import { folegoDe, pedemHoje } from '../lib/folego';
import { Gaveta } from './Gaveta';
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

const curta = (d: string) => formatarDia(d.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' });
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

export function BookDetail({ state, bookId, agir, onBack, onEdit }: { state: AppState; bookId: string; agir: Agir; onBack: () => void; onEdit: () => void }) {
  const livro = state.books.find((b) => b.id === bookId);
  const [pagina, setPagina] = useState(livro?.currentPage ?? 0);
  const [minutos, setMinutos] = useState('');
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [perguntando, setPerguntando] = useState(false);
  const [prazo, setPrazo] = useState(livro?.finishBy ?? null);
  if (!livro) return <><button className="btn-subtle" onClick={onBack}>← Biblioteca</button><p className="muted">Livro não encontrado.</p></>;

  const mudar = (n: number) => setPagina(Math.max(0, Math.min(livro.totalPages, Math.round(n) || 0)));
  const lidas = pagina - livro.currentPage;
  const faltam = livro.totalPages - livro.currentPage;
  const ritmo = ritmoDe(state, livro);
  const mudou = lidas !== 0 || Number(minutos) > 0;
  const doPrazo = livro.status === 'Em jornada' && livro.finishBy ? ritmoDoPrazo(livro, livro.finishBy, hojeIso()) : null;
  const perguntar = () => { setPrazo(doPrazo && !doPrazo.vencido ? livro.finishBy : null); setPerguntando(true); };
  const registrar = async () => {
    setSalvando(true);
    if (await agir('leituraRegistrar', { livro: livro.id, pagina, minutos: Number(minutos) || 0 })) setMinutos('');
    setSalvando(false);
  };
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
            <select value={livro.status} onChange={async (e) => { const status = e.target.value; if ((await agir('livroStatus', { livro: livro.id, status })) && status === 'Em jornada' && !livro.finishBy) perguntar(); }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        </div>
        {livro.status === 'Concluído' && (
          <div className="avaliar" role="group" aria-label="Sua nota">
            {NOTAS.map((n) => <button key={n} type="button" className={n <= (livro.rating ?? 0) ? 'cheia' : ''} aria-label={`${n} de 5`} aria-pressed={livro.rating === n} onClick={() => agir('livroAvaliar', { livro: livro.id, nota: livro.rating === n ? null : n })}><Icone nome="estrela" tamanho={30} /></button>)}
          </div>
        )}
        {livro.startedAt && <p className="datas">{livro.finishedAt ? `${curta(livro.startedAt)} a ${curta(livro.finishedAt)}` : `Desde ${curta(livro.startedAt)}`}</p>}
        {livro.currentPage > 0 && faltam > 0 && (
          <dl className="trio">
            <div><dt>Lido</dt><dd>{porcento(livro)}%</dd></div>
            <div><dt>Faltam</dt><dd>{faltam} p.</dd></div>
            {ritmo > 0 && <div><dt>No seu ritmo</dt><dd>{Math.ceil(faltam / ritmo)} {Math.ceil(faltam / ritmo) === 1 ? 'dia' : 'dias'}</dd></div>}
          </dl>
        )}
      </div>

      <section className="card pagina" aria-label="Atualizar leitura">
        <div className="linha"><h2>Página onde parou</h2><span className="mark" aria-label="Meta de hoje">{doPrazo?.porDia ? `${Math.min(livro.readToday, doPrazo.porDia)}/${doPrazo.porDia}` : metaDeHoje(state)}</span></div>
        <div className="passo">
          <button onClick={() => mudar(pagina - 1)} disabled={pagina <= 0} aria-label="Uma página a menos"><Icone nome="menos" /></button>
          <span><input inputMode="numeric" aria-label="Página" value={pagina} onChange={(e) => mudar(Number(e.target.value.replace(/\D/g, '')))} onFocus={(e) => e.target.select()} /><small>de {livro.totalPages}</small></span>
          <button onClick={() => mudar(pagina + 1)} disabled={pagina >= livro.totalPages} aria-label="Uma página a mais"><Icone nome="mais" /></button>
        </div>
        <input className="trilho" type="range" min={0} max={livro.totalPages} value={pagina} onChange={(e) => mudar(Number(e.target.value))} aria-label="Página no livro" style={{ '--p': `${(pagina / livro.totalPages) * 100}%` } as React.CSSProperties} />
        <div className="atalhos">{[5, 10, 15, 20].map((n) => <button key={n} className="chip" onClick={() => mudar(pagina + n)} disabled={pagina >= livro.totalPages}>+{n}</button>)}</div>
        {mudou && (
          <div className="registrar">
            <label><span>Minutos</span><input type="number" min={0} max={1440} inputMode="numeric" placeholder="opcional" value={minutos} onChange={(e) => setMinutos(e.target.value)} /></label>
            <button className="btn" onClick={registrar} disabled={salvando}>{lidas > 0 ? `Registrar ${lidas} ${lidas === 1 ? 'página' : 'páginas'}` : lidas < 0 ? 'Corrigir página' : 'Registrar tempo'}</button>
          </div>
        )}
        {!mudou && livro.status === 'Em jornada' && (
          <p className="prazo-linha">
            {doPrazo ? <span>{doPrazo.vencido ? `O prazo era ${diaCurto(livro.finishBy!)}` : <><b>{paginas(doPrazo.porDia)}</b> por dia até {diaCurto(livro.finishBy!)}</>}</span> : <span className="muted">Com prazo, ele conta nos livros lidos do ano.</span>}
            <button type="button" className="btn-subtle" onClick={perguntar}>{!doPrazo ? 'Em quanto tempo você quer ler?' : doPrazo.vencido ? 'Novo prazo' : 'Mudar'}</button>
          </p>
        )}
        {!mudou && state.goal.kind === 'minutes' && <button className="btn-subtle" onClick={() => setMinutos('10')}>Registrar só o tempo</button>}
      </section>

      {perguntando && (
        <Gaveta titulo="Em quanto tempo você quer ler?" aoFechar={() => setPerguntando(false)}>
          <p className="texto">Faltam {paginas(faltam)}.</p>
          <EscolherPrazo livro={livro} valor={prazo} mudar={setPrazo} outros={pedemHoje(state.books, hojeIso(), livro.id)} folego={folegoDe(state.goal)} />
          <button className="btn largo" disabled={prazo === livro.finishBy} onClick={async () => { if (await agir('livroPrazo', { livro: livro.id, prazo })) setPerguntando(false); }}>{prazo || !livro.finishBy ? 'Salvar prazo' : 'Ler sem prazo'}</button>
        </Gaveta>
      )}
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
  const [status, setStatus] = useState<BookStatus>(livro?.status ?? 'Em jornada');
  const [aviso, setAviso] = useState('');
  const [prazo, setPrazo] = useState<string | null>(null);
  const [tamanho, setTamanho] = useState({ total: inicial?.pages ?? 0, atual: 0 });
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
      <form onChange={(e) => { const f = new FormData(e.currentTarget); setDados({ titulo: String(f.get('titulo') ?? ''), autor: String(f.get('autor') ?? ''), isbn: String(f.get('isbn') ?? '') }); setTamanho({ total: Number(f.get('paginas')) || 0, atual: Number(f.get('pagina')) || 0 }); }} onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const dados = { titulo: f.titulo.trim(), autor: f.autor.trim(), isbn: f.isbn.trim(), paginas: Number(f.paginas) };
        setEnviando(true);
        const ok = livro ? await agir('livroEditar', { ...dados, livro: livro.id }) : await agir('livroAdicionar', { ...dados, status, pagina: Number(f.pagina || 0), prazo: status === 'Em jornada' ? prazo : null });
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
          <section className="grupo campos">
            <label><span>Status</span><select value={status} onChange={(e) => setStatus(e.target.value as BookStatus)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
            {(status === 'Em jornada' || status === 'Pausado' || status === 'Abandonado') && <label><span>Página onde está</span><input name="pagina" type="number" inputMode="numeric" min={0} placeholder="0" /></label>}
          </section>
        )}
        {!livro && status === 'Em jornada' && tamanho.total > tamanho.atual && (
          <section className="pergunta-prazo">
            <h2>Em quanto tempo você quer ler?</h2>
            <EscolherPrazo livro={{ totalPages: tamanho.total, currentPage: tamanho.atual, readToday: 0 }} valor={prazo} mudar={setPrazo} outros={pedemHoje(state.books, hojeIso())} folego={folegoDe(state.goal)} fila={tamanho.atual ? undefined : () => { setPrazo(null); setStatus('Na fila'); }} />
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
