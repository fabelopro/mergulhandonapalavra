import { useEffect, useState } from 'react';
import type { AppEvent, AppState, Club, ClubRoom, Course, Meeting, OpenClub, Speech } from '../lib/tipos';
import { baixarAgenda } from '../lib/agenda';
import { formatarDia, formatarHora } from '../lib/datas';
import { SUGESTOES_DE_CLUBE } from '../lib/sugestoes';
import { Helmet, Icone, Mestre } from './brand';
import { Gaveta } from './Gaveta';
import { ondeComprar, type Agir } from './Livros';
import { TrocarVista, useVista, type Vista } from './Vista';

export const vagas = (item: { occupied: number; capacity: number | null }) => (item.capacity ? `${item.occupied}/${item.capacity}` : String(item.occupied));
const quando = (inicio: string) => `${formatarDia(inicio, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\.(?=,|$)/g, '')}, ${formatarHora(inicio)}`;

const Data = ({ inicio }: { inicio: string }) => <span className="data-bloco" aria-hidden="true"><b>{Number(inicio.slice(8, 10))}</b>{formatarDia(inicio, { month: 'short' }).replace('.', '')}</span>;

/** Cartões do clube da pessoa: a turma em formação é a capa. */
export function MeusClubes({ clubes, vista, onAbrir }: { clubes: Club[]; vista: Vista; onAbrir: (id: string) => void }) {
  return (
    <div className={`itens ${vista}`}>
      {clubes.map((c) => (
        <button key={c.id} className="item clube" onClick={() => onAbrir(c.id)}>
          <span className="item-capa mar"><span className="fila">{c.members.slice(0, vista === 'grade' ? 5 : 3).map((m, i) => <Helmet key={i} {...m} size={vista === 'grade' ? 52 : 40} />)}{c.occupied > (vista === 'grade' ? 5 : 3) && <b>+{c.occupied - (vista === 'grade' ? 5 : 3)}</b>}</span></span>
          <span className="item-texto">
            <strong>{c.name}</strong>
            <small>{[c.book, c.cadence].filter(Boolean).join(' · ')}</small>
            {c.next && <small className="proximo"><Icone nome="calendario" tamanho={16} /> {quando(c.next.start)}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function ClubesAbertos({ clubes, vista = 'grade', onEntrar }: { clubes: OpenClub[]; vista?: Vista; onEntrar: (id: string) => Promise<unknown> }) {
  const [indo, setIndo] = useState('');
  return (
    <div className={vista === 'grade' ? 'abertos carrossel' : 'abertos lista'} tabIndex={vista === 'grade' && clubes.length > 2 ? 0 : undefined} role="group" aria-label="Clubes de leitura">
      {clubes.map((c) => (
        <article key={c.id}>
          <h3>{c.name}</h3>
          {c.book && <p className="lendo-agora">Lendo {c.book}</p>}
          {c.description && <p>{c.description}</p>}
          <footer>
            <small>{[c.cadence, c.capacity ? vagas(c) : null].filter(Boolean).join(' · ')}</small>
            <button className="btn-ghost" disabled={Boolean(indo)} onClick={async () => { setIndo(c.id); await onEntrar(c.id); setIndo(''); }}>Participar</button>
          </footer>
        </article>
      ))}
    </div>
  );
}

/** Só a liderança vê, enquanto não há clube: abre o painel com o clube já preenchido. */
export function ClubesSugeridos() {
  return (
    <section className="turmas">
      <h2>Sugestões de clubes</h2>
      <div className="abertos carrossel">
        {SUGESTOES_DE_CLUBE.map((c) => (
          <article key={c.id}>
            <h3>{c.nome}</h3>
            <p className="lendo-agora">{c.livro ? `Lendo ${c.livro}` : c.descricao}</p>
            <footer><small>{c.resumo}</small><a className="btn-ghost" href={`/painel?clube=${c.id}`}>Criar clube</a></footer>
          </article>
        ))}
      </div>
    </section>
  );
}

function Eventos({ eventos, vista, onAbrir }: { eventos: AppEvent[]; vista: Vista; onAbrir: (e: AppEvent) => void }) {
  return (
    <div className={`itens ${vista}`}>
      {eventos.map((e) => (
        <button key={e.id} className="item evento" onClick={() => onAbrir(e)}>
          <Data inicio={e.start} />
          <span className="item-texto">
            <strong>{e.title}</strong>
            <small>{[formatarHora(e.start), e.place || (e.url && 'online')].filter(Boolean).join(' · ')}</small>
            {e.going ? <small className="done-tag"><Icone nome="certo" tamanho={16} /> Você vai</small> : <small className="num">{e.capacity ? vagas(e) : e.occupied > 0 ? `${e.occupied} ${e.occupied === 1 ? 'confirmado' : 'confirmados'}` : ''}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

function Evento({ e, agir, aoFechar }: { e: AppEvent; agir: Agir; aoFechar: () => void }) {
  const [indo, setIndo] = useState(false);
  const cheio = e.capacity !== null && e.occupied >= e.capacity;
  return (
    <Gaveta titulo={e.title} aoFechar={aoFechar}>
      <p className="evento-quando"><Data inicio={e.start} /><span><strong className="capitular">{formatarDia(e.start)}</strong>{formatarHora(e.start)}{e.end && ` às ${formatarHora(e.end)}`}</span></p>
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

export function ClubTab({ state, agir, onClub, onCourse }: { state: AppState; agir: Agir; onClub: (id: string) => void; onCourse: (id: string) => void }) {
  const [codigo, setCodigo] = useState('');
  const [vista, setVista] = useVista('clube');
  const [aberto, setAberto] = useState<string | null>(null);
  const sozinho = state.clubs.length === 0;
  const lider = state.user.role !== 'aluno';
  const evento = state.events.find((e) => e.id === aberto);
  const convite = (
    <form className="convite-form" onSubmit={async (e) => { e.preventDefault(); if (codigo.trim() && (await agir('clubeEntrar', { codigo }))) setCodigo(''); }}>
      <label className="field"><span>Código do convite</span><input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" /></label>
      <button className="btn-ghost" type="submit">Entrar</button>
    </form>
  );
  const temItens = state.clubs.length + state.openClubs.length + state.events.length + state.courses.length > 0;
  return (
    <>
      <header className="topo"><h1 className="screen">Clube</h1>{temItens && <TrocarVista vista={vista} mudar={setVista} />}</header>
      {!sozinho && <MeusClubes clubes={state.clubs} vista={vista} onAbrir={onClub} />}
      {state.events.length > 0 && <section className="turmas"><h2>Eventos</h2><Eventos eventos={state.events} vista={vista} onAbrir={(e) => setAberto(e.id)} /></section>}
      {state.openClubs.length > 0 && <section className="turmas"><h2>{sozinho ? 'Clubes de leitura' : 'Outros clubes de leitura'}</h2><ClubesAbertos clubes={state.openClubs} vista={vista} onEntrar={(id) => agir('clubeParticipar', { clube: id })} /></section>}
      {sozinho && state.openClubs.length === 0 && lider && <ClubesSugeridos />}
      {state.courses.length > 0 && <section className="turmas"><h2>Aprender</h2><Cursos cursos={state.courses} vista={vista} onAbrir={onCourse} /></section>}
      {sozinho && state.openClubs.length === 0 && !lider ? <section className="chegada"><Mestre altura={210} /><h2>Entre na sua turma</h2>{convite}</section> : <details className="convite"><summary>Tenho um convite</summary>{convite}</details>}
      {evento && <Evento e={evento} agir={agir} aoFechar={() => setAberto(null)} />}
    </>
  );
}

function Cursos({ cursos, vista, onAbrir }: { cursos: Course[]; vista: Vista; onAbrir: (id: string) => void }) {
  return (
    <div className={`itens ${vista}`}>
      {cursos.map((c) => {
        const feitas = c.lessons.filter((l) => l.done).length;
        const comAulas = c.enrolled && c.lessons.length > 0;
        return (
          <button key={c.id} className="item curso" onClick={() => onAbrir(c.id)}>
            <span className="item-texto">
              <strong>{c.title}</strong>
              <small>{[c.detail, comAulas ? null : c.enrolled ? 'Inscrito' : null].filter(Boolean).join(' · ')}</small>
              {comAulas && <span className="bar" aria-hidden="true"><i style={{ width: `${(feitas / c.lessons.length) * 100}%` }} /></span>}
              <small className="num">{comAulas ? `${feitas}/${c.lessons.length} aulas` : c.capacity ? vagas(c) : c.occupied > 0 ? `${c.occupied} ${c.occupied === 1 ? 'inscrito' : 'inscritos'}` : 'Inscrições abertas'}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---- Sala do clube ----

const haQuanto = (iso: string) => {
  const minutos = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  if (minutos < 1440) return `há ${Math.floor(minutos / 60)} h`;
  return minutos < 10_080 ? `há ${Math.floor(minutos / 1440)} d` : new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' });
};

const Encontro = ({ e, clube }: { e: Meeting; clube: string }) => (
  <article className="encontro">
    <Data inicio={e.start} />
    <div>
      <h3>{e.title}</h3>
      <p>{[quando(e.start), e.place].filter(Boolean).join(' · ')}</p>
      {e.notes && <p className="texto">{e.notes}</p>}
      <div>{e.url && <a className="btn-ghost" href={e.url} target="_blank" rel="noopener noreferrer">Entrar na reunião</a>}<button className="btn-subtle" onClick={() => baixarAgenda({ titulo: `${e.title} · ${clube}`, inicio: e.start, local: e.place || e.url, descricao: e.notes })}>Pôr no calendário</button></div>
    </div>
  </article>
);

export function SalaDoClube({ id, state, agir, onBack }: { id: string; state: AppState; agir: Agir; onBack: () => void }) {
  const clube = state.clubs.find((c) => c.id === id);
  const [sala, setSala] = useState<ClubRoom | null>(null);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [respondendo, setRespondendo] = useState('');
  const [resposta, setResposta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const abrir = async () => {
    const r = await fetch(`/api/clube?id=${id}`).catch(() => null);
    const corpo = await r?.json().catch(() => null);
    if (r?.ok) { setSala(corpo); setErro(''); } else setErro(corpo?.erro ?? 'Não deu certo abrir a conversa. Confira sua internet.');
  };
  // Conversa aberta se atualiza sozinha enquanto a pessoa está na tela.
  useEffect(() => {
    void abrir();
    const relogio = setInterval(() => { if (!document.hidden) void abrir(); }, 30_000);
    return () => clearInterval(relogio);
  }, [id]);
  const fazer = async (acao: string, dados: Record<string, unknown>) => {
    setEnviando(true);
    const ok = await agir(acao, dados);
    if (ok) await abrir();
    setEnviando(false);
    return ok;
  };
  if (!clube) return <><button className="btn-subtle" onClick={onBack}><Icone nome="volta" tamanho={18} /> Clube</button><p className="muted">Você não está mais neste clube.</p></>;
  const fala = (f: Speech, tipo: 'post' | 'comentario') => (
    <>
      <Helmet {...f.author} size={tipo === 'post' ? 46 : 34} />
      <div>
        <p className="quem"><strong>{f.author.name}</strong> <small>{haQuanto(f.at)}</small></p>
        <p className="texto">{f.text}</p>
      </div>
      {f.canDelete && <button className="icone apagar" aria-label="Apagar" onClick={() => { if (confirm('Apagar esta mensagem? Não dá para desfazer.')) void fazer('falaApagar', { tipo, id: f.id }); }}><Icone nome="lixo" tamanho={18} /></button>}
    </>
  );
  return (
    <>
      <header className="topo barra"><button className="icone" onClick={onBack} aria-label="Voltar para o Clube"><Icone nome="volta" /></button><span className="icone" /></header>
      <section className="formatura">
        <h1>{clube.name}</h1>
        <p>{[clube.book, clube.cadence].filter(Boolean).join(' · ')}</p>
        <div className="formacao">{clube.members.slice(0, 14).map((m, i) => <Helmet key={i} {...m} size={56} />)}{clube.members.length > 14 && <span className="num">+{clube.members.length - 14}</span>}</div>
        {clube.capacity && <small className="num">{vagas(clube)}</small>}
        {clube.book && <a className="btn comprar" href={ondeComprar({ title: clube.book })} target="_blank" rel="noopener noreferrer">Comprar o livro</a>}
      </section>
      {sala && sala.meetings.length > 0 && <section className="turmas"><h2>{sala.meetings.length === 1 ? 'Próximo encontro' : 'Próximos encontros'}</h2>{sala.meetings.slice(0, 4).map((e) => <Encontro key={e.id} e={e} clube={clube.name} />)}</section>}
      <section className="turmas conversa">
        <h2>Conversa</h2>
        <form onSubmit={async (e) => { e.preventDefault(); if (texto.trim() && (await fazer('postCriar', { clube: id, texto }))) setTexto(''); }}>
          <textarea aria-label="Escrever para a turma" rows={texto ? 4 : 2} maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Divida com a turma o que ficou da leitura" />
          {texto.trim() && <button className="btn" type="submit" disabled={enviando}>Publicar</button>}
        </form>
        {erro && <p className="error" role="alert">{erro}</p>}
        {sala?.posts.map((p) => (
          <article key={p.id} className="post">
            {p.pinned && <p className="fixado"><Icone nome="fixar" tamanho={16} /> Fixado</p>}
            <div className="fala">{fala(p, 'post')}</div>
            {p.comments.map((c) => <div key={c.id} className="fala resposta">{fala(c, 'comentario')}</div>)}
            {respondendo === p.id ? (
              <form className="responder" onSubmit={async (e) => { e.preventDefault(); if (resposta.trim() && (await fazer('comentarioCriar', { post: p.id, texto: resposta }))) { setResposta(''); setRespondendo(''); } }}>
                <input autoFocus aria-label="Sua resposta" maxLength={2000} value={resposta} onChange={(e) => setResposta(e.target.value)} placeholder="Sua resposta" />
                <button className="btn-ghost" type="submit" disabled={enviando || !resposta.trim()}>Responder</button>
              </form>
            ) : <div className="post-acoes"><button className="btn-subtle" onClick={() => { setRespondendo(p.id); setResposta(''); }}>Responder</button>{sala.leader && <button className="btn-subtle" onClick={() => fazer('postFixar', { post: p.id, fixar: !p.pinned })}>{p.pinned ? 'Soltar' : 'Fixar'}</button>}</div>}
          </article>
        ))}
      </section>
      <button className="btn-subtle sair-clube" onClick={async () => { if (confirm(`Sair de ${clube.name}?`) && (await agir('clubeSair', { clube: id }))) onBack(); }}>Sair do clube</button>
    </>
  );
}
