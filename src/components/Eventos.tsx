import { useState } from 'react';
import type { AppEvent, AppState } from '../lib/tipos';
import { baixarAgenda } from '../lib/agenda';
import { formatarDia, formatarHora } from '../lib/datas';
import { agenda, FORMATOS_DE_EVENTO, type FormatoDeEvento, type ItemDaAgenda } from '../lib/eventos';
import { Icone, Mestre } from './brand';
import { Gaveta } from './Gaveta';
import type { Agir } from './Livros';
import { TrocarVista, useVista } from './Vista';

export const vagas = (item: { occupied: number; capacity: number | null }) => (item.capacity ? `${item.occupied}/${item.capacity}` : String(item.occupied));
const curto = (d: string, o: Intl.DateTimeFormatOptions) => formatarDia(d, o).replace(/\.(?=,|$)/g, '');
export const Data = ({ inicio }: { inicio: string }) => <span className="data-bloco" aria-hidden="true"><b>{Number(inicio.slice(8, 10))}</b>{curto(inicio, { month: 'short' })}</span>;

/** "sáb, 16 de jan, 20h" ou, em mais de um dia, "16 a 18 de jan". */
export function periodo(inicio: string, fim: string | null): string {
  if (fim && fim.slice(0, 10) !== inicio.slice(0, 10)) {
    const mesmoMes = fim.slice(0, 7) === inicio.slice(0, 7);
    return `${mesmoMes ? Number(inicio.slice(8, 10)) : curto(inicio, { day: 'numeric', month: 'short' })} a ${curto(fim, { day: 'numeric', month: 'short' })}`;
  }
  return [curto(inicio, { weekday: 'short', day: 'numeric', month: 'short' }), inicio.length > 10 ? formatarHora(inicio) : ''].filter(Boolean).join(', ');
}

function Cartao({ i, onAbrir }: { i: ItemDaAgenda; onAbrir: () => void }) {
  const x = i.tipo === 'evento' ? i.e : i.c;
  const vou = i.tipo === 'evento' ? i.e.going : i.c.enrolled;
  const aulas = i.tipo === 'curso' && i.c.enrolled && i.c.lessons.length ? i.c.lessons : null;
  const feitas = aulas?.filter((l) => l.done).length ?? 0;
  return (
    <button className="item agendado" onClick={onAbrir}>
      <span className="capa-evento" style={x.cover ? { backgroundImage: `url("${x.cover}")` } : undefined}>{i.inicio ? <Data inicio={i.inicio} /> : <span className="data-bloco" aria-hidden="true"><Icone nome="calendario" /></span>}</span>
      <span className="item-texto">
        {i.formato && <small className="formato">{FORMATOS_DE_EVENTO[i.formato][0]}</small>}
        <strong>{x.title}</strong>
        <small>{i.tipo === 'evento' ? [periodo(i.e.start, i.e.end), i.e.place].filter(Boolean).join(' · ') : i.c.detail}</small>
        {aulas && <span className="bar" aria-hidden="true"><i style={{ width: `${(feitas / aulas.length) * 100}%` }} /></span>}
        {vou ? <small className="done-tag"><Icone nome="certo" tamanho={16} /> {aulas ? `${feitas}/${aulas.length} aulas` : 'Você vai'}</small> : x.capacity ? <small className="num">{x.occupied >= x.capacity ? 'Vagas esgotadas' : `${x.capacity - x.occupied} ${x.capacity - x.occupied === 1 ? 'vaga' : 'vagas'}`}</small> : null}
      </span>
    </button>
  );
}

export function EventosTab({ state, agir, onCourse, abrir }: { state: AppState; agir: Agir; onCourse: (id: string) => void; abrir?: string }) {
  const [vista, setVista] = useVista('eventos');
  const [filtro, setFiltro] = useState<FormatoDeEvento | 'meus' | null>(null);
  const [aberto, setAberto] = useState<string | null>(abrir ?? null);
  const tudo = agenda(state);
  const meu = (i: ItemDaAgenda) => (i.tipo === 'evento' ? i.e.going : i.c.enrolled);
  const formatos = (Object.keys(FORMATOS_DE_EVENTO) as FormatoDeEvento[]).filter((f) => tudo.some((i) => i.formato === f));
  const lista = tudo.filter((i) => !filtro || (filtro === 'meus' ? meu(i) : i.formato === filtro));
  const evento = state.events.find((e) => e.id === aberto);
  return (
    <>
      <header className="topo"><h1 className="screen">Eventos</h1>{tudo.length > 0 && <TrocarVista vista={vista} mudar={setVista} />}</header>
      {tudo.length === 0 && <section className="chegada"><Mestre altura={230} /><h2>Os próximos encontros aparecem aqui</h2>{state.user.role === 'aluno' ? <p className="muted">Cursos, imersões, workshops e congressos da sua igreja.</p> : <a className="btn" href="/painel?secao=eventos">Criar evento</a>}</section>}
      {(formatos.length > 1 || tudo.some(meu)) && (
        <div className="filtros-evento" role="group" aria-label="Formato">
          <button className="chip" aria-pressed={!filtro} onClick={() => setFiltro(null)}>Todos</button>
          {tudo.some(meu) && <button className="chip" aria-pressed={filtro === 'meus'} onClick={() => setFiltro('meus')}>Meus</button>}
          {formatos.map((f) => <button key={f} className="chip" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{FORMATOS_DE_EVENTO[f][1]}</button>)}
        </div>
      )}
      <div className={`itens ${vista}`}>{lista.map((i) => (i.tipo === 'evento' ? <Cartao key={`e${i.e.id}`} i={i} onAbrir={() => setAberto(i.e.id)} /> : <Cartao key={`c${i.c.id}`} i={i} onAbrir={() => onCourse(i.c.id)} />))}</div>
      {evento && <Evento e={evento} agir={agir} aoFechar={() => setAberto(null)} />}
    </>
  );
}

function Evento({ e, agir, aoFechar }: { e: AppEvent; agir: Agir; aoFechar: () => void }) {
  const [indo, setIndo] = useState(false);
  const cheio = e.capacity !== null && e.occupied >= e.capacity;
  const variosDias = e.end !== null && e.end.slice(0, 10) !== e.start.slice(0, 10);
  return (
    <Gaveta titulo={e.title} aoFechar={aoFechar}>
      {e.cover && <img className="evento-capa" src={e.cover} alt="" />}
      <p className="evento-quando"><Data inicio={e.start} /><span><strong className="capitular">{variosDias ? periodo(e.start, e.end) : formatarDia(e.start)}</strong>{variosDias ? `Começa às ${formatarHora(e.start)}` : `${formatarHora(e.start)}${e.end ? ` às ${formatarHora(e.end)}` : ''}`}</span></p>
      {e.place && <p className="evento-lugar"><Icone nome="lugar" tamanho={20} /> <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.place)}`} target="_blank" rel="noopener noreferrer">{e.place}</a></p>}
      {e.description && <p className="texto">{e.description}</p>}
      <div className="saidas">
        <button className={e.going ? 'btn-ghost' : 'btn'} disabled={indo || (cheio && !e.going)} onClick={async () => { setIndo(true); await agir('eventoParticipar', { evento: e.id, vou: !e.going }); setIndo(false); }}>{e.going ? 'Não vou mais' : cheio ? 'Vagas esgotadas' : 'Eu vou'}</button>
        {e.going && e.url && <a className="btn" href={e.url} target="_blank" rel="noopener noreferrer">Abrir o link do evento</a>}
        {e.going && <button className="btn-ghost" onClick={() => baixarAgenda({ titulo: e.title, inicio: e.start, fim: e.end, local: e.place || e.url, descricao: e.description })}>Pôr no calendário</button>}
      </div>
    </Gaveta>
  );
}
