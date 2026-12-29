import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppState, Sense, StrongEntry, VerseHit, VerseRef } from '../lib/tipos';
import { BOOKS } from '../lib/bible-books';
import { nomeDoLivro } from '../lib/plano';
import { versaoDe, VERSOES, type Versao } from '../lib/versoes';
import { Gaveta } from './Gaveta';
import { Icone } from './brand';
import type { Agir } from './Livros';
import { Partilhar } from './Partilhar';

const arquivos = new Map<string, Promise<string[][]>>();
/** `id` é a pasta da versão mais o livro, ou `original/LIVRO` para as ligações de cada palavra com o hebraico e o grego. */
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

/** Divide o versículo em pedaços; os que têm palavra do original ligada levam o código Strong. Vizinhas com o mesmo código viram um link só. */
function pedacos(texto: string, ligacoes: string): { t: string; s?: string }[] {
  if (!ligacoes) return [{ t: texto }];
  const codigos = new Map(ligacoes.split(' ').map((x) => x.split(':') as [string, string]));
  const saida: { t: string; s?: string }[] = [];
  let fim = 0;
  [...texto.matchAll(/\p{L}+/gu)].forEach((m, i) => {
    const s = codigos.get(String(i));
    if (!s) return;
    const vao = texto.slice(fim, m.index);
    const antes = saida.at(-1);
    if (antes?.s === s && /^[\s-]?$/.test(vao)) antes.t += vao + m[0];
    else { if (vao) saida.push({ t: vao }); saida.push({ t: m[0], s }); }
    fim = m.index + m[0].length;
  });
  if (fim < texto.length) saida.push({ t: texto.slice(fim) });
  return saida;
}

export interface Destino { book: string; chapter: number; verse?: number | null }

export function Biblia({ state, agir, destino }: { state: AppState; agir: Agir; destino?: Destino }) {
  const [lugar, setLugar] = useState<Destino>(() => destino ?? (BOOKS.some((b) => b.id === state.bible.book) ? state.bible : { book: 'GEN', chapter: 1 }));
  const [versao, setVersao] = useState(() => { try { return versaoDe(localStorage.getItem('biblia-versao')); } catch { return VERSOES[0]; } });
  const [comparando, setComparando] = useState(false);
  const [versos, setVersos] = useState<string[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [modo, setModo] = useState<'ler' | 'buscar' | 'marcas'>('ler');
  const [aberto, setAberto] = useState<VerseHit | null>(null);
  const [marcados, setMarcados] = useState<number[]>([]);
  const [partilhando, setPartilhando] = useState(false);
  const [comOriginal, setComOriginal] = useState(() => { try { return localStorage.getItem('biblia-original') !== 'nao'; } catch { return true; } });
  const [ligacoes, setLigacoes] = useState<string[] | null>(null);
  const [balao, setBalao] = useState<{ id: string; verso: number; el: HTMLElement } | null>(null);
  const [strong, setStrong] = useState<{ id: string; em: string; palavra: string } | null>(null);
  const idx = BOOKS.findIndex((b) => b.id === lugar.book);
  const livro = BOOKS[idx];
  const lugarDe = (verso: number) => `${lugar.book} ${lugar.chapter}:${verso}`;

  useEffect(() => {
    let atual = true;
    setVersos(null);
    setMarcados([]);
    setFalhou(false);
    abrirLivro(versao.pasta + lugar.book).then((c) => {
      if (!atual) return;
      setVersos(c[lugar.chapter - 1]);
      if (lugar.verse) requestAnimationFrame(() => document.getElementById(`v${lugar.verse}`)?.scrollIntoView({ block: 'center' }));
    }, () => atual && setFalhou(true));
    return () => { atual = false; };
  }, [lugar, versao]);
  useEffect(() => { if (destino) void agir('bibliaPosicao', { livro: destino.book, capitulo: destino.chapter }); }, []);

  // As ligações chegam depois do texto e não o seguram: sem elas, a leitura continua normal.
  useEffect(() => {
    let atual = true;
    setLigacoes(null);
    setBalao(null);
    if (comOriginal) abrirLivro(`${versao.pasta}original/${lugar.book}`).then((c) => atual && setLigacoes(c[lugar.chapter - 1] ?? null), () => {});
    return () => { atual = false; };
  }, [lugar, comOriginal, versao]);

  const ir = (d: Destino) => {
    setStrong(null);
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

  /** Tocar numa palavra ligada abre o balão. Com versículo já marcado, qualquer toque continua marcando. */
  const tocar = (alvo: EventTarget, verso: number) => {
    const el = (alvo as HTMLElement).closest<HTMLElement>('.elo');
    if (el && !marcados.length) setBalao(balao?.el === el ? null : { id: (idx < 39 ? 'H' : 'G') + el.dataset.s, verso, el });
    else alternar(verso);
  };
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

  if (modo === 'buscar') return <Busca versao={versao} aoVoltar={() => setModo('ler')} ir={ir} />;
  if (modo === 'marcas') return <Marcas state={state} versao={versao} aoVoltar={() => setModo('ler')} ir={ir} />;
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
        <select aria-label="Tradução" value={versao.id} onChange={(e) => { setVersao(versaoDe(e.target.value)); try { localStorage.setItem('biblia-versao', e.target.value); } catch { /* vale só agora */ } }}>
          {VERSOES.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </select>
        <button type="button" className="chip" aria-pressed={comOriginal} onClick={() => { const novo = !comOriginal; setComOriginal(novo); try { localStorage.setItem('biblia-original', novo ? 'sim' : 'nao'); } catch { /* vale só agora */ } }}>{idx < 39 ? 'Hebraico' : 'Grego'}</button>
      </div>
      <article className="verses" aria-busy={!versos && !falhou} onMouseUp={marcarArrasto}>
        {falhou && <p className="muted">Não deu certo abrir este capítulo. Confira sua internet.</p>}
        {versos?.map((texto, i) => {
          if (!texto) return <p key={i} id={`v${i + 1}`} className="sem-texto"><sup>{i + 1}</sup>Esta versão não traz este versículo no texto.</p>;
          const v = { book: livro.id, chapter: lugar.chapter, verse: i + 1 };
          const marca = marcaDe(v);
          return (
            <p key={i} id={`v${i + 1}`} className={`${marcados.includes(i + 1) ? 'marcado ' : ''}${marca?.color ? `cor-${marca.color}` : ''}${lugar.verse === i + 1 ? ' alvo' : ''}`} onClick={(e) => { if (!getSelection()?.toString()) tocar(e.target, v.verse); }}>
              <sup role="button" tabIndex={0} aria-label={`Marcar o versículo ${i + 1}`} aria-pressed={marcados.includes(i + 1)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(v.verse); } }}>{i + 1}</sup>
              <span>{pedacos(texto, ligacoes?.[i] ?? '').map((x, k) => (x.s ? <span key={k} className="elo" role="button" tabIndex={0} data-s={x.s} aria-expanded={balao?.el.dataset.s === x.s && balao.verso === i + 1 ? true : undefined} onKeyDown={(e) => { if (e.key === 'Enter') tocar(e.target, v.verse); }}>{x.t}</span> : x.t))}</span>{marca?.note && <em aria-label="Tem anotação"><Icone nome="marcador" tamanho={15} /></em>}
            </p>
          );
        })}
      </article>
      <div className="viradas">
        <button className="btn-ghost" disabled={!anterior} onClick={() => anterior?.()}><Icone nome="volta" tamanho={18} /> Anterior</button>
        <button className="btn-ghost" disabled={!proximo} onClick={() => proximo?.()}>Próximo <Icone nome="avanca" tamanho={18} /></button>
      </div>
      <p className="muted creditos">{versao.credito} Palavras do original: STEPBible.org, CC BY 4.0. Significados: dicionários da UBS, © United Bible Societies, 2023, adaptados, CC BY-SA 4.0.</p>
      </div>
      <aside className="ao-lado">
      {marcados.length === 0 && <DoCapitulo comOriginal={comOriginal} marcas={state.marks.filter((m) => m.book === livro.id && m.chapter === lugar.chapter)} abrir={(m) => versos && setAberto({ ...m, text: versos[m.verse - 1] })} />}
      {marcados.length > 0 && !aberto && !partilhando && (
        <div className="barra-versos" role="toolbar" aria-label={nomeDoTrechoMarcado}>
          <div className="linha"><strong>{nomeDoTrechoMarcado}</strong><button type="button" className="btn-subtle comparar" onClick={() => setComparando(true)}>Comparar versões</button><button type="button" className="icone" aria-label="Desmarcar" onClick={() => setMarcados([])}><Icone nome="fecha" tamanho={20} /></button></div>
          <div className="linha">
            <Tintas atual={todosIguais ? corComum : null} escolher={async (cor) => { if (await agir('versiculoDestacar', { livro: livro.id, capitulo: lugar.chapter, versiculo: marcados[0], versiculos: marcados, cor })) setMarcados([]); }} />
            {marcados.length === 1 && <button type="button" className="icone" aria-label="Anotar" onClick={() => setAberto({ book: livro.id, chapter: lugar.chapter, verse: marcados[0], text: trecho })}><Icone nome="marcador" /></button>}
            <button type="button" className="btn-ouro" onClick={() => setPartilhando(true)}>Compartilhar</button>
          </div>
        </div>
      )}
      </aside>
      </div>
      {balao && <Balao key={`${balao.id}-${balao.verso}`} {...balao} em={lugarDe(balao.verso)} versao={versao} aoFechar={() => setBalao(null)} marcar={() => { alternar(balao.verso); setBalao(null); }} verMais={() => { setStrong({ id: balao.id, em: lugarDe(balao.verso), palavra: balao.el.textContent ?? '' }); setBalao(null); }} />}
      {strong && <Gaveta titulo="Palavra do original" aoFechar={() => setStrong(null)}><Strong {...strong} versao={versao} ir={ir} /></Gaveta>}
      {comparando && marcados.length > 0 && <Comparar livro={livro.id} capitulo={lugar.chapter} versos={marcados} nome={nomeDoTrechoMarcado} atual={versao} aoFechar={() => setComparando(false)} />}
      {partilhando && marcados.length > 0 && <PartilharVersiculo v={{ book: livro.id, chapter: lugar.chapter, verse: marcados[0], text: trecho }} nome={`${nomeDoTrechoMarcado} (${versao.sigla})`} agir={agir} aoFechar={() => { setPartilhando(false); setMarcados([]); }} />}
      {aberto && <Versiculo v={aberto} marca={marcaDe(aberto)} agir={agir} aoFechar={() => { setAberto(null); setMarcados([]); }} />}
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

function DoCapitulo({ comOriginal, marcas, abrir }: { comOriginal: boolean; marcas: AppState['marks']; abrir: (m: VerseRef) => void }) {
  const notas = marcas.filter((m) => m.note).sort((a, b) => a.verse - b.verse);
  return (
    <div className="do-capitulo">
      {notas.length > 0 && <><h2>Suas notas aqui</h2>{notas.map((m) => <button key={m.verse} onClick={() => abrir(m)}><strong>Versículo {m.verse}</strong>{m.note}</button>)}</>}
      {comOriginal && <p>Clique numa palavra pontilhada para ver o original.</p>}
      <p>Clique no número do versículo, ou arraste sobre o texto, para destacar, anotar e compartilhar.</p>
    </div>
  );
}

const CORES = [['agua', 'Azul'], ['folha', 'Verde'], ['coral', 'Coral']] as const;

const Tintas = ({ atual, escolher }: { atual: string | null; escolher: (cor: string | null) => void }) => (
  <div className="tintas" role="group" aria-label="Destacar">
    {CORES.map(([cor, nome]) => <button key={cor} type="button" className={`tinta cor-${cor}`} aria-label={nome} aria-pressed={atual === cor} onClick={() => escolher(atual === cor ? null : cor)}>{atual === cor && <Icone nome="certo" tamanho={20} />}</button>)}
  </div>
);

function Versiculo({ v, marca, agir, aoFechar }: { v: VerseHit; marca?: { color: string | null; note: string }; agir: Agir; aoFechar: () => void }) {
  const [nota, setNota] = useState(marca?.note ?? '');
  const alvo = { livro: v.book, capitulo: v.chapter, versiculo: v.verse };
  return (
    <Gaveta titulo={referencia(v)} aoFechar={aoFechar}>
      <blockquote className="citado">{v.text}</blockquote>
      <form onSubmit={async (e) => { e.preventDefault(); if (await agir('versiculoAnotar', { ...alvo, texto: nota })) aoFechar(); }}>
        <label className="field"><span>Anotação</span><textarea rows={4} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={5000} placeholder="O que este versículo diz a você?" /></label>
        {nota.trim() !== (marca?.note ?? '') && <button className="btn largo" type="submit">{nota.trim() ? 'Guardar anotação' : 'Apagar anotação'}</button>}
      </form>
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
      <span><strong>{(p.senses[0]?.terms ?? p.portuguese).slice(0, 3).join(', ') || p.translit}</strong><small>{p.translit} · {vezes(p.count)}</small></span>
    </button>
  );
}

type Verbete = { entrada: StrongEntry; versos: VerseHit[] };
const verbetes = new Map<string, Promise<Verbete>>();
/** `em` é o versículo de onde a palavra foi tocada: o dicionário traz primeiro o sentido usado ali. */
const abrirVerbete = (id: string, em = '', v = '') => {
  const chave = `${id} ${em} ${v}`;
  if (!verbetes.has(chave)) { const p: Promise<Verbete> = consultar(`strong=${id}&em=${encodeURIComponent(em)}&v=${v}`); p.catch(() => verbetes.delete(chave)); verbetes.set(chave, p); }
  return verbetes.get(chave)!;
};

/** O mesmo trecho nas outras traduções, a partir da que está aberta. */
function Comparar({ livro, capitulo, versos, nome, atual, aoFechar }: { livro: string; capitulo: number; versos: number[]; nome: string; atual: Versao; aoFechar: () => void }) {
  const [textos, setTextos] = useState<Record<string, string>>({});
  useEffect(() => { for (const v of VERSOES) void abrirLivro(v.pasta + livro).then((c) => setTextos((x) => ({ ...x, [v.id]: versos.map((n) => c[capitulo - 1][n - 1]).filter(Boolean).join(' ') || 'Esta versão não traz este versículo no texto.' })), () => setTextos((x) => ({ ...x, [v.id]: 'Não deu certo abrir. Confira sua internet.' }))); }, []);
  return (
    <Gaveta titulo={nome} aoFechar={aoFechar}>
      <ul className="versoes">{[atual, ...VERSOES.filter((v) => v !== atual)].map((v) => <li key={v.id}><strong>{v.nome}</strong><p>{textos[v.id] ?? 'Abrindo…'}</p></li>)}</ul>
    </Gaveta>
  );
}

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/**
 * Quando o dicionário registra mais de um sentido para o mesmo versículo
 * (Gênesis 1:2: vento ou Espírito), vem primeiro o que a tradução escolheu.
 */
function ordenarSentidos(senses: Sense[], palavra = ''): Sense[] {
  const nota = (s: Sense) => {
    const combina = Math.max(0, ...s.terms.map((t) => (!palavra ? 0 : t === palavra ? 3 : semAcento(t) === semAcento(palavra) ? 2 : palavra.length > 3 && semAcento(t).startsWith(semAcento(palavra).slice(0, 5)) ? 1 : 0)));
    return (s.here ? 10 : 0) + combina;
  };
  return [...senses].sort((a, b) => nota(b) - nota(a));
}

/** Balão preso à palavra tocada: o original, o som e o que ele significa naquele versículo. */
function Balao({ id, em, versao, verso, el, aoFechar, marcar, verMais }: { id: string; em: string; versao: Versao; verso: number; el: HTMLElement; aoFechar: () => void; marcar: () => void; verMais: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [p, setP] = useState<StrongEntry | null>(null);
  const [erro, setErro] = useState('');
  const [lugar, setLugar] = useState<{ left: number; top: number; seta: number; acima: boolean } | null>(null);
  useEffect(() => { let vivo = true; abrirVerbete(id, em, versao.id).then((d) => vivo && setP({ ...d.entrada, senses: ordenarSentidos(d.entrada.senses, el.textContent ?? '') }), (e) => vivo && setErro(e.message)); return () => { vivo = false; }; }, [id]);
  useLayoutEffect(() => {
    const por = () => {
      const c = caixa.current;
      if (!c) return;
      // Palavra quebrada em duas linhas: o balão aponta para o primeiro pedaço.
      const r = el.getClientRects()[0];
      if (!r) return;
      const largura = document.documentElement.clientWidth;
      const meio = r.left + r.width / 2;
      const left = Math.max(12, Math.min(largura - c.offsetWidth - 12, meio - c.offsetWidth / 2));
      const base = innerWidth < 900 ? innerHeight - 84 : innerHeight;
      const acima = r.bottom + c.offsetHeight + 20 > base && r.top - c.offsetHeight - 14 > 0;
      setLugar({ left: left + scrollX, top: (acima ? r.top - c.offsetHeight - 12 : r.bottom + 12) + scrollY, seta: Math.max(22, Math.min(c.offsetWidth - 22, meio - left)), acima });
    };
    por();
    addEventListener('resize', por);
    return () => removeEventListener('resize', por);
  }, [el, p, erro]);
  useEffect(() => {
    caixa.current?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => { const t = e.target as Node; if (!caixa.current?.contains(t) && !el.contains(t)) aoFechar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { aoFechar(); el.focus({ preventScroll: true }); } };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla); };
  }, [el]);
  return createPortal(
    <div ref={caixa} className={`balao${lugar?.acima ? ' acima' : ''}`} role="dialog" aria-label={`Original de ${el.textContent}`} tabIndex={-1} style={lugar ? ({ left: lugar.left, top: lugar.top, '--seta': `${lugar.seta}px` } as React.CSSProperties) : { visibility: 'hidden', left: 0, top: 0 }}>
      {erro ? <p className="error" role="alert">{erro}</p> : !p ? <p className="procurando">Abrindo…</p> : (
        <>
          <p className="lema" lang={id[0] === 'H' ? 'he' : 'el'}>{p.lemma}</p>
          <p className="som">{p.translit} · {id[0] === 'H' ? 'hebraico' : 'grego'}</p>
          <p className="sentidos">{(p.senses[0]?.terms ?? p.portuguese).slice(0, 4).join(', ') || el.textContent?.toLowerCase()}</p>
          {p.senses[0]?.definition && <p className="definicao">{p.senses[0].definition}</p>}
          <div className="linha"><button type="button" className="btn-subtle" onClick={verMais}>{p.senses.length > 1 ? `Ver os ${p.senses.length} sentidos` : 'Ver na Bíblia'}</button><button type="button" className="btn-subtle" onClick={marcar}>Marcar v. {verso}</button></div>
        </>
      )}
    </div>,
    document.body,
  );
}

function Sentido({ s, unico, outra }: { s: Sense; unico: boolean; outra: boolean }) {
  return (
    <li className={s.here && !unico ? (outra ? 'aqui outra' : 'aqui') : undefined}>
      {s.here && !unico && <small>{outra ? 'Outra leitura deste versículo' : 'Neste versículo'}</small>}
      <strong>{s.terms.join(', ')}</strong>
      {s.definition && <p>{s.definition}</p>}
      {(s.uses > 0 || s.review) && <small>{[s.uses > 0 && !unico && vezes(s.uses), s.review && 'tradução em revisão'].filter(Boolean).join(' · ')}</small>}
    </li>
  );
}

/** Ficha da palavra: os sentidos do dicionário e onde ela aparece. */
function Strong({ id, em, palavra, versao, ir }: { id: string; em?: string; palavra?: string; versao: Versao; ir: (d: Destino) => void }) {
  const [dado, setDado] = useState<Verbete | null>(null);
  const [erro, setErro] = useState('');
  const [todos, setTodos] = useState(false);
  useEffect(() => { abrirVerbete(id, em, versao.id).then(setDado, (e) => setErro(e.message)); }, [id, em, versao]);
  if (erro) return <p className="error" role="alert">{erro}</p>;
  if (!dado) return <p className="procurando">Abrindo…</p>;
  const { entrada: p, versos } = dado;
  const sentidos = ordenarSentidos(p.senses, palavra);
  const visiveis = todos || sentidos.length <= 5 ? sentidos : sentidos.slice(0, 4);
  return (
    <div className="strong">
      <p className="lema" lang={p.id[0] === 'H' ? 'he' : 'el'}>{p.lemma}</p>
      <p className="som">{p.translit} · {p.id[0] === 'H' ? 'hebraico' : 'grego'} · {vezes(p.count)}</p>
      {p.senses.length > 0 ? (
        <>
          <ul className="acepcoes">{visiveis.map((s, i) => <Sentido key={i} s={s} unico={p.senses.length === 1} outra={i > 0} />)}</ul>
          {visiveis.length < p.senses.length && <button type="button" className="btn-ghost largo" onClick={() => setTodos(true)}>Ver mais {p.senses.length - visiveis.length} sentidos</button>}
        </>
      ) : p.portuguese.length > 0 ? <p className="sentidos">{p.portuguese.join(', ')}</p> : <p className="muted">Sentido em inglês: {p.gloss}</p>}
      <h3>Onde aparece</h3>
      {p.senses.length > 0 && p.portuguese.length > 0 && versao.id === 'livre' && <p className="muted">Na Bíblia Livre, costuma virar {p.portuguese.map((t) => `“${t}”`).join(' ou ')}.</p>}
      <ul className="trechos">{versos.map((v) => <li key={referencia(v)}><button type="button" onClick={() => ir(v)}><strong>{referencia(v)}</strong>{v.text}</button></li>)}</ul>
      {p.senses.length > 0 && <p className="fonte">Definições: {p.id[0] === 'H' ? 'Dicionário de Hebraico Bíblico' : 'Dicionário do Grego do Novo Testamento'} da UBS, © United Bible Societies, 2023, adaptado, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</p>}
    </div>
  );
}

function Busca({ versao, ir, aoVoltar }: { versao: Versao; ir: (d: Destino) => void; aoVoltar: () => void }) {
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
      (onde === 'texto' ? consultar(`q=${q}&v=${versao.id}`).then((r) => atual && setVersos(r)) : consultar(`termo=${q}`).then((r) => atual && setPalavras(r.palavras))).catch((e) => atual && setErro(e.message));
    }, 350);
    return () => { atual = false; clearTimeout(espera); };
  }, [termo, onde]);
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={aoVoltar} aria-label="Voltar ao texto"><Icone nome="volta" /></button><h1>Buscar na Bíblia</h1><span className="icone" /></header>
      <div className="achar"><label className="busca"><Icone nome="busca" tamanho={20} /><input type="search" autoFocus aria-label="Buscar" placeholder={onde === 'texto' ? 'Palavra, frase ou João 3:16' : 'Amor, ágape ou chesed'} value={termo} onChange={(e) => setTermo(e.target.value)} /></label></div>
      <div className="seg" role="group" aria-label="Onde buscar"><button aria-pressed={onde === 'texto'} onClick={() => setOnde('texto')}>No texto</button><button aria-pressed={onde === 'original'} onClick={() => setOnde('original')}>Hebraico e grego</button></div>
      {erro && <p className="error" role="alert" style={{ marginTop: 16 }}>{erro}</p>}
      {direto && <button className="btn largo" onClick={() => ir(direto)}>Abrir {nomeDoLivro(direto.book)} {direto.chapter}{direto.verse ? `:${direto.verse}` : ''}</button>}
      <div aria-live="polite">
        {onde === 'texto' && versos && !(direto && !versos.total) && <p className="contagem">{versos.total === 0 ? `Nada com “${termo.trim()}”` : `${versos.total.toLocaleString('pt-BR')} ${versos.total === 1 ? 'versículo' : 'versículos'}${versos.total > versos.versos.length ? `, mostrando ${versos.versos.length}` : ''}`}</p>}
        {onde === 'original' && palavras?.length === 0 && <p className="contagem">Nada com “{termo.trim()}”</p>}
      </div>
      {onde === 'texto' && versos && <ul className="trechos">{versos.versos.map((v) => <li key={referencia(v)}><button onClick={() => ir(v)}><strong>{referencia(v)}</strong>{v.text}</button></li>)}</ul>}
      {onde === 'original' && palavras && <div className="palavras">{palavras.map((p) => <Palavra key={p.id} p={p} onClick={() => setStrong(p.id)} />)}</div>}
      {strong && <Gaveta titulo="Palavra do original" aoFechar={() => setStrong('')}><Strong id={strong} versao={versao} ir={ir} /></Gaveta>}
    </>
  );
}

function Marcas({ state, versao, ir, aoVoltar }: { state: AppState; versao: Versao; ir: (d: Destino) => void; aoVoltar: () => void }) {
  const [textos, setTextos] = useState<Record<string, string[][]>>({});
  useEffect(() => { for (const b of new Set(state.marks.map((m) => m.book))) void abrirLivro(versao.pasta + b).then((t) => setTextos((x) => ({ ...x, [b]: t })), () => {}); }, []);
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
