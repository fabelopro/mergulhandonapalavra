import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { AppState, Crop } from '../lib/tipos';
import { api } from '../lib/api';
import { reduzirImagem } from '../lib/imagem';
import { baixarAgenda } from '../lib/agenda';
import { hojeIso } from '../lib/datas';
import { nivelDe } from '../lib/pontos';
import { livrosDaMeta } from '../lib/ritmo';
import { Helmet, Icone } from './brand';
import type { Agir } from './Livros';
import { Objetivos } from './Objetivos';
import { Rosca } from './Rosca';
import { Gaveta } from './Gaveta';

const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Foto no vidro do escafandro: arrastar, zoom, trocar e remover. Salva sozinho. */
export function FotoNoEscafandro({ user, agir, tamanho = 224, level }: { user: AppState['user']; agir: Agir; tamanho?: number; level?: number }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<Crop>(user.crop ?? { x: 0, y: 0, zoom: 1, a: 1 });
  const [aviso, setAviso] = useState('');
  // A foto só se move depois de tocar em Ajustar.
  const [ajustando, setAjustando] = useState(false);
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
  const eventos = user.photo && ajustando ? {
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
      <div className={user.photo && ajustando ? 'arrastavel' : ''} {...eventos}><Helmet name={user.name} photo={user.photo} crop={user.photo ? crop : null} size={tamanho} level={level} /></div>
      {user.photo && ajustando && (
        <>
          <p className="muted">Arraste pra enquadrar no vidro.</p>
          <label className="zoom"><span>Zoom</span><input className="trilho" type="range" min={1} max={3} step={0.05} value={crop.zoom} onChange={(e) => mudar({ ...atual.current, zoom: Number(e.target.value) })} style={{ '--p': `${((crop.zoom - 1) / 2) * 100}%` } as React.CSSProperties} /><span className="num">{Math.round(crop.zoom * 100)}%</span></label>
        </>
      )}
      <div className="foto-acoes">
        {user.photo && ajustando && <button type="button" className="btn" onClick={() => setAjustando(false)}>Pronto</button>}
        {user.photo && !ajustando && <button type="button" className="btn-ghost" onClick={() => setAjustando(true)}>Ajustar foto</button>}
        {(!user.photo || ajustando) && <button type="button" className="btn-ghost" onClick={() => arquivo.current?.click()}><Icone nome="camera" tamanho={18} /> {user.photo ? 'Trocar' : 'Adicionar foto'}</button>}
        {user.photo && ajustando && <button type="button" className="btn-subtle perigo" onClick={() => { clearTimeout(espera.current); setAjustando(false); void agir('fotoSalvar', { foto: null }); }}><Icone nome="lixo" tamanho={18} /> Remover</button>}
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
        if (await agir('fotoSalvar', { foto: r.dados, crop: novo })) setAjustando(true);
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
      const ativa = goal.own.kind === m.tipo && goal.own.value === m.valor;
      return <button type="button" key={m.nome} aria-pressed={ativa} onClick={() => agir('metaSalvar', { tipo: m.tipo, valor: m.valor })}>{m.nome}{ativa && <Icone nome="certo" tamanho={18} />}</button>;
    })}
  </div>
);

function Numeros({ state }: { state: AppState }) {
  if (!state.books.length) return null;
  const valores: Record<string, number> = {};
  for (const b of state.books) valores[b.status] = (valores[b.status] ?? 0) + 1;
  return (
    <section className="card numeros-meus" aria-label="Meus números">
      <Rosca valores={valores} lidas={state.books.reduce((n, b) => n + b.currentPage, 0)} paginas={state.books.reduce((n, b) => n + b.totalPages, 0)} />
      <dl className="trio">
        <div><dt>Dias de leitura</dt><dd>{new Set(state.sessions.map((s) => s.date)).size}</dd></div>
        <div><dt>Missões</dt><dd>{state.missions.length}</dd></div>
        <div><dt>Pontos</dt><dd>{state.points}</dd></div>
      </dl>
    </section>
  );
}

/** Só moderadores e master. */
function Indicar({ agir }: { agir: Agir }) {
  const [dado, setDado] = useState<{ caminho: string; total: number } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const link = dado ? location.origin + dado.caminho : '';
  const texto = `Estou lendo com o Mergulhando na Palavra e quero você comigo. Crie sua conta: ${link}`;
  return (
    <>
      <button className="btn indicar" onClick={async () => { const r = await agir('indicacao'); if (r?.caminho) setDado(r); }}><Icone nome="enviar" tamanho={20} /> Indicar o app</button>
      {dado && (
        <Gaveta titulo="Indicar o app" aoFechar={() => { setDado(null); setCopiado(false); }}>
          <p className="texto">Quem entrar pelo seu link já cai no cadastro.{dado.total > 0 && ` ${dado.total} ${dado.total === 1 ? 'pessoa já entrou' : 'pessoas já entraram'} por ele.`}</p>
          <input className="link-indicacao" readOnly value={link} aria-label="Seu link" onFocus={(e) => e.target.select()} />
          <div className="saidas">
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Enviar no WhatsApp</a>
            <button className="btn-ghost" onClick={() => navigator.clipboard.writeText(link).then(() => setCopiado(true), () => {})}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
          </div>
        </Gaveta>
      )}
    </>
  );
}

/** Quem lidera vê também os números de quem acompanha. */
function Rede({ master }: { master: boolean }) {
  const [r, setR] = useState<any>(null);
  useEffect(() => { api('painel', 'resumo').then(setR, () => {}); }, []);
  if (!r?.totais.alunos) return null;
  return (
    <section className="card numeros-meus" aria-label="Quem você acompanha">
      <h2>{master ? 'Todos os mergulhadores' : 'Meus mergulhadores'}</h2>
      <Rosca valores={r.livros} lidas={r.paginas.lidas} paginas={r.paginas.total} />
      <dl className="trio">
        <div><dt>Alunos</dt><dd>{r.totais.alunos}</dd></div>
        <div><dt>Ativos em 7 dias</dt><dd>{r.totais.ativos}</dd></div>
        <div><dt>Igrejas</dt><dd>{r.igrejas.length}</dd></div>
      </dl>
    </section>
  );
}

export function Profile({ state, demo, agir, onBack, onLogout }: { state: AppState; demo: boolean; agir: Agir; onBack: () => void; onLogout: () => void }) {
  const [salvo, setSalvo] = useState(false);
  return (
    <>
      <header className="topo"><h1 className="screen">Meu perfil</h1><button className="icone" onClick={onBack} aria-label="Fechar"><Icone nome="fecha" /></button></header>
      <div className="duas">
        <div>
      <FotoNoEscafandro user={state.user} agir={agir} level={nivelDe(state.points).n} />
      {!demo && state.user.role !== 'aluno' && <Indicar agir={agir} />}
      {!demo && <Objetivos state={state} agir={agir} />}
      <Numeros state={state} />
      {!demo && state.user.role !== 'aluno' && <Rede master={state.user.role === 'master'} />}
        </div>
        <div>
      <form onSubmit={async (e) => { e.preventDefault(); setSalvo(Boolean(await agir('perfilSalvar', { nome: String(new FormData(e.currentTarget).get('nome')).trim() }))); }} onChange={() => setSalvo(false)}>
        <label className="field"><span>Nome</span><input name="nome" autoComplete="name" defaultValue={state.user.name} required maxLength={120} /></label>
        {state.user.email && <label className="field"><span>E-mail</span><input value={state.user.email} readOnly /></label>}
        {state.user.church && <label className="field"><span>Igreja</span><input value={state.user.church} readOnly /></label>}
        <button className="btn largo" type="submit">{salvo ? 'Dados salvos' : 'Salvar dados'}</button>
      </form>
      <h2 className="block">Meta do dia</h2>
      <EscolherMeta goal={state.goal} agir={agir} />
      <MetaDoAno state={state} agir={agir} />
      {!demo && <Lembrete state={state} agir={agir} />}
      <h2 className="block">Tema</h2>
      <div className="seg" role="group" aria-label="Tema">
        <button aria-pressed={state.theme === 'light'} onClick={() => agir('temaSalvar', { tema: 'light' })}>Claro</button>
        <button aria-pressed={state.theme === 'dark'} onClick={() => agir('temaSalvar', { tema: 'dark' })}>Escuro</button>
      </div>
      {!demo && <MinhaConta state={state} agir={agir} />}
      {state.user.role !== 'aluno' && <a className="btn largo" href="/painel">Abrir o painel</a>}
      <button className="btn-ghost largo" onClick={onLogout}>Sair</button>
      <p className="privacidade"><a href="/privacidade">Privacidade</a></p>
        </div>
      </div>
    </>
  );
}

function TrocarSenha() {
  const [aviso, setAviso] = useState('');
  return (
    <details className="ajuste">
      <summary>Trocar senha</summary>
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

function MetaDoAno({ state, agir }: { state: AppState; agir: Agir }) {
  const atual = state.yearGoal;
  const ano = hojeIso().slice(0, 4);
  const lidos = livrosDaMeta(state.books, ano);
  return (
    <>
      <h2 className="block">Livros em {ano}</h2>
      <div className="chips" role="group" aria-label="Meta de livros no ano">
        {[6, 12, 24, 52].map((n) => <button type="button" key={n} className="chip" aria-pressed={atual === n} onClick={() => agir('metaAnoSalvar', { livros: atual === n ? null : n })}>{n}</button>)}
      </div>
      {atual && (
        <div className="meta-ano">
          <p><b>{lidos}</b> de {atual}</p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (lidos / atual) * 100)}%` }} /></div>
          <small>O livro conta quando você cadastra, escolhe o prazo e conclui a leitura.</small>
        </div>
      )}
    </>
  );
}

const chaveEmBytes = (chave: string) => Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function Lembrete({ state, agir }: { state: AppState; agir: Agir }) {
  const [hora, setHora] = useState(state.reminder ?? '07:00');
  const [aviso, setAviso] = useState('');
  const [indo, setIndo] = useState(false);
  const aceita = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  const ligar = async () => {
    setIndo(true);
    setAviso('');
    try {
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('As notificações estão bloqueadas para este site. Libere nas permissões do navegador.');
      const chave = await agir('lembreteChave');
      if (!chave?.chave) throw new Error('Não deu certo ligar agora. Tente de novo.');
      await navigator.serviceWorker.register('/sw.js');
      const registro = await navigator.serviceWorker.ready;
      const inscricao = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chave.chave) });
      await agir('lembreteSalvar', { hora, inscricao: inscricao.toJSON() });
    } catch (erro) {
      setAviso((erro as Error).name === 'AbortError' ? 'Este navegador não conseguiu ligar as notificações. Use o calendário.' : (erro as Error).message);
    }
    setIndo(false);
  };
  return (
    <section className="lembrete">
      <h2 className="block">Lembrete diário</h2>
      <div className="linha">
        <input type="time" aria-label="Horário do lembrete" value={hora} onChange={(e) => setHora(e.target.value)} required />
        {state.reminder && hora !== state.reminder ? <button className="btn" disabled={!hora || indo} onClick={() => agir('lembreteSalvar', { hora })}>Mudar horário</button>
          : state.reminder ? <button className="btn-ghost" onClick={() => agir('lembreteSalvar', { hora: '' })}>Desligar</button>
          : aceita && <button className="btn" disabled={!hora || indo} onClick={ligar}>Ligar</button>}
      </div>
      <p className="muted">{state.reminder ? `Todo dia às ${state.reminder}, se você ainda não tiver lido.` : aceita ? 'Só avisa se você ainda não tiver lido no dia.' : iphone ? 'No iPhone, toque em Compartilhar e em Adicionar à Tela de Início. Abra o app por lá para ligar o lembrete.' : 'Este navegador não recebe notificações.'}</p>
      {aviso && <p className="error" role="alert">{aviso}</p>}
      {!state.reminder && hora && <button className="btn-subtle" onClick={() => baixarAgenda({ titulo: 'Mergulho do dia', inicio: `${hojeIso()}T${hora}`, descricao: `${location.origin}/app`, diario: true })}>Usar o calendário do aparelho</button>}
    </section>
  );
}

function baixarDados(state: AppState) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'meus-dados-mergulhando.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function MinhaConta({ state, agir }: { state: AppState; agir: Agir }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState('');
  const conta = async (acao: string, dados: Record<string, unknown>, certo: string) => {
    try { await api('conta', acao, dados); setAviso(certo); return true; } catch (erro) { setAviso((erro as Error).message); return false; }
  };
  return (
    <section>
      <h2 className="block">Conta</h2>
      {state.mail.on && !state.mail.verified && <div className="ajuste solto"><span>E-mail ainda não confirmado</span><button className="btn-subtle" onClick={() => conta('confirmacaoReenviar', {}, `Enviamos o link para ${state.user.email}.`)}>Enviar link</button></div>}
      <TrocarSenha />
      {state.mail.on && state.user.role !== 'master' && (
        <details className="ajuste"><summary>Trocar e-mail</summary>
          <form onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget; const d = Object.fromEntries(new FormData(form)); if (await conta('emailTrocar', d, `Abra o link enviado para ${d.email}. Até lá, vale o e-mail atual.`)) form.reset(); }}>
            <label className="field"><span>Novo e-mail</span><input name="email" type="email" autoComplete="email" required /></label>
            <label className="field"><span>Sua senha</span><input name="atual" type="password" autoComplete="current-password" required /></label>
            <button className="btn-ghost" type="submit">Enviar link</button>
          </form>
        </details>
      )}
      <button className="ajuste solto" onClick={() => baixarDados(state)}>Baixar meus dados</button>
      {state.user.role === 'master' && (
        <>
          <button className="ajuste solto" onClick={() => arquivo.current?.click()}>Importar meus dados do Muse</button>
          <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            let pacote;
            try { pacote = JSON.parse(await f.text()); } catch { return setAviso('Este arquivo não é a exportação do Muse.'); }
            const r = await agir('importarMuse', { pacote });
            if (r) setAviso(`Importado: ${r.livros} ${r.livros === 1 ? 'livro' : 'livros'}, ${r.notas} ${r.notas === 1 ? 'anotação nova' : 'anotações novas'} e ${r.missoes} ${r.missoes === 1 ? 'missão nova' : 'missões novas'}.`);
          }} />
        </>
      )}
      {state.user.role === 'aluno' && (
        <details className="ajuste perigoso"><summary>Excluir minha conta</summary>
          <form onSubmit={async (e) => { e.preventDefault(); if (confirm('Excluir sua conta e tudo o que é seu? Não tem volta.') && (await conta('contaExcluir', Object.fromEntries(new FormData(e.currentTarget)), ''))) { try { localStorage.removeItem('mergulhando-nome'); } catch { /* sem armazenamento */ } location.replace('/'); } }}>
            <p className="muted">Apaga livros, anotações, reflexões, pontos e o que você escreveu nas turmas.</p>
            <label className="field"><span>Sua senha</span><input name="atual" type="password" autoComplete="current-password" required /></label>
            <button className="btn vermelho" type="submit">Excluir conta</button>
          </form>
        </details>
      )}
      {aviso && <p className="retorno" role="status">{aviso}</p>}
    </section>
  );
}
