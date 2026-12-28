import { useEffect, useRef, useState } from 'react';
import type { AppState, Book, BookStatus } from '../lib/tipos';
import { formatarDia, hojeIso, somarDias } from '../lib/datas';
import type { Escolhido } from './AcharLivro';
import { reduzirImagem } from '../lib/imagem';
import { BookCover, Icone } from './brand';

export type Agir = (acao: string, dados?: Record<string, unknown>) => Promise<any>;

export const STATUSES: BookStatus[] = ['Na fila', 'Em jornada', 'Concluído', 'Pausado'];
const parte = (b: Book) => `${Math.min(100, (b.currentPage / b.totalPages) * 100)}%`;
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

export function Library({ state, onBook, onAdd, onScan, onSessions }: { state: AppState; onBook: (id: string) => void; onAdd: () => void; onScan: () => void; onSessions: () => void }) {
  const [filtro, setFiltro] = useState<BookStatus | 'Todos'>('Todos');
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<keyof typeof ORDENS>('recentes');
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
          <label className="busca"><Icone nome="busca" tamanho={18} /><input type="search" aria-label="Buscar livro ou autor" placeholder="Livro ou autor" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
          <div className="seg rolavel" role="group" aria-label="Status">
            {(['Todos', ...STATUSES] as const).map((s) => <button key={s} aria-pressed={filtro === s} onClick={() => setFiltro(s)}>{s}</button>)}
          </div>
          {livros.length === 0 ? (
            <section className="card empty">
              <h2>{termo ? `Nada com “${busca.trim()}”` : 'Nenhum livro aqui'}</h2>
              <p>{termo ? 'Confira a escrita ou busque pelo autor.' : `Você não tem livros com o status ${filtro}.`}</p>
              <button className="btn-ghost" onClick={() => { setBusca(''); setFiltro('Todos'); }}>Ver todos</button>
            </section>
          ) : (
            <ul className="grupo">
              {livros.map((b) => (
                <li key={b.id}>
                  <button className="livro" onClick={() => onBook(b.id)}>
                    <BookCover {...b} />
                    <span className="grow">
                      <strong>{b.title}</strong>
                      <small>{b.author}</small>
                      <span className="linha"><span>{b.status}</span><span className="num">{b.currentPage}/{b.totalPages}</span></span>
                      <span className="bar" aria-hidden="true"><i style={{ width: parte(b) }} /></span>
                    </span>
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

// ---- Detalhe ----

export function BookDetail({ state, bookId, agir, onBack, onEdit }: { state: AppState; bookId: string; agir: Agir; onBack: () => void; onEdit: () => void }) {
  const livro = state.books.find((b) => b.id === bookId);
  const [pagina, setPagina] = useState(livro?.currentPage ?? 0);
  const [minutos, setMinutos] = useState('');
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  if (!livro) return <><button className="btn-subtle" onClick={onBack}>← Biblioteca</button><p className="muted">Livro não encontrado.</p></>;

  const mudar = (n: number) => setPagina(Math.max(0, Math.min(livro.totalPages, Math.round(n) || 0)));
  const lidas = pagina - livro.currentPage;
  const mudou = lidas !== 0 || Number(minutos) > 0;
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
      <div className={`palco${livro.cover ? ' com-capa' : ''}`}><BookCover {...livro} large /></div>
      <div className="ficha">
        <h1>{livro.title}</h1>
        <p>{livro.author}</p>
        <label className="pilula">
          <span className="sr">Status</span>
          <select value={livro.status} onChange={(e) => agir('livroStatus', { livro: livro.id, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
      </div>

      <section className="card pagina" aria-label="Atualizar leitura">
        <div className="linha"><h2>Página onde parou</h2><span className="mark" aria-label="Meta de hoje">{metaDeHoje(state)}</span></div>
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
        {!mudou && state.goal.kind === 'minutes' && <button className="btn-subtle" onClick={() => setMinutos('10')}>Registrar só o tempo</button>}
      </section>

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
    </>
  );
}

// ---- Adicionar e editar ----

export function BookForm({ livro, inicial, agir, onDone, onBack, onDeleted }: { livro?: Book; inicial?: Escolhido | null; agir: Agir; onDone: (id: string) => void; onBack: () => void; onDeleted: () => void }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [capa, setCapa] = useState<string | null>(livro?.cover ?? inicial?.cover ?? null);
  const [status, setStatus] = useState<BookStatus>(livro?.status ?? 'Em jornada');
  const [aviso, setAviso] = useState('');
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
      <form onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const dados = { titulo: f.titulo.trim(), autor: f.autor.trim(), isbn: f.isbn.trim(), paginas: Number(f.paginas) };
        setEnviando(true);
        const ok = livro ? await agir('livroEditar', { ...dados, livro: livro.id }) : await agir('livroAdicionar', { ...dados, status, pagina: Number(f.pagina || 0) });
        const id = livro?.id ?? ok?.novo;
        if (ok && capa !== (livro?.cover ?? null)) await agir('capaSalvar', { livro: id, capa });
        setEnviando(false);
        if (ok) onDone(id);
      }}>
        <section className="card capa-form">
          <BookCover title={livro?.title ?? (inicial?.title || 'Sua capa')} author={livro?.author ?? inicial?.author ?? ''} cover={capa} />
          <div>
            <button type="button" className="btn-ghost" onClick={() => arquivo.current?.click()}><Icone nome="camera" tamanho={18} /> {capa ? 'Trocar capa' : 'Foto da capa'}</button>
            {capa && <button type="button" className="btn-subtle" onClick={() => setCapa(null)}>Remover</button>}
            {aviso && <p className="error" role="alert">{aviso}</p>}
          </div>
          <input ref={arquivo} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const r = await reduzirImagem(f, 1000);
            setAviso(r ? '' : 'Não deu certo abrir esta imagem. Tente outra.');
            if (r) setCapa(r.dados);
          }} />
        </section>
        <section className="grupo campos">
          <label><span>Título</span><input name="titulo" defaultValue={livro?.title ?? inicial?.title} required maxLength={255} /></label>
          <label><span>Autor</span><input name="autor" defaultValue={livro?.author ?? inicial?.author} maxLength={180} /></label>
          <label><span>Páginas</span><input name="paginas" type="number" inputMode="numeric" min={Math.max(1, livro?.currentPage ?? 1)} max={20000} defaultValue={livro?.totalPages ?? inicial?.pages ?? undefined} placeholder="total do livro" autoFocus={Boolean(inicial?.title && !inicial.pages)} required /></label>
          <label><span>ISBN</span><input name="isbn" inputMode="numeric" placeholder="opcional" defaultValue={livro?.isbn ?? inicial?.isbn} /></label>
        </section>
        {!livro && (
          <section className="grupo campos">
            <label><span>Status</span><select value={status} onChange={(e) => setStatus(e.target.value as BookStatus)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
            {(status === 'Em jornada' || status === 'Pausado') && <label><span>Página onde está</span><input name="pagina" type="number" inputMode="numeric" min={0} placeholder="0" /></label>}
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
  const primeiro = `${mes}-01`;
  const vizinho = (n: number) => { const d = new Date(`${primeiro}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const recuo = new Date(`${primeiro}T12:00:00Z`).getUTCDay();
  const total = Number(somarDias(`${vizinho(1)}-01`, -1).slice(8));
  const lista = state.sessions.filter((s) => (dia ? s.date === dia : s.date.startsWith(mes)));
  const doMes = state.sessions.filter((s) => s.date.startsWith(mes));
  const nomeDoMes = formatarDia(primeiro, { month: 'long', year: 'numeric' });
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar para a Biblioteca"><Icone nome="volta" /></button><h1>Dias de leitura</h1><span className="icone" /></header>
      <section className="card calendario" aria-label={nomeDoMes}>
        <div className="linha">
          <button className="icone" onClick={() => setMes(vizinho(-1))} aria-label="Mês anterior"><Icone nome="volta" /></button>
          <h2 className="capitular">{nomeDoMes}</h2>
          <button className="icone" onClick={() => setMes(vizinho(1))} disabled={mes >= hoje.slice(0, 7)} aria-label="Próximo mês"><Icone nome="avanca" /></button>
        </div>
        <div className="mes">
          {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d) => <small key={d}>{d}</small>)}
          {Array.from({ length: total }, (_, i) => {
            const data = `${mes}-${String(i + 1).padStart(2, '0')}`;
            const leu = dias.has(data);
            return <button key={data} className={leu ? 'leu' : ''} style={i === 0 ? { gridColumnStart: recuo + 1 } : undefined} disabled={!leu} aria-pressed={leu ? dia === data : undefined} aria-current={data === hoje ? 'date' : undefined} aria-label={`${i + 1}${leu ? `, ${dias.get(data)} páginas` : ''}`} onClick={() => setDia(dia === data ? null : data)}>{i + 1}</button>;
          })}
        </div>
        <dl className="trio">
          <div><dt>Dias</dt><dd>{new Set(doMes.map((s) => s.date)).size}</dd></div>
          <div><dt>Páginas</dt><dd>{doMes.reduce((n, s) => n + s.pages, 0)}</dd></div>
          <div><dt>Minutos</dt><dd>{doMes.reduce((n, s) => n + s.minutes, 0)}</dd></div>
        </dl>
      </section>
      {lista.length === 0 ? <p className="muted centro">Nenhuma leitura registrada neste mês.</p> : (
        <ul className="grupo sessoes">{lista.map((s, i) => (
          <li key={i}><span><strong>{s.book}</strong><small className="capitular">{formatarDia(s.date, { weekday: 'short', day: 'numeric', month: 'long' })}</small></span><span className="num">{[s.pages ? `${s.pages} p.` : '', s.minutes ? `${s.minutes} min` : ''].filter(Boolean).join(' · ') || 'ajuste'}</span></li>
        ))}</ul>
      )}
    </>
  );
}
