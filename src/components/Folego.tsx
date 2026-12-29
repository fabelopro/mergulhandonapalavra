import { useMemo, useState } from 'react';
import type { AppState, Book } from '../lib/tipos';
import { hojeIso } from '../lib/datas';
import { assinatura, barras, comoEsta, diaDoPlano, disputam, esticar, folegoDe, proximoDaFila, sufoco, umDeCadaVez, type Trecho } from '../lib/folego';
import { BookCover, Icone } from './brand';
import { diaCurto, paginas } from './Prazo';
import type { Agir } from './Livros';

type Modo = 'hoje' | 'um' | 'juntos';
const MODOS: [Modo, string][] = [['hoje', 'Como está'], ['um', 'Um de cada vez'], ['juntos', 'Todos, com calma']];
const LIMITE = 1095;
const cor = (i: number) => `var(--folego-${Math.min(i + 1, 6)})`;
const curto = (l: Book) => l.title.split(':')[0];
const somaDoDia = (t: Trecho[], dia = 1) => t.reduce((n, x) => n + (x.ate && x.de <= dia && x.ate >= dia ? x.porDia : 0), 0);

/** Os livros empilhados no dia, com a marca de até onde vai o fôlego. */
function Medidor({ trechos, folego, cores }: { trechos: Trecho[]; folego: number; cores: Map<string, number> }) {
  const pedem = trechos.reduce((n, t) => n + t.porDia, 0);
  const total = Math.max(pedem, folego) * 1.04;
  return (
    <div className="medidor" aria-hidden="true">
      <div>{trechos.map((t) => <i key={t.livro.id} style={{ width: `${(t.porDia / total) * 100}%`, background: cor(cores.get(t.livro.id) ?? 5) }} />)}</div>
      <b style={{ left: `${(folego / total) * 100}%` }} />
    </div>
  );
}

const coresDe = (livros: Book[]) => new Map(livros.map((l, i) => [l.id, i]));

/** No Início, só quando os prazos pedem mais do que cabe. Quem decide manter não vê de novo até algo mudar. */
export function AvisoDoFolego({ state, agir, abrir }: { state: AppState; agir: Agir; abrir: () => void }) {
  const hoje = hojeIso();
  const s = sufoco(state, hoje);
  if (!s) {
    const t = proximoDaFila(state, hoje);
    if (!t) return null;
    return (
      <section className="folego-aviso proximo" aria-label="Próximo da fila">
        <BookCover {...t.livro} />
        <div><h2>Já cabe mais um</h2><p>{curto(t.livro)}, com {paginas(t.porDia)} por dia.</p></div>
        <button type="button" className="btn" onClick={() => agir('livroStatus', { livro: t.livro.id, status: 'Em jornada' })}>Começar</button>
      </section>
    );
  }
  if (s.aceito) return null;
  return (
    <section className="folego-aviso" aria-label="Agenda de leitura">
      <div>
        <h2>Muitos livros para um dia só</h2>
        <p>Os prazos pedem <b>{s.pedem} páginas</b> por dia, e no seu dia cabem {s.folego}.</p>
        <Medidor trechos={s.trechos} folego={s.folego} cores={coresDe(disputam(state.books))} />
      </div>
      <div className="folego-acoes">
        <button type="button" className="btn" onClick={abrir}>Organizar</button>
        <button type="button" className="btn-subtle" onClick={() => agir('folegoManter', { como: assinatura(state.books, s.folego) })}>Manter assim</button>
      </div>
    </section>
  );
}

export function Folego({ state, agir, onBack }: { state: AppState; agir: Agir; onBack: () => void }) {
  const hoje = hojeIso();
  const livros = useMemo(() => disputam(state.books), [state.books]);
  const cores = coresDe(livros);
  const atual = folegoDe(state.goal);
  const [folego, setFolego] = useState(atual);
  const [ordem, setOrdem] = useState(() => livros.map((l) => l.id));
  const [pausados, setPausados] = useState<string[]>([]);
  // A Bíblia costuma ser lida ao lado de outro livro.
  const [aoLado, setAoLado] = useState<string | null>(() => (livros.length > 1 ? livros.find((l) => /^b[ií]blia\b/i.test(l.title))?.id ?? null : null));
  const [modo, setModo] = useState<Modo>(sufoco(state, hoje) ? 'um' : 'hoje');
  const [salvando, setSalvando] = useState(false);

  const emOrdem = ordem.map((id) => livros.find((l) => l.id === id)).filter((l): l is Book => Boolean(l) && !pausados.includes(l!.id));
  const lado = emOrdem.length > 1 && emOrdem.some((l) => l.id === aoLado) ? aoLado : null;
  const trechos = modo === 'um' ? umDeCadaVez(emOrdem, folego, lado) : modo === 'juntos' ? esticar(emOrdem, folego, hoje) : comoEsta(emOrdem, hoje);
  const { lista, passo, fim } = barras(trechos);
  // O dia mais cheio diz se cabe: um livro da fila pode começar antes de outro terminar.
  const pedem = Math.max(0, ...trechos.map((t) => somaDoDia(trechos, t.de)));
  const alto = Math.max(folego, pedem) * 1.12;
  const longe = trechos.some((t) => (t.ate ?? 0) > LIMITE);
  const ultimo = diaCurto(diaDoPlano(hoje, fim));
  const temPrazo = trechos.some((t) => t.ate);
  const mudou = folego !== atual || pausados.length > 0 || modo !== 'hoje';

  const trocar = (id: string) => { const i = ordem.indexOf(id); const antes = emOrdem[emOrdem.findIndex((l) => l.id === id) - 1]; if (!antes) return; const nova = ordem.filter((x) => x !== id); nova.splice(nova.indexOf(antes.id), 0, id); if (i > 0) setOrdem(nova); };
  const salvar = async () => {
    setSalvando(true);
    const ok = await agir('folegoOrganizar', {
      folego: folego !== atual ? folego : null,
      livros: [
        ...pausados.map((livro) => ({ livro, situacao: 'pausa' })),
        ...(modo === 'hoje' ? [] : trechos.map((t) => (t.de > 1
          ? { livro: t.livro.id, situacao: 'fila', inicio: diaDoPlano(hoje, t.de), prazo: diaDoPlano(hoje, t.ate!) }
          : { livro: t.livro.id, situacao: 'ler', prazo: diaDoPlano(hoje, t.ate!) }))),
      ],
    });
    setSalvando(false);
    if (ok) onBack();
  };

  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar"><Icone nome="volta" /></button><h1>Agenda de leitura</h1><span className="icone" /></header>
      {livros.length === 0 ? <section className="card empty"><h2>Nenhum livro em leitura</h2><p>Quando houver livros com prazo, eles aparecem aqui, lado a lado.</p></section> : (
        <div className="duas folego">
          <div>
            <div className="folego-ritmo">
              <span>Quanto cabe no seu dia</span>
              <div>
                <button type="button" className="icone" aria-label="Menos páginas" disabled={folego <= 1} onClick={() => setFolego((f) => Math.max(1, f <= 10 ? f - 1 : f - 5))}><Icone nome="menos" /></button>
                <p><b>{folego}</b><small>{folego === 1 ? 'página' : 'páginas'} por dia</small></p>
                <button type="button" className="icone" aria-label="Mais páginas" disabled={folego >= 500} onClick={() => setFolego((f) => (f < 10 ? f + 1 : f + 5))}><Icone nome="mais" /></button>
              </div>
              {state.goal.kind === 'minutes' && folego === atual && <small className="muted">Calculado pelos seus {state.goal.value} minutos, a dois minutos por página.</small>}
            </div>
            <div className="seg folego-modos" role="group" aria-label="Forma de ler">{MODOS.map(([id, nome]) => <button type="button" key={id} aria-pressed={modo === id} onClick={() => setModo(id)}>{nome}</button>)}</div>
            <p className={`folego-resumo${pedem > folego ? ' passa' : ''}`} aria-live="polite">
              {!emOrdem.length ? 'Todos os livros ficam pausados.'
                : longe ? 'Neste ritmo, passa de três anos. Aumente as páginas ou pause um livro.'
                : !temPrazo ? 'Nenhum livro tem prazo ainda.'
                : pedem > folego ? <>Os prazos pedem <b>{pedem}</b> páginas por dia. São {pedem - folego} a mais do que cabe.</>
                : modo === 'hoje' ? <>Cabe no seu dia: <b>{pedem}</b> de {folego} páginas.</>
                : <>Cabe no seu dia. Você termina tudo em <b>{ultimo}</b>.</>}
            </p>
            {temPrazo && !longe && (
              <figure className="folego-grafico">
                <div className="folego-barras" role="img" aria-label={`Páginas por dia, de hoje até ${ultimo}. O dia mais cheio pede ${pedem}, e no seu dia cabem ${folego}.`}>
                  {lista.map((b, i) => <div key={i}>{b.map((x) => <i key={x.id} style={{ height: `${(x.paginas / alto) * 100}%`, background: cor(cores.get(x.id) ?? 5) }} />)}</div>)}
                  <span className="folego-linha" style={{ bottom: `${(folego / alto) * 100}%` }}><small>{folego} por dia</small></span>
                </div>
                <figcaption><span>Hoje</span><span>{passo === 7 ? 'Cada barra é uma semana' : `Cada barra são ${passo / 7} semanas`}</span><span>{ultimo}</span></figcaption>
              </figure>
            )}
          </div>
          <div>
            <ul className="folego-livros">
              {[...trechos, ...livros.filter((l) => pausados.includes(l.id)).map((livro) => ({ livro, porDia: 0, de: 0, ate: null }))].map((t) => {
                const pausado = t.de === 0;
                const naVez = modo === 'um' && !pausado && t.livro.id !== lado;
                const primeiro = emOrdem.filter((l) => l.id !== lado)[0]?.id === t.livro.id;
                return (
                  <li key={t.livro.id} className={pausado ? 'pausado' : undefined}>
                    <BookCover {...t.livro} />
                    <div>
                      <strong><i style={{ background: pausado ? 'var(--border)' : cor(cores.get(t.livro.id) ?? 5) }} />{curto(t.livro)}</strong>
                      <small>{pausado ? `Pausado na página ${t.livro.currentPage}` : !t.ate ? 'Sem prazo' : t.de > 1 ? `De ${diaCurto(diaDoPlano(hoje, t.de))} a ${diaCurto(diaDoPlano(hoje, t.ate))}` : `Agora, até ${diaCurto(diaDoPlano(hoje, t.ate))}`}{!pausado && t.ate ? ` · ${t.porDia} por dia` : ''}</small>
                      <span className="folego-botoes">
                        {naVez && !primeiro && <button type="button" onClick={() => trocar(t.livro.id)}>Ler antes</button>}
                        {modo === 'um' && !pausado && emOrdem.length > 1 && (t.livro.id === lado ? <button type="button" onClick={() => setAoLado(null)}>Pôr na fila</button> : <button type="button" onClick={() => setAoLado(t.livro.id)}>Ler ao lado</button>)}
                        <button type="button" onClick={() => setPausados((p) => (pausado ? p.filter((x) => x !== t.livro.id) : [...p, t.livro.id]))}>{pausado ? 'Retomar' : 'Pausar'}</button>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            {modo === 'um' && trechos.some((t) => t.de > 1) && <p className="muted folego-nota">Quem espera vai para a fila com data. Quando houver espaço no seu dia, o app avisa.</p>}
            <button type="button" className="btn largo" disabled={!mudou || salvando || longe} onClick={salvar}>{modo === 'hoje' ? 'Salvar' : 'Usar este plano'}</button>
          </div>
        </div>
      )}
    </>
  );
}
