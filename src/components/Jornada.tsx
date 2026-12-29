import { useId, useState } from 'react';
import type { AppState, Book } from '../lib/tipos';
import { formatarDia, hojeIso, somarDias } from '../lib/datas';
import { folegoDe } from '../lib/folego';
import { alcance, caminho, entreDias, minutosPorPagina, ocupadoEm, porDiaEm, primeiraVaga, projecao, restante, sugerir, type Datas, type Planejavel } from '../lib/jornada';
import { ritmoDoPrazo } from '../lib/ritmo';
import { Icone } from './brand';
import { diaCurto, paginas } from './Prazo';
import type { Agir } from './Livros';

const dias = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'dia' : 'dias'}`;
const maior = (a: string, b: string) => (a > b ? a : b);
const tempo = (min: number) => (min < 60 ? `${Math.max(1, Math.round(min))} min` : `${Math.floor(min / 60)}h${Math.round(min % 60) ? String(Math.round(min % 60)).padStart(2, '0') : ''}`);

/** Uma data que se lê como texto e abre o calendário do aparelho ao tocar. */
export function Data({ rotulo, valor, min, max, mudar }: { rotulo: string; valor: string | null; min?: string; max?: string; mudar: (dia: string) => void }) {
  return (
    <label className="data-viva">
      <span>{rotulo}</span>
      <strong>{valor ? diaCurto(valor) : 'Escolher'}</strong>
      <input type="date" aria-label={rotulo} value={valor ?? ''} min={min} max={max} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* o aparelho abre sozinho */ } }} onChange={(e) => { const d = e.target.value; if (d && (!min || d >= min) && (!max || d <= max)) mudar(d); }} />
    </label>
  );
}

/** Quando começa e quando termina. A pessoa arrasta a data; páginas, minutos e espaço no dia se ajustam sozinhos. */
export function Planejar({ state, livro, datas, mudar, comecou = false, guardar }: { state: AppState; livro: Planejavel; datas: Datas | null; mudar: (d: Datas | null) => void; comecou?: boolean; /** Oferece deixar sem data, só na lista. */ guardar?: boolean }) {
  const hoje = hojeIso();
  const id = useId();
  const folego = folegoDe(state.goal);
  const vaga = primeiraVaga(state, livro, hoje);
  const base = datas ? maior(datas.inicio, hoje) : hoje;
  const mover = (inicio: string) => mudar(datas ? { inicio, prazo: somarDias(inicio, entreDias(base, datas.prazo)) } : sugerir(state, livro, inicio, hoje));
  const opcoes: [string, string, string | null][] = [['Hoje', '', hoje], ...(vaga.depoisDe ? [[`Depois de ${vaga.depoisDe.title.split(':')[0]}`, diaCurto(vaga.dia), vaga.dia] as [string, string, string]] : [])];
  const escolhida = datas && opcoes.some(([, , d]) => d === datas.inicio);
  const n = datas ? Math.max(1, entreDias(base, datas.prazo) + 1) : 0;
  const maximo = Math.max(alcance(livro, folego), n);
  const porDia = datas ? porDiaEm(livro, { inicio: base, prazo: datas.prazo }) : 0;
  const ocupado = datas ? ocupadoEm(state, livro, base, hoje) : 0;
  const livre = folego - ocupado;
  // Dia da linha a partir do qual o livro cabe junto com os outros.
  const cabeEm = livre > 0 ? Math.ceil(restante(livro) / livre) : Infinity;
  const cabe = porDia <= livre;
  const p = (d: number) => `${maximo > 1 ? Math.min(100, Math.max(0, ((d - 1) / (maximo - 1)) * 100)) : 0}%`;
  const meses: [string, number][] = [];
  for (let d = 2; d <= maximo; d += 1) { const dia = somarDias(base, d - 1); if (dia.endsWith('-01')) meses.push([formatarDia(dia, { month: 'short' }).replace('.', ''), d]); }
  const pulo = Math.ceil(meses.length / 6);
  return (
    <div className="planejar">
      {(!comecou || (datas && datas.inicio > hoje)) && (
        <div className="comeca" role="group" aria-label="Quando começa">
          <span>Começo</span>
          <div>
            {opcoes.map(([nome, extra, dia]) => <button type="button" className="chip" key={nome} aria-pressed={datas?.inicio === dia} onClick={() => mover(dia!)}>{nome}{extra && <small>{extra}</small>}</button>)}
            <label className={`chip data-chip${datas && !escolhida ? ' ativa' : ''}`}>{datas && !escolhida ? diaCurto(datas.inicio) : 'Outro dia'}<input type="date" aria-label="Começar em outro dia" min={hoje} max={somarDias(hoje, 700)} value={datas?.inicio ?? ''} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* o aparelho abre sozinho */ } }} onChange={(e) => { if (e.target.value >= hoje) mover(e.target.value); }} /></label>
            {guardar && <button type="button" className="chip" aria-pressed={!datas} onClick={() => mudar(null)}>Só guardar</button>}
          </div>
        </div>
      )}
      {datas ? (
        <>
          <div className="termina">
            <p><span>Termina</span><b>{diaCurto(datas.prazo)}</b><small>{formatarDia(datas.prazo, { weekday: 'long' })}, em {dias(n)}</small></p>
            <p><span>Lendo</span><b>{porDia}</b><small>{porDia === 1 ? 'página' : 'páginas'} por dia, uns {tempo(porDia * minutosPorPagina(state))}</small></p>
          </div>
          <div className="linha-tempo" style={{ '--p': p(n), '--cabe': p(Math.min(maximo, cabeEm)) } as React.CSSProperties}>
            <input id={id} type="range" min={1} max={maximo} value={n} aria-label="Data de término" aria-valuetext={`${formatarDia(datas.prazo)}, ${paginas(porDia)} por dia`} onChange={(e) => mudar({ ...datas, prazo: somarDias(base, Number(e.target.value) - 1) })} />
            <div aria-hidden="true">{meses.filter((_, i) => i % pulo === 0 && (meses[i]?.[1] ?? 0) < maximo * 0.97).map(([nome, d]) => <span key={d} style={{ left: p(d) }}>{nome}</span>)}</div>
          </div>
          <p className={`cabe${cabe ? '' : ' aperta'}`} aria-live="polite">
            {cabe
              ? <><Icone nome="certo" tamanho={18} />{ocupado ? `Cabe no seu dia, junto com os outros livros: ${ocupado + porDia} de ${folego} páginas.` : `Cabe no seu dia de ${folego} páginas.`}</>
              : <>{ocupado ? `Com os outros livros, o dia iria a ${ocupado + porDia} páginas. Cabem ${folego}.` : `É mais do que as ${folego} páginas do seu dia.`}{cabeEm <= maximo && <button type="button" className="btn-subtle" onClick={() => mudar({ ...datas, prazo: somarDias(base, cabeEm - 1) })}>Ajustar para {diaCurto(somarDias(base, cabeEm - 1))}</button>}{vaga.depoisDe && base < vaga.dia && <button type="button" className="btn-subtle" onClick={() => mudar(sugerir(state, livro, vaga.dia, hoje))}>Deixar para {diaCurto(vaga.dia)}, depois de {vaga.depoisDe.title.split(':')[0]}</button>}</>}
          </p>
        </>
      ) : <p className="muted">Fica na fila, sem data. Você planeja quando quiser.</p>}
    </div>
  );
}

/** O que já foi lido, o plano até o fim e onde o ritmo de verdade vai dar. */
function Grafico({ state, livro, fimNoRitmo }: { state: AppState; livro: Book; fimNoRitmo: string | null }) {
  const hoje = hojeIso();
  const pontos = caminho(state, livro, hoje);
  const inicio = pontos[0][0];
  const limite = livro.finishBy ? somarDias(livro.finishBy, Math.max(14, entreDias(inicio, livro.finishBy))) : hoje;
  const fim = [livro.finishBy ?? hoje, ...(fimNoRitmo ? [fimNoRitmo < limite ? fimNoRitmo : limite] : []), somarDias(hoje, 1)].sort().at(-1)!;
  const x = (d: string) => (entreDias(inicio, d) / Math.max(1, entreDias(inicio, fim))) * 600;
  const y = (n: number) => 170 - (n / livro.totalPages) * 160;
  const lido = pontos.map(([d, n], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(n).toFixed(1)}`).join('');
  const agora = `M${x(hoje).toFixed(1)} ${y(livro.currentPage).toFixed(1)}`;
  // Se o ritmo passa do que cabe no desenho, a linha é cortada no mesmo ângulo.
  const corte = fimNoRitmo && fimNoRitmo > fim ? entreDias(hoje, fim) / entreDias(hoje, fimNoRitmo) : 1;
  return (
    <figure className="jornada-grafico">
      <div className="desenho">
      <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label={`Página ${livro.currentPage} de ${livro.totalPages}.${livro.finishBy ? ` Plano até ${diaCurto(livro.finishBy)}.` : ''}${fimNoRitmo ? ` No seu ritmo, ${diaCurto(fimNoRitmo)}.` : ''}`}>
        <path d="M0 170H600" className="chao" /><path d="M0 10H600" className="chao topo" />
        <path d={`${lido}L${x(hoje).toFixed(1)} 170L0 170Z`} className="area" />
        {livro.finishBy && livro.finishBy >= hoje && <path d={`${agora}L${x(livro.finishBy).toFixed(1)} 10`} className="plano-l" />}
        {fimNoRitmo && <path d={`${agora}L${x(corte < 1 ? fim : fimNoRitmo).toFixed(1)} ${y(livro.currentPage + (livro.totalPages - livro.currentPage) * corte).toFixed(1)}`} className="ritmo-l" />}
        <path d={lido} className="lido-l" />
      </svg>
      <i className="aqui" style={{ left: `${x(hoje) / 6}%`, top: `${(y(livro.currentPage) / 180) * 100}%` }} aria-hidden="true" />
      </div>
      <figcaption><span className="k-lido">Lido</span>{livro.finishBy && livro.finishBy >= hoje && <span className="k-plano">Plano, {diaCurto(livro.finishBy)}</span>}{fimNoRitmo && <span className="k-ritmo">Seu ritmo, {diaCurto(fimNoRitmo)}</span>}</figcaption>
    </figure>
  );
}

export function JornadaDoLivro({ state, livro, agir, onAgenda }: { state: AppState; livro: Book; agir: Agir; onAgenda: () => void }) {
  const hoje = hojeIso();
  const lendo = livro.status === 'Em jornada';
  const naAgenda = livro.status === 'Na fila' && Boolean(livro.startOn && livro.finishBy);
  const plano = lendo && livro.finishBy ? ritmoDoPrazo(livro, livro.finishBy, hoje) : null;
  const semPlano = lendo ? !plano || plano.vencido : !naAgenda;
  const [ajustando, setAjustando] = useState(false);
  const [rascunho, setRascunho] = useState<Datas | null>(null);
  const [salvando, setSalvando] = useState(false);
  const gravar = async (dados: Record<string, string>) => { setSalvando(true); const ok = await agir('livroJornada', { livro: livro.id, ...dados }); setSalvando(false); if (ok) { setAjustando(false); setRascunho(null); } };

  if (livro.status === 'Concluído') {
    const inicio = livro.startedAt ?? livro.finishedAt ?? hoje;
    const fim = livro.finishedAt ?? hoje;
    const n = entreDias(inicio, fim) + 1;
    return (
      <section className="card jornada" aria-label="Sua jornada">
        <h2>{n === 1 ? 'Lido em um dia' : `Lido em ${dias(n)}`}</h2>
        <p>Em média, {paginas(Math.max(1, Math.round(livro.totalPages / n)))} por dia.</p>
        <div className="jornada-datas"><Data rotulo="Começou" valor={inicio} max={fim} mudar={(d) => gravar({ inicio: d, fim })} /><i className="cheia" aria-hidden="true" /><Data rotulo="Terminou" valor={fim} min={inicio} max={hoje} mudar={(d) => gravar({ inicio, fim: d })} /></div>
      </section>
    );
  }

  const inicioAtual = lendo ? livro.startedAt ?? hoje : naAgenda ? maior(livro.startOn!, hoje) : null;
  const atual: Datas | null = !semPlano && inicioAtual ? { inicio: inicioAtual, prazo: maior(livro.finishBy!, hoje) } : null;
  const proposta = () => (lendo ? { ...sugerir(state, livro, hoje, hoje), inicio: inicioAtual! } : sugerir(state, livro, primeiraVaga(state, livro, hoje).dia, hoje));
  const datas = rascunho ?? atual ?? proposta();
  const aberto = semPlano || ajustando;
  const real = lendo ? projecao(state, livro, hoje) : null;
  const atraso = real && livro.finishBy ? entreDias(livro.finishBy, real.fim) : 0;
  const falta = livro.totalPages - livro.currentPage;

  const titulo = semPlano
    ? lendo ? (plano?.vencido ? `O prazo era ${diaCurto(livro.finishBy!)}` : 'Quando você quer terminar?') : livro.status === 'Na fila' ? 'Planeje esta leitura' : 'Quer voltar a este livro?'
    : naAgenda ? (livro.startOn! > hoje ? `Começa em ${dias(entreDias(hoje, livro.startOn!))}` : 'Hora de começar')
    : !real ? `Faltam ${dias(plano!.dias)}` : atraso > 2 ? 'O plano está ficando apertado' : atraso < -2 ? 'Você está adiantado' : 'Você está em dia';
  const texto = semPlano
    ? 'O app já propôs uma data. Arraste para mudar.'
    : naAgenda ? `${paginas(porDiaEm(livro, atual!))} por dia, durante ${dias(entreDias(atual!.inicio, atual!.prazo) + 1)}.`
    : !real ? `${paginas(falta)} até o fim. Com alguns dias de leitura, o app mostra se o seu ritmo alcança o plano.`
    : `Você vem lendo ${paginas(Math.max(1, Math.round(real.ritmo)))} por dia. Assim, termina em ${diaCurto(real.fim)}${Math.abs(atraso) > 2 ? `, ${dias(Math.abs(atraso))} ${atraso > 0 ? 'depois' : 'antes'} do plano` : ''}.`;

  return (
    <section className="card jornada" aria-label="Sua jornada">
      <h2>{titulo}</h2>
      <p>{texto}</p>
      {atual && !ajustando && (
        <>
          <div className="jornada-datas">
            <Data rotulo={lendo ? 'Começou' : 'Começa'} valor={atual.inicio} min={lendo ? undefined : hoje} max={lendo ? hoje : undefined} mudar={(d) => gravar({ inicio: d, prazo: lendo ? atual.prazo : somarDias(d, entreDias(atual.inicio, atual.prazo)) })} />
            <i aria-hidden="true"><b style={{ width: `${Math.min(100, (livro.currentPage / livro.totalPages) * 100)}%` }} /></i>
            <Data rotulo="Termina" valor={atual.prazo} min={maior(atual.inicio, hoje)} max={somarDias(hoje, 1095)} mudar={(d) => gravar({ inicio: atual.inicio, prazo: d })} />
          </div>
          {lendo && caminho(state, livro, hoje).length > 2 && <Grafico state={state} livro={livro} fimNoRitmo={real?.fim ?? null} />}
          <div className="jornada-acoes">
            {naAgenda && <button type="button" className="btn" disabled={salvando} onClick={() => gravar({ inicio: hoje, prazo: somarDias(hoje, entreDias(atual.inicio, atual.prazo)) })}>Começar hoje</button>}
            {atraso > 2 && real!.fim <= somarDias(hoje, 1095) && <button type="button" className="btn-ghost" disabled={salvando} onClick={() => gravar({ inicio: atual.inicio, prazo: real!.fim })}>Mudar para {diaCurto(real!.fim)}</button>}
            <button type="button" className="btn-subtle" onClick={() => setAjustando(true)}>Ajustar o plano</button>
            <button type="button" className="btn-subtle" onClick={onAgenda}>Ver na agenda</button>
          </div>
        </>
      )}
      {aberto && (
        <>
          <Planejar state={state} livro={livro} datas={datas} mudar={(d) => d && setRascunho(d)} comecou={lendo} />
          <div className="jornada-acoes">
            <button type="button" className="btn" disabled={salvando} onClick={() => gravar({ inicio: datas.inicio, prazo: datas.prazo })}>{lendo || datas.inicio > hoje ? 'Usar este plano' : livro.status === 'Na fila' ? 'Começar hoje' : 'Voltar a ler'}</button>
            {ajustando && <button type="button" className="btn-subtle" onClick={() => { setAjustando(false); setRascunho(null); }}>Cancelar</button>}
          </div>
        </>
      )}
    </section>
  );
}

/** Registrar a leitura: o app já deixa pronta a página de hoje. Um toque confirma; quem leu mais, arrasta. */
export function HojeNoLivro({ state, livro, agir }: { state: AppState; livro: Book; agir: Agir }) {
  const hoje = hojeIso();
  const plano = livro.finishBy ? ritmoDoPrazo(livro, livro.finishBy, hoje) : null;
  const meta = plano?.porDia || Math.min(folegoDe(state.goal), restante(livro));
  const alvo = Math.min(livro.totalPages, livro.currentPage - livro.readToday + meta);
  const feito = livro.readToday >= meta;
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [comTempo, setComTempo] = useState(state.goal.kind === 'minutes');
  const [minutos, setMinutos] = useState('');
  const [salvando, setSalvando] = useState(false);
  const pagina = Math.min(livro.totalPages, escolhida ?? (feito ? livro.currentPage : alvo));
  const lidas = pagina - livro.currentPage;
  const mudar = (n: number) => setEscolhida(Math.max(0, Math.min(livro.totalPages, Math.round(n) || 0)));
  const registrar = async () => {
    setSalvando(true);
    if (await agir('leituraRegistrar', { livro: livro.id, pagina, minutos: Number(minutos) || 0 })) { setMinutos(''); setEscolhida(null); }
    setSalvando(false);
  };
  return (
    <section className="card hoje-aqui" aria-label="Leitura de hoje">
      <div className="linha"><h2>{feito ? 'Leitura de hoje feita' : 'Hoje'}</h2>{!feito && <span className="muted">{livro.readToday ? `Faltam ${paginas(meta - livro.readToday)}` : `${paginas(meta)}, uns ${tempo(meta * minutosPorPagina(state))}`}</span>}</div>
      <label className="ate"><span>{feito && escolhida === null ? 'Você está na página' : 'Li até a página'}</span><input inputMode="numeric" aria-label="Página" value={pagina} onChange={(e) => mudar(Number(e.target.value.replace(/\D/g, '')))} onFocus={(e) => e.target.select()} /></label>
      <input className="trilho" type="range" min={0} max={livro.totalPages} value={pagina} onChange={(e) => mudar(Number(e.target.value))} aria-label="Página no livro" style={{ '--p': `${(pagina / livro.totalPages) * 100}%`, '--antes': `${(livro.currentPage / livro.totalPages) * 100}%` } as React.CSSProperties} />
      <div className="linha pontas"><small>Início</small><small>{pagina === livro.totalPages ? 'Fim do livro' : `Página ${livro.totalPages}`}</small></div>
      {comTempo && <label className="tempo"><span>Minutos lendo</span><input type="number" min={0} max={1440} inputMode="numeric" placeholder="opcional" value={minutos} onChange={(e) => setMinutos(e.target.value)} /></label>}
      {(lidas !== 0 || Number(minutos) > 0) && <button type="button" className="btn largo" disabled={salvando} onClick={registrar}>{lidas > 0 ? (pagina === livro.totalPages ? 'Terminei o livro' : `Registrar ${paginas(lidas)}`) : lidas < 0 ? `Corrigir para a página ${pagina}` : 'Registrar o tempo'}</button>}
      {feito && escolhida === null && <p className="muted">{livro.currentPage < livro.totalPages ? `Amanhã, até a página ${Math.min(livro.totalPages, livro.currentPage + meta)}. Leu mais? Arraste.` : ''}</p>}
      {!comTempo && <button type="button" className="btn-subtle" onClick={() => setComTempo(true)}>Anotar o tempo</button>}
    </section>
  );
}
