import { useState } from 'react';
import type { AppState, Goal, GoalTarget } from '../lib/tipos';
import { formatarDia, hojeIso } from '../lib/datas';
import { Icone } from './brand';
import { Gaveta } from './Gaveta';
import type { Agir } from './Livros';

const nomeDaMeta = (m: GoalTarget) => (m.kind === 'livros' ? `Ler ${m.total} ${m.total === 1 ? 'livro' : 'livros'} sobre o assunto` : m.kind === 'biblia' ? (m.amount === 7 ? 'Ler a Bíblia todos os dias' : `Ler a Bíblia ${m.amount} dias por semana`) : m.label);
const ate = (d: string) => formatarDia(d, { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de |\./g, ' ').replace(/ +/g, ' ');

const Meta = ({ m }: { m: GoalTarget }) => (
  <div className={`meta${m.done >= m.total ? ' feita' : ''}`}>
    <p><span>{nomeDaMeta(m)}</span>{m.done >= m.total ? <Icone nome="certo" tamanho={18} /> : m.kind !== 'livre' && <b className="num">{m.done}/{m.total}</b>}</p>
    {m.kind !== 'livre' && <span className="bar" aria-hidden="true"><i style={{ width: `${(m.done / m.total) * 100}%` }} /></span>}
  </div>
);

export function Objetivos({ state, agir }: { state: AppState; agir: Agir }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [editando, setEditando] = useState<Goal | 'novo' | null>(null);
  const atual = state.goals.find((g) => g.id === aberto);
  return (
    <section className="objetivos-meus">
      <div className="linha"><h2>Meus objetivos</h2>{state.goals.length > 0 && <button className="btn-subtle" onClick={() => setEditando('novo')}>Novo</button>}</div>
      {state.goals.length === 0 && <div className="objetivo-vazio"><p>O que você quer alcançar? Escolha um objetivo e as metas que levam até ele. Só você vê.</p><button className="btn" onClick={() => setEditando('novo')}>Criar objetivo</button></div>}
      {state.goals.map((g) => (
        <button key={g.id} className={`objetivo${g.done ? ' alcancado' : ''}`} onClick={() => setAberto(g.id)}>
          <strong>{g.title}</strong>
          <small>{g.done ? 'Alcançado' : g.due < hojeIso() ? `Venceu em ${ate(g.due)}` : `Até ${ate(g.due)}`}</small>
          {!g.done && g.targets.map((m) => <Meta key={m.id} m={m} />)}
        </button>
      ))}
      {atual && !editando && <Detalhe g={atual} state={state} agir={agir} editar={() => setEditando(atual)} aoFechar={() => setAberto(null)} />}
      {editando && <Formulario g={editando === 'novo' ? null : editando} agir={agir} aoFechar={(id) => { setEditando(null); if (id) setAberto(id); }} />}
    </section>
  );
}

function Detalhe({ g, state, agir, editar, aoFechar }: { g: Goal; state: AppState; agir: Agir; editar: () => void; aoFechar: () => void }) {
  const comLivros = g.targets.some((m) => m.kind === 'livros');
  return (
    <Gaveta titulo={g.title} aoFechar={aoFechar}>
      <p className="muted">{g.done ? 'Objetivo alcançado' : `Até ${ate(g.due)}`}</p>
      {g.targets.map((m) => (m.kind === 'livre' && !g.done
        ? <label key={m.id} className="opcao-livro"><input type="checkbox" checked={m.done > 0} onChange={(e) => agir('objetivoMeta', { meta: m.id, feita: e.target.checked })} /><span>{m.label}</span></label>
        : <Meta key={m.id} m={m} />))}
      {comLivros && !g.done && (
        <>
          <h3>Quais livros contam?</h3>
          {state.books.length === 0 ? <p className="muted">Adicione os livros na Biblioteca e marque aqui.</p> : state.books.map((b) => (
            <label key={b.id} className="opcao-livro"><input type="checkbox" checked={g.books.includes(b.id)} onChange={(e) => agir('objetivoLivro', { objetivo: g.id, livro: b.id, conta: e.target.checked })} /><span>{b.title.split(':')[0]}<small>{b.status}</small></span></label>
          ))}
          <p className="muted nota-livros">Conta quando você termina o livro dentro do prazo.</p>
        </>
      )}
      <div className="saidas">
        {!g.done && <button className="btn-ghost" onClick={editar}>Mudar metas e prazo</button>}
        <button className="btn-subtle perigo" onClick={async () => { if (confirm('Excluir este objetivo?') && (await agir('objetivoExcluir', { objetivo: g.id }))) aoFechar(); }}>Excluir objetivo</button>
      </div>
    </Gaveta>
  );
}

const IDEIAS = [
  { titulo: 'Avançar em conhecimento bíblico', meses: 6, livros: 3, biblia: 7 },
  { titulo: 'Estudar escatologia', meses: 6, livros: 5, biblia: 0 },
  { titulo: 'Criar o hábito de ler todo dia', meses: 3, livros: 2, biblia: 7 },
  { titulo: 'Me preparar para liderar', meses: 12, livros: 6, biblia: 5 },
];
const daquiA = (meses: number) => { const [a, m, d] = hojeIso().split('-').map(Number); const x = new Date(Date.UTC(a, m - 1 + meses, 1)); x.setUTCDate(Math.min(d, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); return x.toISOString().slice(0, 10); };

function Formulario({ g, agir, aoFechar }: { g: Goal | null; agir: Agir; aoFechar: (id?: string) => void }) {
  const quantidade = (tipo: string) => g?.targets.find((m) => m.kind === tipo)?.amount ?? 0;
  const [titulo, setTitulo] = useState(g?.title ?? '');
  const [prazo, setPrazo] = useState(g?.due ?? daquiA(6));
  const [livros, setLivros] = useState(quantidade('livros'));
  const [biblia, setBiblia] = useState(quantidade('biblia'));
  const [outras, setOutras] = useState<string[]>(g?.targets.filter((m) => m.kind === 'livre').map((m) => m.label) ?? []);
  const [aviso, setAviso] = useState('');
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const metas = [...(livros ? [{ tipo: 'livros', quantidade: livros }] : []), ...(biblia ? [{ tipo: 'biblia', quantidade: biblia }] : []), ...outras.filter((t) => t.trim()).map((t) => ({ tipo: 'livre', texto: t.trim() }))];
    if (!metas.length) return setAviso('Escolha ao menos uma meta: ela mostra se você está chegando lá.');
    const r = await agir('objetivoSalvar', { objetivo: g?.id ?? null, titulo, prazo, metas });
    if (r) aoFechar(r.objetivo);
  };
  return (
    <Gaveta titulo={g ? 'Mudar objetivo' : 'Novo objetivo'} aoFechar={() => aoFechar()}>
      <form className="novo-objetivo" onSubmit={salvar}>
        {!g && <div className="ideias" role="group" aria-label="Ideias">{IDEIAS.map((i) => <button type="button" key={i.titulo} className="chip" aria-pressed={titulo === i.titulo} onClick={() => { setTitulo(i.titulo); setPrazo(daquiA(i.meses)); setLivros(i.livros); setBiblia(i.biblia); }}>{i.titulo}</button>)}</div>}
        <label className="field"><span>Quero</span><input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Escreva com suas palavras" required maxLength={180} /></label>
        <div className="field"><span>Em quanto tempo</span>
          <div className="chips">{[1, 3, 6, 12].map((m) => <button type="button" key={m} className="chip" aria-pressed={prazo === daquiA(m)} onClick={() => setPrazo(daquiA(m))}>{m === 1 ? '1 mês' : m === 12 ? '1 ano' : `${m} meses`}</button>)}</div>
          <input type="date" aria-label="Prazo" value={prazo} min={hojeIso()} onChange={(e) => setPrazo(e.target.value)} required />
        </div>
        <h3>Para chegar lá, vou</h3>
        <div className="passo-meta"><span>Ler livros sobre o assunto</span><div><button type="button" onClick={() => setLivros(Math.max(0, livros - 1))} disabled={!livros} aria-label="Um livro a menos"><Icone nome="menos" tamanho={18} /></button><b className="num" aria-live="polite">{livros}</b><button type="button" onClick={() => setLivros(Math.min(100, livros + 1))} aria-label="Um livro a mais"><Icone nome="mais" tamanho={18} /></button></div></div>
        <div className="passo-meta"><span>Ler a Bíblia</span><select aria-label="Ler a Bíblia" value={biblia} onChange={(e) => setBiblia(Number(e.target.value))}><option value={0}>Não incluir</option><option value={7}>Todos os dias</option><option value={5}>5 dias por semana</option><option value={3}>3 dias por semana</option></select></div>
        {outras.map((t, i) => <div className="outra-meta" key={i}><input aria-label="Outra meta" value={t} maxLength={180} autoFocus={!t} placeholder="Ex.: participar de um congresso" onChange={(e) => setOutras(outras.map((x, j) => (j === i ? e.target.value : x)))} /><button type="button" className="icone" aria-label="Remover meta" onClick={() => setOutras(outras.filter((_, j) => j !== i))}><Icone nome="fecha" tamanho={18} /></button></div>)}
        {outras.length < 5 && <button type="button" className="btn-subtle" onClick={() => setOutras([...outras, ''])}><Icone nome="mais" tamanho={18} /> Outra meta</button>}
        {aviso && <p className="error" role="alert">{aviso}</p>}
        <button className="btn largo" type="submit">{g ? 'Salvar' : 'Criar objetivo'}</button>
      </form>
    </Gaveta>
  );
}
