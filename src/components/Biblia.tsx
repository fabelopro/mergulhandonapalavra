import { useEffect, useRef, useState } from 'react';
import type { AppState, StrongEntry, VerseHit, VerseRef } from '../lib/tipos';
import { BOOKS } from '../lib/bible-books';
import { nomeDoLivro } from '../lib/plano';
import { Gaveta } from './Gaveta';
import { Icone } from './brand';
import type { Agir } from './Livros';
import { Partilhar } from './Partilhar';

const arquivos = new Map<string, Promise<string[][]>>();
const abrirLivro = (id: string) => {
  if (!arquivos.has(id)) {
    const pedido = fetch(`/biblia/${id}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('falhou'))));
    pedido.catch(() => arquivos.delete(id));
    arquivos.set(id, pedido);
  }
  return arquivos.get(id)!;
};

const consultar = async (busca: string) => {
  const r = await fetch(`/api/biblia?${busca}`).catch(() => null);
  const corpo = await r?.json().catch(() => null);
  if (!r?.ok) throw new Error(corpo?.erro ?? 'Não deu certo buscar agora. Confira sua internet.');
  return corpo;
};

export const referencia = (v: VerseRef) => `${nomeDoLivro(v.book)} ${v.chapter}:${v.verse}`;
/** "João 3:16-18" ou "João 3:16,18" para um trecho do mesmo capítulo. */
function referenciaDoTrecho(book: string, chapter: number, versos: number[]) {
  const partes: string[] = [];
  for (let i = 0; i < versos.length; i += 1) {
    const de = versos[i];
    while (versos[i + 1] === versos[i] + 1) i += 1;
    partes.push(de === versos[i] ? `${de}` : `${de}-${versos[i]}`);
  }
  return `${nomeDoLivro(book)} ${chapter}:${partes.join(',')}`;
}
const simples = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '');

/** Entende "João 3:16", "jo 3.16", "1 co 13" e "sl 23". */
export function lerReferencia(q: string): { book: string; chapter: number; verse: number | null } | null {
  const partes = q.trim().match(/^((?:[123]\s*)?\p{L}[\p{L}\s]*?)\s*(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3}))?$/u);
  if (!partes) return null;
  const nome = simples(partes[1]);
  const curtos: Record<string, string> = { sl: 'PSA', jo: 'JHN', pv: 'PRO', ct: 'SNG', jz: 'JDG', mt: 'MAT', mc: 'MRK', lc: 'LUK', at: 'ACT', rm: 'ROM', '1co': '1CO', '2co': '2CO', gl: 'GAL', ef: 'EPH', fp: 'PHP', cl: 'COL', '1ts': '1TH', '2ts': '2TH', '1tm': '1TI', '2tm': '2TI', tt: 'TIT', fm: 'PHM', hb: 'HEB', tg: 'JAS', '1pe': '1PE', '2pe': '2PE', '1jo': '1JN', '2jo': '2JN', '3jo': '3JN', jd: 'JUD', ap: 'REV', gn: 'GEN', ex: 'EXO', lv: 'LEV', nm: 'NUM', dt: 'DEU', js: 'JOS', rt: 'RUT', '1sm': '1SA', '2sm': '2SA', '1rs': '1KI', '2rs': '2KI', '1cr': '1CH', '2cr': '2CH', ed: 'EZR', ne: 'NEH', et: 'EST', is: 'ISA', jr: 'JER', lm: 'LAM', ez: 'EZK', dn: 'DAN', os: 'HOS', jl: 'JOL', am: 'AMO', ob: 'OBA', mq: 'MIC', na: 'NAM', hc: 'HAB', sf: 'ZEP', ag: 'HAG', zc: 'ZEC', ml: 'MAL' };
  const livro = BOOKS.find((b) => simples(b.name) === nome) ?? BOOKS.find((b) => b.id === curtos[nome]) ?? (nome.length > 2 ? BOOKS.find((b) => simples(b.name).startsWith(nome)) : undefined);
  const capitulo = Number(partes[2]);
  if (!livro || capitulo < 1 || capitulo > livro.chapters) return null;
  return { book: livro.id, chapter: capitulo, verse: partes[3] ? Number(partes[3]) : null };
}

export interface Destino { book: string; chapter: number; verse?: number | null }

export function Biblia({ state, agir, destino }: { state: AppState; agir: Agir; destino?: Destino }) {
  const [lugar, setLugar] = useState<Destino>(() => destino ?? (BOOKS.some((b) => b.id === state.bible.book) ? state.bible : { book: 'GEN', chapter: 1 }));
  const [versos, setVersos] = useState<string[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [modo, setModo] = useState<'ler' | 'buscar' | 'marcas'>('ler');
  const [aberto, setAberto] = useState<VerseHit | null>(null);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [partilhando, setPartilhando] = useState(false);
  const idx = BOOKS.findIndex((b) => b.id === lugar.book);
  const livro = BOOKS[idx];

  useEffect(() => {
    let atual = true;
    setVersos(null);
    setMarcados([]);
    setFalhou(false);
    abrirLivro(lugar.book).then((c) => {
      if (!atual) return;
      setVersos(c[lugar.chapter - 1]);
      if (lugar.verse) requestAnimationFrame(() => document.getElementById(`v${lugar.verse}`)?.scrollIntoView({ block: 'center' }));
    }, () => atual && setFalhou(true));
    return () => { atual = false; };
  }, [lugar]);
  useEffect(() => { if (destino) void agir('bibliaPosicao', { livro: destino.book, capitulo: destino.chapter }); }, []);

  const ir = (d: Destino) => {
    setLugar(d);
    setModo('ler');
    window.scrollTo(0, 0);
    void agir('bibliaPosicao', { livro: d.book, capitulo: d.chapter });
  };
  const anterior = lugar.chapter > 1 ? () => ir({ book: livro.id, chapter: lugar.chapter - 1 }) : idx > 0 ? () => ir({ book: BOOKS[idx - 1].id, chapter: BOOKS[idx - 1].chapters }) : null;
  const proximo = lugar.chapter < livro.chapters ? () => ir({ book: livro.id, chapter: lugar.chapter + 1 }) : idx < BOOKS.length - 1 ? () => ir({ book: BOOKS[idx + 1].id, chapter: 1 }) : null;
  const marcaDe = (v: VerseRef) => state.marks.find((m) => m.book === v.book && m.chapter === v.chapter && m.verse === v.verse);

  // No computador, as setas do teclado viram o capítulo.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (modo !== 'ler' || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('input, textarea, select, dialog') || document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowLeft') anterior?.();
      if (e.key === 'ArrowRight') proximo?.();
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  });

  const alternar = (n: number) => setMarcados((x) => (x.includes(n) ? x.filter((i) => i !== n) : [...x, n].sort((a, b) => a - b)));
  // Arrastar o mouse sobre o texto também marca os versículos por onde passou.
  const marcarArrasto = () => {
    const s = getSelection();
    if (!s?.toString().trim() || !versos) return;
    const novos = versos.map((_, i) => i + 1).filter((n) => { const p = document.getElementById(`v${n}`); return p && s.containsNode(p, true); });
    if (!novos.length) return;
    setMarcados((x) => [...new Set([...x, ...novos])].sort((a, b) => a - b));
    setTimeout(() => s.removeAllRanges());
  };
  const trecho = versos ? marcados.map((n) => versos[n - 1]).join(' ') : '';
  const nomeDoTrechoMarcado = marcados.length ? referenciaDoTrecho(livro.id, lugar.chapter, marcados) : '';
  const corComum = marcados.length ? marcaDe({ book: livro.id, chapter: lugar.chapter, verse: marcados[0] })?.color ?? null : null;
  const todosIguais = marcados.every((n) => (marcaDe({ book: livro.id, chapter: lugar.chapter, verse: n })?.color ?? null) === corComum);

  if (modo === 'buscar') return <Busca aoVoltar={() => setModo('ler')} ir={ir} />;
  if (modo === 'marcas') return <Marcas state={state} aoVoltar={() => setModo('ler')} ir={ir} />;
  return (
    <>
      <div className="leitor">
      <Indice atual={lugar} ir={ir} />
      <div className="leitor-texto">
      <header className="topo">
        <h1 className="screen">{livro.name} {lugar.chapter}</h1>
        <button className="icone" onClick={() => setModo('marcas')} aria-label="Minhas marcações"><Icone nome="marcador" /></button>
        <button className="icone" onClick={() => setModo('buscar')} aria-label="Buscar na Bíblia"><Icone nome="busca" /></button>
      </header>
      <div className="bible-tools">
        <select aria-label="Livro" value={livro.id} onChange={(e) => ir({ book: e.target.value, chapter: 1 })}>
          <optgroup label="Antigo Testamento">{BOOKS.slice(0, 39).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>
          <optgroup label="Novo Testamento">{BOOKS.slice(39).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>
        </select>
        <select aria-label="Capítulo" value={lugar.chapter} onChange={(e) => ir({ book: livro.id, chapter: Number(e.target.value) })}>
          {Array.from({ length: livro.chapters }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label="Tradução" defaultValue="blivre">
          <option value="blivre">Bíblia Livre</option>
          {['ARA', 'NVI', 'ARC', 'NAA'].map((t) => <option key={t} disabled>{t} · em licenciamento</option>)}
        </select>
      </div>
      <article className="verses" aria-busy={!versos && !falhou} onMouseUp={marcarArrasto}>
        {falhou && <p className="muted">Não deu certo abrir este capítulo. Confira sua internet.</p>}
        {versos?.map((texto, i) => {
          const v = { book: livro.id, chapter: lugar.chapter, verse: i + 1 };
          const marca = marcaDe(v);
          return (
            <p key={i} id={`v${i + 1}`} role="button" tabIndex={0} aria-pressed={marcados.includes(i + 1)} className={`${marcados.includes(i + 1) ? 'marcado ' : ''}${marca?.color ? `cor-${marca.color}` : ''}${lugar.verse === i + 1 ? ' alvo' : ''}`} onClick={() => { if (!getSelection()?.toString()) alternar(v.verse); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(v.verse); } }}>
              <sup>{i + 1}</sup><span>{texto}</span>{marca?.note && <em aria-label="Tem anotação"><Icone nome="marcador" tamanho={15} /></em>}
            </p>
          );
        })}
      </article>
      <div className="viradas">
        <button className="btn-ghost" disabled={!anterior} onClick={() => anterior?.()}><Icone nome="volta" tamanho={18} /> Anterior</button>
        <button className="btn-ghost" disabled={!proximo} onClick={() => proximo?.()}>Próximo <Icone nome="avanca" tamanho={18} /></button>
      </div>
      <p className="muted creditos">Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 BR. Palavras do original: STEPBible.org, CC BY 4.0.</p>
      </div>
      <aside className="ao-lado">
      {marcados.length === 0 && <DoCapitulo marcas={state.marks.filter((m) => m.book === livro.id && m.chapter === lugar.chapter)} abrir={(m) => versos && setAberto({ ...m, text: versos[m.verse - 1] })} />}
      {marcados.length > 0 && !aberto && !partilhando && (
        <div className="barra-versos" role="toolbar" aria-label={nomeDoTrechoMarcado}>
          <div className="linha"><strong>{nomeDoTrechoMarcado}</strong><button type="button" className="icone" aria-label="Desmarcar" onClick={() => setMarcados([])}><Icone nome="fecha" tamanho={20} /></button></div>
          <div className="linha">
            <Tintas atual={todosIguais ? corComum : null} escolher={async (cor) => { if (await agir('versiculoDestacar', { livro: livro.id, capitulo: lugar.chapter, versiculo: marcados[0], versiculos: marcados, cor })) setMarcados([]); }} />
            {marcados.length === 1 && <button type="button" className="icone" aria-label="Anotar e ver o original" onClick={() => setAberto({ book: livro.id, chapter: lugar.chapter, verse: marcados[0], text: trecho })}><Icone nome="marcador" /></button>}
            <button type="button" className="btn-ouro" onClick={() => setPartilhando(true)}>Compartilhar</button>
          </div>
        </div>
      )}
      </aside>
      </div>
      {partilhando && marcados.length > 0 && <PartilharVersiculo v={{ book: livro.id, chapter: lugar.chapter, verse: marcados[0], text: trecho }} nome={nomeDoTrechoMarcado} agir={agir} aoFechar={() => { setPartilhando(false); setMarcados([]); }} />}
      {aberto && <Versiculo v={aberto} marca={marcaDe(aberto)} agir={agir} ir={(d) => { setAberto(null); ir(d); }} aoFechar={() => { setAberto(null); setMarcados([]); }} />}
    </>
  );
}

/** Índice fixo à esquerda, só no computador: livros e, dentro do aberto, os capítulos. */
function Indice({ atual, ir }: { atual: Destino; ir: (d: Destino) => void }) {
  const caixa = useRef<HTMLElement>(null);
  const [aberto, setAberto] = useState(atual.book);
  useEffect(() => {
    setAberto(atual.book);
    const c = caixa.current;
    const l = c?.querySelector<HTMLElement>(`[data-livro="${atual.book}"]`);
    if (c && l) c.scrollTop = l.offsetTop - 60;
  }, [atual.book]);
  return (
    <nav ref={caixa} className="indice" aria-label="Livros da Bíblia">
      {BOOKS.map((b, i) => (
        <div key={b.id} data-livro={b.id}>
          {(i === 0 || i === 39) && <h2>{i ? 'Novo Testamento' : 'Antigo Testamento'}</h2>}
          <button aria-expanded={aberto === b.id} className={atual.book === b.id ? 'atual' : ''} onClick={() => (b.chapters === 1 ? ir({ book: b.id, chapter: 1 }) : setAberto(aberto === b.id ? '' : b.id))}>{b.name}</button>
          {aberto === b.id && b.chapters > 1 && <div className="capitulos">{Array.from({ length: b.chapters }, (_, c) => <button key={c} aria-current={(atual.book === b.id && atual.chapter === c + 1) || undefined} aria-label={`${b.name} ${c + 1}`} onClick={() => ir({ book: b.id, chapter: c + 1 })}>{c + 1}</button>)}</div>}
        </div>
      ))}
    </nav>
  );
}

function DoCapitulo({ marcas, abrir }: { marcas: AppState['marks']; abrir: (m: VerseRef) => void }) {
  const notas = marcas.filter((m) => m.note).sort((a, b) => a.verse - b.verse);
  return (
    <div className="do-capitulo">
      {notas.length > 0 && <><h2>Suas notas aqui</h2>{notas.map((m) => <button key={m.verse} onClick={() => abrir(m)}><strong>Versículo {m.verse}</strong>{m.note}</button>)}</>}
      <p>Clique num versículo, ou arraste sobre o texto, para destacar, anotar e compartilhar.</p>
    </div>
  );
}

const CORES = [['agua', 'Azul'], ['folha', 'Verde'], ['coral', 'Coral']] as const;

const Tintas = ({ atual, escolher }: { atual: string | null; escolher: (cor: string | null) => void }) => (
  <div className="tintas" role="group" aria-label="Destacar">
    {CORES.map(([cor, nome]) => <button key={cor} type="button" className={`tinta cor-${cor}`} aria-label={nome} aria-pressed={atual === cor} onClick={() => escolher(atual === cor ? null : cor)}>{atual === cor && <Icone nome="certo" tamanho={20} />}</button>)}
  </div>
);

function Versiculo({ v, marca, agir, ir, aoFechar }: { v: VerseHit; marca?: { color: string | null; note: string }; agir: Agir; ir: (d: Destino) => void; aoFechar: () => void }) {
  const [parte, setParte] = useState<'inicio' | 'palavras'>('inicio');
  const [nota, setNota] = useState(marca?.note ?? '');
  const alvo = { livro: v.book, capitulo: v.chapter, versiculo: v.verse };
  return (
    <Gaveta key={parte} titulo={referencia(v)} aoFechar={() => (parte === 'palavras' ? setParte('inicio') : aoFechar())}>
      {parte === 'palavras' ? <Palavras v={v} ir={ir} /> : (
        <>
          <blockquote className="citado">{v.text}</blockquote>
          <form onSubmit={async (e) => { e.preventDefault(); if (await agir('versiculoAnotar', { ...alvo, texto: nota })) aoFechar(); }}>
            <label className="field"><span>Anotação</span><textarea rows={4} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={5000} placeholder="O que este versículo diz a você?" /></label>
            {nota.trim() !== (marca?.note ?? '') && <button className="btn largo" type="submit">{nota.trim() ? 'Guardar anotação' : 'Apagar anotação'}</button>}
          </form>
          <button type="button" className="btn-subtle a-mao" onClick={() => setParte('palavras')}>Ver as palavras do original</button>
        </>
      )}
    </Gaveta>
  );
}

/** Missão "Espalhe a Palavra": qualquer saída do cartão conta, uma vez por dia. */
export function PartilharVersiculo({ v, nome = referencia(v), agir, aoFechar }: { v: VerseHit; nome?: string; agir: Agir; aoFechar: () => void }) {
  const contou = useRef(false);
  return (
    <Partilhar
      titulo="Espalhe a Palavra"
      cartao={{ texto: v.text, rodape: nome }}
      mensagem={`${v.text}\n${nome}`}
      aoPartilhar={() => { if (!contou.current) { contou.current = true; void agir('versiculoCompartilhar', { livro: v.book, capitulo: v.chapter, versiculo: v.verse }); } }}
      aoFechar={aoFechar}
    />
  );
}

const vezes = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'vez' : 'vezes'}`;

function Palavra({ p, onClick }: { p: StrongEntry; onClick: () => void }) {
  return (
    <button type="button" className="palavra-original" onClick={onClick}>
      <span lang={p.id[0] === 'H' ? 'he' : 'el'} dir="auto">{p.lemma}</span>
      <span><strong>{p.portuguese.join(', ') || p.translit}</strong><small>{p.portuguese.length > 0 && `${p.translit} · `}{vezes(p.count)}</small></span>
    </button>
  );
}

function Palavras({ v, ir }: { v: VerseRef; ir: (d: Destino) => void }) {
  const [lista, setLista] = useState<StrongEntry[] | null>(null);
  const [erro, setErro] = useState('');
  const [id, setId] = useState('');
  useEffect(() => { consultar(`verso=${v.book}.${v.chapter}.${v.verse}`).then((r) => setLista(r.palavras), (e) => setErro(e.message)); }, []);
  if (id) return <Strong id={id} ir={ir} aoVoltar={() => setId('')} />;
  if (erro) return <p className="error" role="alert">{erro}</p>;
  if (!lista) return <p className="procurando">Abrindo…</p>;
  if (!lista.length) return <p className="muted">Este versículo não tem palavras marcadas.</p>;
  return <div className="palavras">{lista.map((p) => <Palavra key={p.id} p={p} onClick={() => setId(p.id)} />)}</div>;
}

function Strong({ id, ir, aoVoltar }: { id: string; ir: (d: Destino) => void; aoVoltar: () => void }) {
  const [dado, setDado] = useState<{ entrada: StrongEntry; versos: VerseHit[] } | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => { consultar(`strong=${id}`).then(setDado, (e) => setErro(e.message)); }, [id]);
  if (erro) return <p className="error" role="alert">{erro}</p>;
  if (!dado) return <p className="procurando">Abrindo…</p>;
  const { entrada: p, versos } = dado;
  return (
    <div className="strong">
      <button type="button" className="btn-subtle" onClick={aoVoltar}><Icone nome="volta" tamanho={18} /> Palavras</button>
      <p className="lema" lang={p.id[0] === 'H' ? 'he' : 'el'}>{p.lemma}</p>
      <p className="som">{p.translit} · {p.id[0] === 'H' ? 'hebraico' : 'grego'} · {p.id}</p>
      {p.portuguese.length > 0 ? <p className="sentidos">{p.portuguese.join(', ')}</p> : <p className="muted">Sentido em inglês: {p.gloss}</p>}
      <p className="muted">{p.portuguese.length > 0 ? 'Traduções mais comuns na Bíblia Livre, calculadas pelo app. ' : ''}Aparece {vezes(p.count)}.</p>
      <ul className="trechos">{versos.map((v) => <li key={referencia(v)}><button type="button" onClick={() => ir(v)}><strong>{referencia(v)}</strong>{v.text}</button></li>)}</ul>
    </div>
  );
}

function Busca({ ir, aoVoltar }: { ir: (d: Destino) => void; aoVoltar: () => void }) {
  const [termo, setTermo] = useState('');
  const [onde, setOnde] = useState<'texto' | 'original'>('texto');
  const [versos, setVersos] = useState<{ total: number; versos: VerseHit[] } | null>(null);
  const [palavras, setPalavras] = useState<StrongEntry[] | null>(null);
  const [strong, setStrong] = useState('');
  const [erro, setErro] = useState('');
  const direto = onde === 'texto' ? lerReferencia(termo) : null;
  useEffect(() => {
    let atual = true;
    setErro('');
    if (termo.trim().length < (onde === 'texto' ? 3 : 2)) { setVersos(null); setPalavras(null); return; }
    const espera = setTimeout(() => {
      const q = encodeURIComponent(termo.trim());
      (onde === 'texto' ? consultar(`q=${q}`).then((r) => atual && setVersos(r)) : consultar(`termo=${q}`).then((r) => atual && setPalavras(r.palavras))).catch((e) => atual && setErro(e.message));
    }, 350);
    return () => { atual = false; clearTimeout(espera); };
  }, [termo, onde]);
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={aoVoltar} aria-label="Voltar ao texto"><Icone nome="volta" /></button><h1>Buscar na Bíblia</h1><span className="icone" /></header>
      <div className="achar"><label className="busca"><Icone nome="busca" tamanho={20} /><input type="search" autoFocus aria-label="Buscar" placeholder={onde === 'texto' ? 'Palavra, frase ou João 3:16' : 'Amor, ágape, chesed ou G26'} value={termo} onChange={(e) => setTermo(e.target.value)} /></label></div>
      <div className="seg" role="group" aria-label="Onde buscar"><button aria-pressed={onde === 'texto'} onClick={() => setOnde('texto')}>No texto</button><button aria-pressed={onde === 'original'} onClick={() => setOnde('original')}>Hebraico e grego</button></div>
      {erro && <p className="error" role="alert" style={{ marginTop: 16 }}>{erro}</p>}
      {direto && <button className="btn largo" onClick={() => ir(direto)}>Abrir {nomeDoLivro(direto.book)} {direto.chapter}{direto.verse ? `:${direto.verse}` : ''}</button>}
      <div aria-live="polite">
        {onde === 'texto' && versos && !(direto && !versos.total) && <p className="contagem">{versos.total === 0 ? `Nada com “${termo.trim()}”` : `${versos.total.toLocaleString('pt-BR')} ${versos.total === 1 ? 'versículo' : 'versículos'}${versos.total > versos.versos.length ? `, mostrando ${versos.versos.length}` : ''}`}</p>}
        {onde === 'original' && palavras?.length === 0 && <p className="contagem">Nada com “{termo.trim()}”</p>}
      </div>
      {onde === 'texto' && versos && <ul className="trechos">{versos.versos.map((v) => <li key={referencia(v)}><button onClick={() => ir(v)}><strong>{referencia(v)}</strong>{v.text}</button></li>)}</ul>}
      {onde === 'original' && palavras && <div className="palavras">{palavras.map((p) => <Palavra key={p.id} p={p} onClick={() => setStrong(p.id)} />)}</div>}
      {strong && <Gaveta titulo="Palavra do original" aoFechar={() => setStrong('')}><Strong id={strong} ir={ir} aoVoltar={() => setStrong('')} /></Gaveta>}
    </>
  );
}

function Marcas({ state, ir, aoVoltar }: { state: AppState; ir: (d: Destino) => void; aoVoltar: () => void }) {
  const [textos, setTextos] = useState<Record<string, string[][]>>({});
  useEffect(() => { for (const b of new Set(state.marks.map((m) => m.book))) void abrirLivro(b).then((t) => setTextos((x) => ({ ...x, [b]: t })), () => {}); }, []);
  const ordem = new Map(BOOKS.map((b, i) => [b.id as string, i]));
  const lista = [...state.marks].sort((a, b) => ordem.get(a.book)! - ordem.get(b.book)! || a.chapter - b.chapter || a.verse - b.verse);
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={aoVoltar} aria-label="Voltar ao texto"><Icone nome="volta" /></button><h1>Minhas marcações</h1><span className="icone" /></header>
      {lista.length === 0 ? <div className="nao-achei"><h2>Toque num versículo</h2><p className="muted">Destaque, anote ou compartilhe. Tudo o que você marcar aparece aqui.</p></div> : (
        <ul className="trechos">{lista.map((m) => <li key={referencia(m)}><button onClick={() => ir(m)}><strong>{m.color && <i className={`pingo cor-${m.color}`} />}{referencia(m)}</strong>{textos[m.book]?.[m.chapter - 1]?.[m.verse - 1]}{m.note && <em>{m.note}</em>}</button></li>)}</ul>
      )}
    </>
  );
}
