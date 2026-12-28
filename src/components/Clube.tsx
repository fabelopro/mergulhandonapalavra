import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AppState, Club, ClubRoom, Meeting, OpenClub, Speech } from '../lib/tipos';
import { baixarAgenda } from '../lib/agenda';
import { SUGESTOES_DE_CLUBE } from '../lib/sugestoes';
import { PONTOS } from '../lib/pontos';
import { capaDoTipo } from '../lib/clubes';
import { Helmet, Icone, Mestre } from './brand';
import { Data, periodo, vagas } from './Eventos';
import type { Agir } from './Livros';
import { Setas } from './Setas';
import { TrocarVista, useVista, type Vista } from './Vista';

/** Cartões do clube da pessoa: a capa do tipo e a turma em formação. */
export function MeusClubes({ clubes, vista, onAbrir }: { clubes: Club[]; vista: Vista; onAbrir: (id: string) => void }) {
  return (
    <div className={`itens ${vista}`}>
      {clubes.map((c) => (
        <button key={c.id} className="item clube" onClick={() => onAbrir(c.id)}>
          <img className="clube-capa" src={c.cover} alt="" />
          <span className="item-texto">
            <strong>{c.name}</strong>
            <small>{[c.book, c.cadence].filter(Boolean).join(' · ')}</small>
            {c.next && <small className="proximo"><Icone nome="calendario" tamanho={16} /> {periodo(c.next.start, null)}</small>}
            {vista === 'grade' && <span className="fila">{c.members.slice(0, 5).map((m, i) => <Helmet key={i} {...m} size={42} />)}{c.occupied > 5 && <b>+{c.occupied - 5}</b>}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function ClubesEmLista({ clubes, onEntrar }: { clubes: OpenClub[]; onEntrar: (id: string) => Promise<unknown> }) {
  const [indo, setIndo] = useState('');
  return (
    <div className="abertos lista">
      {clubes.map((c) => (
        <article key={c.id}>
          <img className="clube-capa" src={c.cover} alt="" loading="lazy" />
          <h3>{c.name}</h3>
          {c.book && <p className="lendo-agora">Lendo {c.book}</p>}
          <footer>
            <small>{[c.cadence, c.capacity ? `${vagas(c)} participantes` : null].filter(Boolean).join(' · ')}</small>
            <button className="btn-ghost" disabled={Boolean(indo)} onClick={async () => { setIndo(c.id); await onEntrar(c.id); setIndo(''); }}>Participar</button>
          </footer>
        </article>
      ))}
    </div>
  );
}

/** No celular, um clube inteiro no meio e os vizinhos vazando dos dois lados. */
function Carrossel({ meus, abertos, agir, onAbrir }: { meus: Club[]; abertos: OpenClub[]; agir: Agir; onAbrir: (id: string) => void }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [indo, setIndo] = useState('');
  const [celular] = useState(() => matchMedia('(max-width: 899px)').matches);
  const todos = [...meus.map((c) => ({ ...c, meu: true, proximo: c.next ? periodo(c.next.start, null) : '' })), ...abertos.map((c) => ({ ...c, meu: false, proximo: '' }))];
  // Com três ou mais, o último abre a fila: assim o primeiro já nasce no centro, com vizinho dos dois lados.
  const centro = celular && todos.length > 2;
  const fila = centro ? [todos.at(-1)!, ...todos.slice(0, -1)] : todos;
  useLayoutEffect(() => {
    const t = trilho.current;
    const alvo = centro && (t?.children[1] as HTMLElement | undefined);
    if (t && alvo) t.scrollLeft = alvo.offsetLeft - (t.clientWidth - alvo.offsetWidth) / 2;
  }, [centro, todos.length]);
  return (
    <div className="com-setas">
    <Setas trilho={trilho} itens={fila.length} />
    <div ref={trilho} className="clubes-carrossel" tabIndex={todos.length > 1 ? 0 : undefined} role="group" aria-label="Clubes de leitura">
      {fila.map((c) => (
        <article key={c.id}>
          <img className="clube-capa" src={c.cover} alt="" />
          <h3>{c.name}</h3>
          {c.book && <p className="lendo-agora">Lendo {c.book}</p>}
          <p>{[c.proximo || c.cadence, c.occupied > 1 ? `${c.occupied} pessoas` : ''].filter(Boolean).join(' · ') || 'Turma nova'}</p>
          {c.meu ? <button className="btn-ghost" onClick={() => onAbrir(c.id)}>Abrir</button> : <button className="btn" disabled={Boolean(indo)} onClick={async () => { setIndo(c.id); if (await agir('clubeParticipar', { clube: c.id })) onAbrir(c.id); setIndo(''); }}>Participar</button>}
        </article>
      ))}
    </div>
    </div>
  );
}

/** Início: primeiro os clubes da pessoa, depois os que ela pode entrar. */
export function ClubesNoInicio({ state, agir, onAbrir }: { state: AppState; agir: Agir; onAbrir: (id: string) => void }) {
  if (!state.clubs.length && !state.openClubs.length) return state.user.role === 'aluno' ? null : <ClubesSugeridos />;
  return <section className="turmas"><h2>Clubes de leitura</h2><Carrossel meus={state.clubs} abertos={state.openClubs} agir={agir} onAbrir={onAbrir} /></section>;
}

/** Só a liderança vê, enquanto não há clube: abre o painel com o clube já preenchido. */
function ClubesSugeridos() {
  return (
    <section className="turmas">
      <h2>Sugestões de clubes</h2>
      <div className="abertos">
        {SUGESTOES_DE_CLUBE.map((c) => (
          <article key={c.id}>
            <img className="clube-capa" src={capaDoTipo(c.id)} alt="" loading="lazy" />
            <h3>{c.nome}</h3>
            <p className="lendo-agora">{c.livro ? `Lendo ${c.livro}` : c.descricao}</p>
            <footer><small>{c.resumo}</small><a className="btn-ghost" href={`/painel?clube=${c.id}`}>Criar clube</a></footer>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ClubTab({ state, agir, onClub }: { state: AppState; agir: Agir; onClub: (id: string) => void }) {
  const [codigo, setCodigo] = useState('');
  const [vista, setVista] = useVista('clube');
  const sozinho = state.clubs.length === 0;
  const lider = state.user.role !== 'aluno';
  const convite = (
    <form className="convite-form" onSubmit={async (e) => { e.preventDefault(); if (codigo.trim() && (await agir('clubeEntrar', { codigo }))) setCodigo(''); }}>
      <label className="field"><span>Código do convite</span><input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" /></label>
      <button className="btn-ghost" type="submit">Entrar</button>
    </form>
  );
  const temItens = state.clubs.length + state.openClubs.length > 0;
  return (
    <>
      <header className="topo"><h1 className="screen">Clubes</h1>{temItens && <TrocarVista vista={vista} mudar={setVista} />}</header>
      {!sozinho && <MeusClubes clubes={state.clubs} vista={vista} onAbrir={onClub} />}
      {state.openClubs.length > 0 && <section className="turmas"><h2>{sozinho ? 'Clubes de leitura' : 'Outros clubes de leitura'}</h2>{vista === 'lista' ? <ClubesEmLista clubes={state.openClubs} onEntrar={(id) => agir('clubeParticipar', { clube: id })} /> : <Carrossel meus={[]} abertos={state.openClubs} agir={agir} onAbrir={onClub} />}</section>}
      {sozinho && state.openClubs.length === 0 && lider && <ClubesSugeridos />}
      {sozinho && state.openClubs.length === 0 && !lider ? <section className="chegada"><Mestre altura={210} /><h2>Entre na sua turma</h2>{convite}</section> : <details className="convite"><summary>Tenho um convite</summary>{convite}</details>}
    </>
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
      <p>{[periodo(e.start, null), e.place].filter(Boolean).join(' · ')}</p>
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
        <img className="clube-capa" src={clube.cover} alt="" />
        <h1>{clube.name}</h1>
        <p>{[clube.book, clube.cadence].filter(Boolean).join(' · ')}</p>
        <div className="formacao">{clube.members.slice(0, 14).map((m, i) => <Helmet key={i} {...m} size={56} />)}{clube.members.length > 14 && <span className="num">+{clube.members.length - 14}</span>}</div>
        <small className="num">{vagas(clube)} {clube.capacity || clube.occupied > 1 ? 'participantes' : 'participante'}</small>
        {clube.book && state.store && <a className="btn comprar" href={state.store} target="_blank" rel="noopener noreferrer">Ver na lojinha</a>}
      </section>
      <div className="duas">
        <div>
      {clube.week && (
        <section className="meta-turma">
          <p><strong>{clube.week.done >= clube.week.target ? 'A turma bateu a meta da semana' : 'Meta da turma nesta semana'}</strong><span className="num">{clube.week.done}/{clube.week.target}</span></p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (clube.week.done / clube.week.target) * 100)}%` }} /></div>
          <small>Soma cada dia em que alguém lê, segue o plano da Bíblia ou espalha a Palavra. Batendo a meta, quem participou ganha +{PONTOS.turma}.</small>
        </section>
      )}
      {sala && sala.meetings.length > 0 && <section className="turmas"><h2>{sala.meetings.length === 1 ? 'Próximo encontro' : 'Próximos encontros'}</h2>{sala.meetings.slice(0, 4).map((e) => <Encontro key={e.id} e={e} clube={clube.name} />)}</section>}
        </div>
        <div>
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
        </div>
      </div>
    </>
  );
}
