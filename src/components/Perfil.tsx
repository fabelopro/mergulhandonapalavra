import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { AppState, Crop } from '../lib/tipos';
import { api } from '../lib/api';
import { reduzirImagem } from '../lib/imagem';
import { levelOf } from '../lib/store';
import { Helmet, Icone } from './brand';
import type { Agir } from './Livros';

const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Foto no vidro do escafandro: arrastar, zoom, trocar e remover. Salva sozinho. */
export function FotoNoEscafandro({ user, agir, tamanho = 224, level }: { user: AppState['user']; agir: Agir; tamanho?: number; level?: number }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<Crop>(user.crop ?? { x: 0, y: 0, zoom: 1, a: 1 });
  const [aviso, setAviso] = useState('');
  const atual = useRef(crop);
  const arrasto = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (user.crop) { atual.current = user.crop; setCrop(user.crop); } }, [user.photo]);

  const mudar = (novo: Crop) => {
    atual.current = novo;
    setCrop(novo);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => void agir('fotoEnquadrar', { crop: atual.current }), 700);
  };
  const mover = (dx: number, dy: number, base = atual.current) => {
    // O vidro ocupa 464 de 844 do desenho. Converte pixels da tela em sobra da foto.
    const vidro = (tamanho * 464) / 844;
    const sobraX = vidro * (base.zoom * Math.max(base.a, 1) - 1);
    const sobraY = vidro * (base.zoom * Math.max(1 / base.a, 1) - 1);
    mudar({ ...atual.current, x: sobraX > 1 ? limitar(base.x + (2 * dx) / sobraX, -1, 1) : 0, y: sobraY > 1 ? limitar(base.y + (2 * dy) / sobraY, -1, 1) : 0 });
  };
  const eventos = user.photo ? {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); arrasto.current = { px: e.clientX, py: e.clientY, x: atual.current.x, y: atual.current.y }; },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => { const a = arrasto.current; if (a) mover(e.clientX - a.px, e.clientY - a.py, { ...atual.current, x: a.x, y: a.y }); },
    onPointerUp: () => { arrasto.current = null; },
    onPointerCancel: () => { arrasto.current = null; },
    onKeyDown: (e: React.KeyboardEvent) => {
      const passo = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
      if (passo) { e.preventDefault(); mover(passo[0], passo[1]); }
    },
    tabIndex: 0, role: 'group', 'aria-label': 'Foto no vidro. Use as setas para enquadrar.',
  } : {};

  return (
    <div className="foto-escafandro">
      <div className={user.photo ? 'arrastavel' : ''} {...eventos}><Helmet name={user.name} photo={user.photo} crop={user.photo ? crop : null} size={tamanho} level={level} /></div>
      {user.photo && (
        <>
          <p className="muted">Arraste pra enquadrar no vidro.</p>
          <label className="zoom"><span>Zoom</span><input className="trilho" type="range" min={1} max={3} step={0.05} value={crop.zoom} onChange={(e) => mudar({ ...atual.current, zoom: Number(e.target.value) })} style={{ '--p': `${((crop.zoom - 1) / 2) * 100}%` } as React.CSSProperties} /><span className="num">{Math.round(crop.zoom * 100)}%</span></label>
        </>
      )}
      <div className="foto-acoes">
        <button type="button" className="btn-ghost" onClick={() => arquivo.current?.click()}><Icone nome="camera" tamanho={18} /> {user.photo ? 'Trocar foto' : 'Adicionar foto'}</button>
        {user.photo && <button type="button" className="btn-subtle perigo" onClick={() => { clearTimeout(espera.current); void agir('fotoSalvar', { foto: null }); }}><Icone nome="lixo" tamanho={18} /> Remover</button>}
      </div>
      {aviso && <p className="error" role="alert">{aviso}</p>}
      <input ref={arquivo} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const r = await reduzirImagem(f, 1400);
        setAviso(r ? '' : 'Não deu certo abrir esta imagem. Tente outra.');
        if (!r) return;
        clearTimeout(espera.current);
        const novo = { x: 0, y: 0, zoom: 1, a: limitar(r.a, 0.2, 5) };
        atual.current = novo;
        setCrop(novo);
        await agir('fotoSalvar', { foto: r.dados, crop: novo });
      }} />
    </div>
  );
}

const METAS: { tipo: 'pages' | 'minutes'; valor: number; nome: string }[] = [
  { tipo: 'pages', valor: 5, nome: '5 páginas' }, { tipo: 'pages', valor: 10, nome: '10 páginas' }, { tipo: 'pages', valor: 20, nome: '20 páginas' }, { tipo: 'pages', valor: 30, nome: '30 páginas' },
  { tipo: 'minutes', valor: 10, nome: '10 minutos' }, { tipo: 'minutes', valor: 20, nome: '20 minutos' },
];

export const EscolherMeta = ({ goal, agir }: { goal: AppState['goal']; agir: Agir }) => (
  <div className="opcoes" role="group" aria-label="Meta do dia">
    {METAS.map((m) => {
      const ativa = goal.kind === m.tipo && goal.value === m.valor;
      return <button type="button" key={m.nome} aria-pressed={ativa} onClick={() => agir('metaSalvar', { tipo: m.tipo, valor: m.valor })}>{m.nome}{ativa && <Icone nome="certo" tamanho={18} />}</button>;
    })}
  </div>
);

export function Profile({ state, demo, agir, onBack, onLogout }: { state: AppState; demo: boolean; agir: Agir; onBack: () => void; onLogout: () => void }) {
  const [salvo, setSalvo] = useState(false);
  return (
    <>
      <header className="topo"><h1 className="screen">Meu perfil</h1><button className="icone" onClick={onBack} aria-label="Fechar"><Icone nome="fecha" /></button></header>
      <FotoNoEscafandro user={state.user} agir={agir} level={levelOf(state.points)} />
      <form onSubmit={async (e) => { e.preventDefault(); setSalvo(Boolean(await agir('perfilSalvar', { nome: String(new FormData(e.currentTarget).get('nome')).trim() }))); }} onChange={() => setSalvo(false)}>
        <label className="field"><span>Nome</span><input name="nome" autoComplete="name" defaultValue={state.user.name} required maxLength={120} /></label>
        {state.user.email && <label className="field"><span>E-mail</span><input value={state.user.email} readOnly /></label>}
        {state.user.church && <label className="field"><span>Igreja</span><input value={state.user.church} readOnly /></label>}
        <button className="btn largo" type="submit">{salvo ? 'Dados salvos' : 'Salvar dados'}</button>
      </form>
      <h2 className="block">Meta do dia</h2>
      <EscolherMeta goal={state.goal} agir={agir} />
      <h2 className="block">Tema</h2>
      <div className="seg" role="group" aria-label="Tema">
        <button aria-pressed={state.theme === 'light'} onClick={() => agir('temaSalvar', { tema: 'light' })}>Claro</button>
        <button aria-pressed={state.theme === 'dark'} onClick={() => agir('temaSalvar', { tema: 'dark' })}>Escuro</button>
      </div>
      {!demo && <TrocarSenha />}
      {state.user.role !== 'aluno' && <a className="btn largo" href="/painel">Abrir o painel</a>}
      <button className="btn-ghost largo" onClick={onLogout}>Sair</button>
    </>
  );
}

function TrocarSenha() {
  const [aviso, setAviso] = useState('');
  return (
    <details className="card aula" style={{ marginTop: 24 }}>
      <summary><span>Trocar senha</span></summary>
      <form onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
          await api('conta', 'trocarSenha', Object.fromEntries(new FormData(form)));
          form.reset();
          setAviso('Senha trocada. Os outros aparelhos foram desconectados.');
        } catch (erro) {
          setAviso((erro as Error).message);
        }
      }}>
        <label className="field"><span>Senha atual</span><input name="atual" type="password" autoComplete="current-password" required /></label>
        <label className="field"><span>Nova senha</span><input name="senha" type="password" autoComplete="new-password" minLength={8} required /></label>
        {aviso && <p role="status" style={{ margin: '0 0 12px' }}>{aviso}</p>}
        <button className="btn-ghost" type="submit">Salvar senha</button>
      </form>
    </details>
  );
}
