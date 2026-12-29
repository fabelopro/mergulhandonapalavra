import { useState } from 'react';
import type { AppState } from '../lib/tipos';
import { formatarDia, hojeIso, inicioDaSemana, somarDias } from '../lib/datas';
import { DIAS_DO_PLANO, leituraDoDia, nomeDoTrecho } from '../lib/plano';
import { FIM_DA_MISSAO_DO_VERSICULO, versoDoDia } from '../lib/versiculos';
import { nivelDe, PONTOS, sequencia } from '../lib/pontos';
import { livrosDaMeta } from '../lib/ritmo';
import type { Destino } from './Biblia';
import { Garrafa } from './Garrafa';
import { Calendario } from './Calendario';
import { metaDeHoje, type Agir } from './Livros';
import { Icone } from './brand';
import { Objetivos } from './Objetivos';

/** Só a própria pessoa vê. Abre depois que o dia conta. */
function Reflexao({ state, agir }: { state: AppState; agir: Agir }) {
  const hoje = hojeIso();
  const feita = state.missions.find((m) => m.date === hoje && m.done);
  const [texto, setTexto] = useState(feita?.reflection ?? '');
  if (!feita) return null;
  return (
    <form className="reflexao" onSubmit={async (e) => { e.preventDefault(); await agir('missaoReflexao', { dia: hoje, texto }); }}>
      <textarea aria-label="Reflexão de hoje" rows={texto ? 4 : 2} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={5000} placeholder="O que Deus falou com você hoje? Só você vê." />
      {texto.trim() !== (feita.reflection ?? '') && <button className="btn-ghost" type="submit">Guardar reflexão</button>}
    </form>
  );
}

const diaDoPlano = (inicio: string, dia = hojeIso()) => Math.round((Date.parse(dia) - Date.parse(inicio)) / 86_400_000) + 1;
const recomecar = (state: AppState, agir: Agir, inicio: string) => { if (!state.plan.done.length || confirm('Recomeçar apaga os dias já marcados neste plano. Continuar?')) void agir('planoComecar', { inicio }); };

function LeituraDoPlano({ n, rotulo, state, agir, onLer }: { n: number; rotulo: string; state: AppState; agir: Agir; onLer: (d: Destino) => void }) {
  const lido = state.plan.done.includes(n);
  return (
    <div className={`dia-plano${lido ? ' lido' : ''}`}>
      <button type="button" className="marcar" role="checkbox" aria-checked={lido} aria-label={`${rotulo}: lido`} onClick={() => agir('planoMarcar', { dia: n, lido: !lido })}>{lido && <Icone nome="certo" tamanho={20} />}</button>
      <span><small>{rotulo}</small>{leituraDoDia(n).map((t) => <button type="button" key={t.livro + t.de} onClick={() => onLer({ book: t.livro, chapter: t.de })}>{nomeDoTrecho(t)}</button>)}</span>
    </div>
  );
}

/** Os sete dias da semana do plano. Tocar num dia mostra a leitura dele logo acima. */
function SemanaDoPlano({ inicio, hoje, feitos, aberto, abrir }: { inicio: string; hoje: number; feitos: Set<number>; aberto: number; abrir: (n: number) => void }) {
  const primeiro = Math.floor((Math.max(1, Math.min(hoje, DIAS_DO_PLANO)) - 1) / 7) * 7 + 1;
  return (
    <ol className="semana-plano" aria-label="Semana do plano">
      {Array.from({ length: 7 }, (_, i) => primeiro + i).filter((n) => n <= DIAS_DO_PLANO).map((n) => {
        const data = somarDias(inicio, n - 1);
        const [estado, fala] = feitos.has(n) ? ['feito', 'lido'] : n < hoje ? ['falta', 'falta ler'] : n === hoje ? ['', 'para ler'] : ['depois', 'ainda não chegou'];
        return (
          <li key={n}>
            <button type="button" className={`${estado}${n === hoje ? ' hoje' : ''}`} aria-current={n === hoje ? 'date' : undefined} aria-pressed={n === aberto} aria-label={`${formatarDia(data, { weekday: 'long', day: 'numeric', month: 'long' })}, ${fala}`} onClick={() => abrir(n)}>
              <small aria-hidden="true">{formatarDia(data, { weekday: 'narrow' })}</small><span aria-hidden="true">{Number(data.slice(8))}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Bíblia em um ano, no Início. Sem livro em andamento, vira o destaque da tela. */
export function PlanoNoInicio({ state, agir, onLer, onPlano, principal }: { state: AppState; agir: Agir; onLer: (d: Destino) => void; onPlano: () => void; principal: boolean }) {
  const { start, done } = state.plan;
  const hoje = hojeIso();
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const classe = `plano${principal ? ' principal' : ''}`;
  if (!start) {
    return (
      <section className={classe} aria-label="A Bíblia em um ano">
        <div>
          <h2>A Bíblia em um ano</h2>
          <p>Cerca de três capítulos por dia, do Antigo e do Novo Testamento. Hoje seria {leituraDoDia(1).map(nomeDoTrecho).join(' e ')}.</p>
        </div>
        <div className="plano-acoes"><button className="btn" onClick={() => recomecar(state, agir, hoje)}>Começar hoje</button>{hoje.slice(5, 7) === '12' && <button className="btn-ghost" onClick={() => recomecar(state, agir, `${Number(hoje.slice(0, 4)) + 1}-01-01`)}>Começar em 1º de janeiro</button>}</div>
      </section>
    );
  }
  const n = diaDoPlano(start);
  const dia = Math.min(n, DIAS_DO_PLANO);
  const feitos = new Set(done);
  const faltando = Array.from({ length: Math.max(0, dia - 1) }, (_, i) => i + 1).filter((d) => !feitos.has(d));
  const lidoHoje = feitos.has(dia);
  const acabou = done.length >= DIAS_DO_PLANO;
  const aberto = escolhido ?? Math.max(1, dia);
  const capitulos = leituraDoDia(aberto).reduce((t, x) => t + x.ate - x.de + 1, 0);
  const porExtenso = formatarDia(somarDias(start, aberto - 1), { weekday: 'long', day: 'numeric', month: 'long' });
  const rotulo = aberto !== dia ? porExtenso[0].toUpperCase() + porExtenso.slice(1) : lidoHoje ? 'Leitura de hoje feita' : `Hoje, ${capitulos} ${capitulos === 1 ? 'capítulo' : 'capítulos'}`;
  return (
    <section className={classe} aria-label="A Bíblia em um ano">
      <div>
        <div className="linha"><h2>A Bíblia em um ano</h2><span className="num">{done.length}/{DIAS_DO_PLANO}</span></div>
        <div className="bar" aria-hidden="true"><i style={{ width: `${(done.length / DIAS_DO_PLANO) * 100}%` }} /></div>
        {acabou ? <p>Você leu a Bíblia inteira.</p>
          : dia < 1 ? <p>{escolhido ? rotulo : `Começa em ${formatarDia(start, { day: 'numeric', month: 'long' }).replace(/^1 /, '1º ')}`}, com {leituraDoDia(aberto).map(nomeDoTrecho).join(' e ')}.</p>
          : <LeituraDoPlano key={aberto} n={aberto} rotulo={rotulo} state={state} agir={agir} onLer={onLer} />}
        {lidoHoje && aberto === dia && dia < DIAS_DO_PLANO && <p className="amanha">Amanhã: {leituraDoDia(dia + 1).map(nomeDoTrecho).join(' e ')}</p>}
      </div>
      <div className="plano-base">
        {!acabou && <SemanaDoPlano inicio={start} hoje={n} feitos={feitos} aberto={escolhido ?? dia} abrir={(d) => setEscolhido(d === dia ? null : d)} />}
        <button className="plano-pe" onClick={onPlano}><span>Plano de ação</span>{dia > 0 && !acabou && <small>{faltando.length ? `${faltando.length} ${faltando.length === 1 ? 'dia' : 'dias'} para recuperar` : 'Você está em dia'}</small>}<Icone nome="avanca" tamanho={20} /></button>
      </div>
    </section>
  );
}

/** Plano anual no calendário: dia cheio foi lido; dia com contorno passou e ainda falta. */
export function PlanoAnual({ state, agir, onLer, onBack }: { state: AppState; agir: Agir; onLer: (d: Destino) => void; onBack: () => void }) {
  const hoje = hojeIso();
  const start = state.plan.start ?? hoje;
  const fim = somarDias(start, DIAS_DO_PLANO - 1);
  const inicial = hoje < start ? start : hoje > fim ? fim : hoje;
  const [mes, setMes] = useState(inicial.slice(0, 7));
  const [dia, setDia] = useState(inicial);
  const feitos = new Set(state.plan.done);
  const atrasados = Array.from({ length: Math.min(DIAS_DO_PLANO, Math.max(0, diaDoPlano(start) - 1)) }, (_, i) => i + 1).filter((d) => !feitos.has(d));
  const linha = (n: number) => <LeituraDoPlano key={n} n={n} rotulo={formatarDia(somarDias(start, n - 1), { weekday: 'long', day: 'numeric', month: 'long' })} state={state} agir={agir} onLer={onLer} />;
  const n = diaDoPlano(start, dia);
  const resto = atrasados.filter((d) => d !== n);
  // A partir do dia aberto no calendário: mudar o dia muda a lista.
  const proximos = Array.from({ length: 21 }, (_, i) => n + 1 + i).filter((d) => d <= DIAS_DO_PLANO);
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar para o Início"><Icone nome="volta" /></button><h1>Plano de ação</h1><span className="icone" /></header>
      <div className="duas">
        <div>
      <Calendario
        mes={mes}
        mudar={setMes}
        de={start.slice(0, 7)}
        ate={fim.slice(0, 7)}
        dia={(data) => {
          const d = diaDoPlano(start, data);
          if (d < 1 || d > DIAS_DO_PLANO) return null;
          const lido = feitos.has(d);
          return { classe: lido ? 'leu' : data < hoje ? 'falta' : 'livre', nome: lido ? 'lido' : data < hoje ? 'falta ler' : 'a ler', aberto: data === dia, abrir: () => setDia(data) };
        }}
      >
        <dl className="trio">
          <div><dt>Lidos</dt><dd>{feitos.size}/{DIAS_DO_PLANO}</dd></div>
          <div><dt>Para recuperar</dt><dd>{atrasados.length}</dd></div>
          <div><dt>Termina</dt><dd>{formatarDia(fim, { day: 'numeric', month: 'short' }).replace('.', '')}</dd></div>
        </dl>
      </Calendario>
        </div>
        <div>
      <section className="leituras">{linha(n)}</section>
      {resto.length > 0 && <section className="turmas"><h2>Para recuperar</h2><div className="leituras">{resto.slice(0, 10).map(linha)}</div></section>}
      {proximos.length > 0 && (
        <section className="turmas proximos">
          <h2>{proximos.length === 1 ? 'Último dia' : `Próximos ${proximos.length} dias`}</h2>
          <ol>
            {proximos.map((d) => {
              const data = somarDias(start, d - 1);
              return (
                <li key={d} className={feitos.has(d) ? 'lido' : ''}>
                  <time dateTime={data}>{formatarDia(data, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')}</time>
                  <span>{leituraDoDia(d).map((t) => <button type="button" key={`${t.livro}${t.de}`} onClick={() => onLer({ book: t.livro, chapter: t.de })}>{nomeDoTrecho(t)}</button>)}</span>
                  {feitos.has(d) && <Icone nome="certo" tamanho={18} />}
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <button className="btn-subtle sair-clube" onClick={() => recomecar(state, agir, hoje)}>Recomeçar o plano hoje</button>
        </div>
      </div>
    </>
  );
}

const REGRAS: [string, [string, number][]][] = [
  ['Todo dia, uma vez cada', [['Abrir o app', PONTOS.abrir], ['Ler, seguir o plano da Bíblia ou espalhar a Palavra', PONTOS.missao], ['Meta de páginas do dia', PONTOS.meta], ['Leitura do plano da Bíblia', PONTOS.plano], ['Compartilhar um versículo ou conquista', PONTOS.espalhe]]],
  ['Constância', [['Os sete dias da semana: 7 viram 14', PONTOS.semanaPerfeita], ['Cada 10 dias no plano da Bíblia', PONTOS.dezDias]]],
  ['Conclusões', [['Curso concluído', PONTOS.curso], ['Livro terminado', PONTOS.livro], ['Objetivo alcançado, uma vez por mês', PONTOS.objetivo], ['Livro da Bíblia no plano, por capítulo', PONTOS.capitulo]]],
  ['Juntos', [['Compartilhar o perfil da igreja, uma vez por mês', PONTOS.perfilIgreja], ['Compartilhar o perfil do Mergulhando, uma vez por mês', PONTOS.perfilApp], ['Meta da turma na semana', PONTOS.turma], ['Cada pessoa que entrar pela sua indicação', PONTOS.indicacao]]],
];

/** Perfis nas redes: o ponto entra quando a pessoa compartilha, uma vez por mês cada. */
function Perfis({ perfis, agir }: { perfis: AppState['profiles']; agir: Agir }) {
  const [copiado, setCopiado] = useState('');
  const mandar = async (p: AppState['profiles'][number]) => {
    const texto = `Siga ${p.name}: ${p.url}`;
    if (navigator.share) { try { await navigator.share({ text: texto }); } catch { return; } }
    else { try { await navigator.clipboard.writeText(texto); setCopiado(p.kind); } catch { return; } }
    if (!p.done) await agir('perfilCompartilhar', { qual: p.kind });
  };
  return (
    <section className="perfis">
      <h2>Convide para seguir</h2>
      {perfis.map((p) => <p key={p.kind}><span>{p.name}</span><button type="button" className={p.done ? 'btn-subtle' : 'btn-ghost'} onClick={() => void mandar(p)}>{copiado === p.kind ? 'Link copiado' : p.done ? 'Compartilhar de novo' : <>Compartilhar <b>+{p.kind === 'app' ? PONTOS.perfilApp : PONTOS.perfilIgreja}</b></>}</button></p>)}
    </section>
  );
}

export function Missions({ state, agir, onBack }: { onBack: () => void; state: AppState; agir: Agir }) {
  const hoje = hojeIso();
  const nivel = nivelDe(state.points);
  const seq = sequencia(state.missions.map((m) => m.date), hoje);
  const segunda = inicioDaSemana(hoje);
  const feitos = new Set(state.missions.map((m) => m.date));
  const passadas = state.missions.filter((m) => m.date < hoje).sort((a, b) => b.date.localeCompare(a.date));
  const ontem = somarDias(hoje, -1);
  const ultima = passadas[0] && (feitos.has(ontem) ? passadas[0] : { date: ontem, done: false, reflection: null });
  const reflexoes = passadas.filter((m) => m.reflection);
  const naSemana = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const [feito, total] = metaDeHoje(state).split('/');
  const parte = Math.min(1, (state.goal.kind === 'pages' ? state.goal.todayPages : state.goal.todayMinutes) / Math.max(1, state.goal.value));
  const ano = hoje.slice(0, 4);
  const livrosNoAno = livrosDaMeta(state.books, ano);
  const conquistas = [...state.achievements].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress / b.target - a.progress / a.target);
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar para o Início"><Icone nome="volta" /></button><span className="icone" /></header>
      <div className="duas">
        <div>
      <section className="jogo">
        <h1>Missões</h1>
        <p className="jogo-nivel"><span>Nível {nivel.n}</span><b>{nivel.nome}</b></p>
        <div className="bar" aria-hidden="true"><i style={{ width: `${(nivel.feito / nivel.total) * 100}%` }} /></div>
        <p className="jogo-falta">Faltam {(nivel.total - nivel.feito).toLocaleString('pt-BR')} pontos para o nível {nivel.n + 1}</p>
        <dl className="trio">
          <div><dt>Dias seguidos</dt><dd>{seq.atual}</dd></div>
          <div><dt>Fôlego reserva</dt><dd>{seq.reservas}/2</dd></div>
          <div><dt>Pontos</dt><dd>{state.points.toLocaleString('pt-BR')}</dd></div>
        </dl>
      </section>
      <Garrafa state={state} agir={agir} />
      <Reflexao state={state} agir={agir} />

      {ultima && (
        <p className="ultima">
          <span className="capitular">{formatarDia(ultima.date)}</span>
          {ultima.done ? <span className="done-tag"><Icone nome="certo" tamanho={18} /> +{PONTOS.missao}</span> : <span className="muted">Não feita</span>}
        </p>
      )}
      {state.profiles.length > 0 && <Perfis perfis={state.profiles} agir={agir} />}
      {reflexoes.length > 0 && (
        <details className="convite reflexoes"><summary>Minhas reflexões</summary>
          <ul className="trechos">{reflexoes.map((m) => <li key={m.date}><div><strong>{formatarDia(m.date, { day: 'numeric', month: 'long' })}{m.date <= FIM_DA_MISSAO_DO_VERSICULO && ` · ${versoDoDia(m.date).reference}`}</strong>{m.reflection}</div></li>)}</ul>
        </details>
      )}

        </div>
        <div>
      {state.goals.length > 0 && <Objetivos state={state} agir={agir} />}

      <section className="objetivos">
        <h2>Seu ritmo</h2>
        <div className="meta-dia">
          <p><b>{feito}</b>{total && `/${total}`}<small>{state.goal.kind === 'pages' ? 'páginas hoje' : 'por dia'}</small></p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${parte * 100}%` }} /></div>
        </div>
        <div className="semana inteira">
          <p>Semana <span className="num">{naSemana.filter((d) => feitos.has(d)).length}/7</span></p>
          <ol aria-hidden="true">{naSemana.map((d, i) => <li key={d} className={feitos.has(d) ? 'feito' : d === hoje ? 'hoje' : ''}>{'STQQSSD'[i]}</li>)}</ol>
          <small className="o-que-conta">Conta o dia em que você lê, segue o plano da Bíblia ou espalha a Palavra.</small>
        </div>
        {state.yearGoal && (
          <div className="semana inteira">
            <p>Livros em {ano} <span className="num">{livrosNoAno}/{state.yearGoal}</span></p>
            <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (livrosNoAno / state.yearGoal) * 100)}%` }} /></div>
          </div>
        )}
      </section>

      {conquistas.length > 0 && (
        <section className="medalhas">
          <div className="linha"><h2>Conquistas</h2><span className="num muted">{conquistas.filter((c) => c.unlocked).length}/{conquistas.length}</span></div>
          <ul>
            {conquistas.map((c) => (
              <li className={c.unlocked ? 'ganha' : ''} key={c.code} title={c.description}>
                <span aria-hidden="true">{!c.unlocked ? `${c.progress}/${c.target}` : c.times > 1 ? `${c.times}×` : <Icone nome="certo" tamanho={26} />}</span>
                {c.name}
                <small>{c.unlocked && c.date ? formatarDia(c.date, { day: 'numeric', month: 'short' }) : c.points ? `+${c.points}` : ''}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="convite regras"><summary>Como os pontos funcionam</summary>
        {REGRAS.map(([titulo, itens]) => <div key={titulo}><h3>{titulo}</h3><ul>{itens.map(([nome, pontos]) => <li key={nome}><span>{nome}</span><b>+{pontos}</b></li>)}</ul></div>)}
        <p>A cada 7 dias seguidos você ganha um fôlego reserva. Se perder um dia, ele segura a sequência. Dá para guardar dois.</p>
      </details>
        </div>
      </div>
    </>
  );
}
