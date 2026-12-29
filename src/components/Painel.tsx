import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import '../styles/app.css';
import '../styles/painel.css';
import { api, aplicarTema, temaSalvo } from '../lib/api';
import { formatarDia, formatarHora, hojeIso } from '../lib/datas';
import { FORMATOS_DE_EVENTO, TIPOS_COM_DATA } from '../lib/eventos';
import { reduzirImagem } from '../lib/imagem';
import { Helmet, Icone } from './brand';
import { Rosca } from './Rosca';
import { TrocarVista, useVista, type Vista } from './Vista';
import { TIPOS_DE_CLUBE, capaDoTipo } from '../lib/clubes';
import { SUGESTOES_DE_CLUBE } from '../lib/sugestoes';

type Papel = 'master' | 'moderador';
interface Igreja { id: number; nome: string; cidade: string; uf: string; ativa: number; perfil: string | null }
interface Base { usuario: { nome: string; papel: Papel }; igrejas: Igreja[] }
type Secao = 'visao' | 'pessoas' | 'igrejas' | 'inicio' | 'clubes' | 'eventos' | 'mensagens';
type Avisar = (texto: string) => void;

const painel = <T = any,>(acao: string, dados?: Record<string, unknown>) => api<T>('painel', acao, dados);
const numero = (n: number) => n.toLocaleString('pt-BR');
const lugar = (i: { igreja?: string | null; igrejaNome?: string | null; cidade?: string | null }) => {
  const nome = i.igrejaNome ?? i.igreja;
  return nome ? `${nome} · ${i.cidade}` : null;
};
const SITUACAO: Record<string, string> = { draft: 'Rascunho', open: 'Aberto', closed: 'Encerrado', archived: 'Arquivado' };
const CARGO: Record<string, string> = { lider: 'Líder de ministério', secretaria: 'Secretaria' };
const STATUS_LIVRO: Record<string, string> = { na_fila: 'Na fila', em_jornada: 'Em jornada', concluido: 'Concluído', pausado: 'Pausado', abandonado: 'Abandonado' };

/** Busca com recarga. Ignora resposta velha quando o filtro muda no meio. */
function useDados<T>(acao: string, dados: Record<string, unknown> = {}) {
  const [valor, setValor] = useState<T | null>(null);
  const [erro, setErro] = useState('');
  const [vez, setVez] = useState(0);
  const chave = JSON.stringify(dados);
  useEffect(() => {
    let atual = true;
    setErro('');
    painel<T>(acao, JSON.parse(chave)).then((v) => atual && setValor(v), (e) => atual && setErro(e.message));
    return () => { atual = false; };
  }, [acao, chave, vez]);
  return { valor, erro, recarregar: () => setVez((v) => v + 1) };
}

export default function Painel() {
  const [base, setBase] = useState<Base | null>(null);
  const [erro, setErro] = useState('');
  const [secao, setSecao] = useState<Secao>('visao');
  const [aviso, setAviso] = useState('');
  const carregar = () => painel<Base>('inicio').then(setBase, (e) => (e.status === 401 || e.status === 403 ? location.replace('/entrar') : setErro(e.message)));
  useEffect(() => {
    aplicarTema(temaSalvo());
    const pedido = new URLSearchParams(location.search);
    if (pedido.has('clube')) setSecao('clubes');
    else if (['eventos', 'inicio'].includes(pedido.get('secao') ?? '')) setSecao(pedido.get('secao') as Secao);
    void carregar();
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const relogio = setTimeout(() => setAviso(''), 5000);
    return () => clearTimeout(relogio);
  }, [aviso]);
  if (erro) return <main className="login"><p role="alert">{erro}</p><button className="btn" onClick={() => location.reload()}>Tentar de novo</button></main>;
  if (!base) return <main className="painel-corpo" aria-busy="true" />;

  const master = base.usuario.papel === 'master';
  const secoes: [Secao, string][] = [['visao', 'Visão geral'], ['pessoas', master ? 'Pessoas' : 'Alunos'], ...(master ? [['igrejas', 'Igrejas'] as [Secao, string]] : []), ['clubes', 'Clubes'], ['eventos', 'Eventos'], ...(master ? [['inicio', 'Início do app'] as [Secao, string], ['mensagens', 'Mensagens'] as [Secao, string]] : [])];
  const comum = { base, master, avisar: setAviso };
  return (
    <div className="painel">
      <header className="painel-topo">
        <strong>Mergulhando</strong>
        <nav aria-label="Painel">
          {secoes.map(([id, nome]) => <button key={id} aria-current={secao === id ? 'page' : undefined} onClick={() => setSecao(id)}>{nome}</button>)}
        </nav>
        <a href="/app">Meu app</a>
      </header>
      <main className="painel-corpo">
        {secao === 'visao' && <Visao {...comum} />}
        {secao === 'pessoas' && <Pessoas {...comum} />}
        {secao === 'igrejas' && <Igrejas {...comum} recarregar={carregar} />}
        {secao === 'clubes' && <Clubes {...comum} />}
        {secao === 'eventos' && <Eventos {...comum} />}
        {secao === 'inicio' && <InicioDoApp {...comum} />}
        {secao === 'mensagens' && <Mensagens {...comum} />}
      </main>
      {aviso && <p className="toast" role="status">{aviso}</p>}
    </div>
  );
}

interface Comum { base: Base; master: boolean; avisar: Avisar }

// ---- Peças ----

function Folha({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="folha" onClose={aoFechar} aria-label={titulo}>
      <div className="folha-topo"><h2>{titulo}</h2><button className="btn-subtle" onClick={() => ref.current?.close()}>Fechar</button></div>
      {children}
    </dialog>
  );
}

function Formulario({ enviar, botao = 'Salvar', children }: { enviar: (dados: Record<string, any>, form: HTMLFormElement) => Promise<void>; botao?: string; children: ReactNode }) {
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setErro('');
    setEnviando(true);
    try {
      await enviar(Object.fromEntries(new FormData(form)), form);
    } catch (falha) {
      setErro((falha as Error).message);
    }
    setEnviando(false);
  };
  return (
    <form onSubmit={onSubmit}>
      {children}
      {erro && <p className="error" role="alert">{erro}</p>}
      <button className="btn" type="submit" disabled={enviando}>{botao}</button>
    </form>
  );
}

const Campo = ({ rotulo, ...props }: { rotulo: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="field"><span>{rotulo}</span><input {...props} /></label>;

const Escolha = ({ rotulo, opcoes, ...props }: { rotulo: string; opcoes: [string | number, string][] } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <label className="field"><span>{rotulo}</span><select {...props}>{opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
);

const opcoesDeIgreja = (base: Base, vazio?: string): [string | number, string][] => [...(vazio ? [['', vazio] as [string, string]] : []), ...base.igrejas.map((i): [number, string] => [i.id, `${i.cidade}/${i.uf} · ${i.nome}`])];

const FiltroIgreja = ({ base, valor, mudar, extra }: { base: Base; valor: string; mudar: (v: string) => void; extra?: [string, string] }) =>
  base.igrejas.length > 1 || extra ? (
    <select aria-label="Igreja" value={valor} onChange={(e) => mudar(e.target.value)}>
      <option value="">{base.usuario.papel === 'master' ? 'Todas as igrejas' : 'Toda a minha região'}</option>
      {opcoesDeIgreja(base).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      {extra && <option value={extra[0]}>{extra[1]}</option>}
    </select>
  ) : null;

const Estado = ({ erro, vazio }: { erro?: string; vazio?: string }) => <p className="painel-vazio" role={erro ? 'alert' : undefined}>{erro || vazio}</p>;

interface Item { id: number | string; nome: string; detalhe: string; lado?: string; marca?: ReactNode; preso?: boolean }

/** Coleção do painel: cartões em grade, com lista como opção. */
function Colecao({ itens, vista, abrir }: { itens: Item[]; vista: Vista; abrir: (id: any) => void }) {
  return (
    <ul className={vista === 'grade' ? 'cartoes' : 'lista clicavel'}>{itens.map((i) => (
      <li key={i.id}><button disabled={i.preso} onClick={() => abrir(i.id)}>
        {vista === 'grade' && i.marca}
        <span>{i.nome}<small>{i.detalhe}</small></span>
        {i.lado && <span className="direita">{i.lado}</span>}
      </button></li>
    ))}</ul>
  );
}

const Titulo = ({ nome, vista, mudar, children }: { nome: string; vista?: Vista; mudar?: (v: Vista) => void; children?: ReactNode }) => (
  <div className="painel-titulo"><h1>{nome}</h1><div>{vista && mudar && <TrocarVista vista={vista} mudar={mudar} />}{children}</div></div>
);

async function copiar(texto: string, avisar: Avisar) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar('Link copiado.');
  } catch {
    avisar('Selecione o link e copie.');
  }
}

/** Número no formato do wa.me. Sem DDI, assume Brasil. */
const paraWhats = (telefone?: string | null) => {
  const n = (telefone ?? '').replace(/\D/g, '');
  return n.length === 10 || n.length === 11 ? `55${n}` : n.length >= 12 ? n : '';
};

function Link({ caminho, texto, telefone, avisar }: { caminho: string; texto: string; telefone?: string | null; avisar: Avisar }) {
  const link = location.origin + caminho;
  return (
    <div className="link-gerado">
      <input readOnly value={link} aria-label="Link" onFocus={(e) => e.target.select()} />
      <div>
        <button type="button" className="btn-ghost" onClick={() => copiar(link, avisar)}>Copiar</button>
        <a className="btn-ghost" href={`https://wa.me/${paraWhats(telefone)}?text=${encodeURIComponent(`${texto} ${link}`)}`} target="_blank" rel="noopener noreferrer">Enviar no WhatsApp</a>
      </div>
    </div>
  );
}

// ---- Visão geral ----

function Visao({ base, master }: Comum) {
  const [igreja, setIgreja] = useState('');
  const { valor, erro } = useDados<any>('resumo', { igreja });
  if (erro) return <Estado erro={erro} />;
  if (!valor) return <div aria-busy="true" />;
  const t = valor.totais;
  const parte = t.alunos ? Math.round((t.ativos / t.alunos) * 100) : 0;
  return (
    <>
      <div className="painel-titulo"><h1>Visão geral</h1><FiltroIgreja base={base} valor={igreja} mudar={setIgreja} /></div>
      {master && base.igrejas.length === 0 && <Estado vazio="Comece cadastrando a primeira igreja em Igrejas. Depois, crie os moderadores em Pessoas." />}
      <section className="numeros" aria-label="Números">
        <div className="principal"><strong>{numero(t.ativos)}</strong><span>de {numero(t.alunos)} alunos ativos em 7 dias ({parte}%)</span></div>
        <dl>
          {([['Novos alunos', t.novos], ['Páginas lidas', t.paginas], ['Missões feitas', t.missoes], ['Livros concluídos', t.livros]] as [string, number][]).map(([nome, n]) => <div key={nome}><dt>{nome}</dt><dd>{numero(n)}</dd></div>)}
          <p>Últimos 30 dias</p>
        </dl>
      </section>
      <div className="painel-dupla">
        <GraficoDiario serie={valor.serie} />
        {Object.keys(valor.livros).length > 0 && <section><h2>Livros nas estantes</h2><Rosca valores={valor.livros} lidas={valor.paginas.lidas} paginas={valor.paginas.total} /></section>}
      </div>
      <div className="painel-dupla">
        <section>
          <h2>Por igreja</h2>
          {valor.igrejas.length === 0 ? <Estado vazio="Nenhuma igreja ainda." /> : (
            <div className="rolagem"><table>
              <thead><tr><th>Igreja</th><th className="n">Alunos</th><th className="n">Ativos 7 dias</th><th className="n">Páginas 30 dias</th></tr></thead>
              <tbody>{valor.igrejas.map((i: any) => <tr key={i.id}><td>{i.nome}<small>{i.cidade}/{i.uf}</small></td><td className="n">{i.alunos}</td><td className="n">{i.ativos}</td><td className="n">{numero(i.paginas)}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
        <section>
          <h2>Há mais de 14 dias sem atividade</h2>
          {valor.parados.length === 0 ? <Estado vazio="Ninguém parado." /> : (
            <ul className="lista">{valor.parados.map((p: any) => (
              <li key={p.id}>
                <span>{p.nome}<small>{[lugar(p), p.ultima ? `última em ${formatarDia(p.ultima, { day: 'numeric', month: 'short' })}` : 'ainda não começou'].filter(Boolean).join(' · ')}</small></span>
                {paraWhats(p.telefone) && <a className="btn-ghost" href={`https://wa.me/${paraWhats(p.telefone)}`} target="_blank" rel="noopener noreferrer">Chamar</a>}
              </li>
            ))}</ul>
          )}
        </section>
      </div>
      {valor.cursos.length > 0 && (
        <section>
          <h2>Cursos</h2>
          <ul className="lista">{valor.cursos.map((c: any) => <li key={c.id}><span>{c.titulo}<small>{c.inscritos} {c.inscritos === 1 ? 'inscrito' : 'inscritos'}</small></span><span className="progresso"><span className="bar"><i style={{ width: `${c.progresso}%` }} /></span>{c.progresso}%</span></li>)}</ul>
        </section>
      )}
    </>
  );
}

function GraficoDiario({ serie }: { serie: { dia: string; total: number }[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const maximo = Math.max(...serie.map((s) => s.total));
  const topo = Math.max(4, Math.ceil(maximo / 4) * 4);
  const curto = (dia: string) => formatarDia(dia, { day: 'numeric', month: 'short' });
  const ponto = foco === null ? null : serie[foco];
  return (
    <section className="grafico">
      <h2>Alunos ativos por dia</h2>
      <p className="leitura" aria-live="polite">{ponto ? <><strong>{ponto.total}</strong> em {curto(ponto.dia)}</> : maximo ? <>Maior dia: <strong>{maximo}</strong></> : 'Sem atividade nos últimos 30 dias.'}</p>
      <div className="plot" onMouseLeave={() => setFoco(null)}>
        <span className="grade" style={{ bottom: '100%' }}>{topo}</span>
        <span className="grade" style={{ bottom: '50%' }}>{topo / 2}</span>
        {serie.map((s, i) => (
          <button key={s.dia} aria-label={`${curto(s.dia)}: ${s.total}`} onMouseEnter={() => setFoco(i)} onFocus={() => setFoco(i)} onBlur={() => setFoco(null)}>
            <i style={{ height: `${(s.total / topo) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="eixo"><span>{curto(serie[0].dia)}</span><span>{curto(serie[15].dia)}</span><span>hoje</span></div>
      <details><summary>Ver em tabela</summary><div className="rolagem"><table><thead><tr><th>Dia</th><th className="n">Ativos</th></tr></thead><tbody>{[...serie].reverse().map((s) => <tr key={s.dia}><td>{curto(s.dia)}</td><td className="n">{s.total}</td></tr>)}</tbody></table></div></details>
    </section>
  );
}

// ---- Pessoas ----

function Pessoas({ base, master, avisar }: Comum) {
  const [vista, setVista] = useVista('painel-pessoas');
  const [papel, setPapel] = useState<'aluno' | 'moderador'>('aluno');
  const [igreja, setIgreja] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('');
  const [pagina, setPagina] = useState(0);
  const [aberta, setAberta] = useState<number | 'nova' | null>(null);
  useEffect(() => {
    const relogio = setTimeout(() => { setFiltro(busca); setPagina(0); }, 300);
    return () => clearTimeout(relogio);
  }, [busca]);
  const { valor, erro, recarregar } = useDados<{ total: number; pessoas: any[] }>('pessoas', { papel, igreja, busca: filtro, pagina });
  const mudar = (f: () => void) => { f(); setPagina(0); };
  return (
    <>
      <Titulo nome={master ? 'Pessoas' : 'Alunos'} vista={vista} mudar={setVista}><button className="btn" onClick={() => setAberta('nova')} disabled={!base.igrejas.length}>Adicionar</button></Titulo>
      {!base.igrejas.length && <Estado vazio={master ? 'Cadastre a primeira igreja antes de adicionar pessoas.' : 'Sua região ainda não tem igrejas. Fale com o master.'} />}
      <div className="filtros">
        {master && <div className="seg" role="group" aria-label="Perfil"><button aria-pressed={papel === 'aluno'} onClick={() => mudar(() => setPapel('aluno'))}>Alunos</button><button aria-pressed={papel === 'moderador'} onClick={() => mudar(() => setPapel('moderador'))}>Moderadores</button></div>}
        <input type="search" aria-label="Buscar por nome ou e-mail" placeholder="Nome ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <FiltroIgreja base={base} valor={igreja} mudar={(v) => mudar(() => setIgreja(v))} extra={master && papel === 'aluno' ? ['0', 'Sem igreja'] : undefined} />
      </div>
      {erro && <Estado erro={erro} />}
      {valor?.pessoas.length === 0 && <Estado vazio="Ninguém por aqui com esse filtro." />}
      {valor && valor.pessoas.length > 0 && (
        <>
          <Colecao vista={vista} abrir={setAberta} itens={valor.pessoas.map((p) => ({
            id: p.id,
            nome: p.nome,
            marca: <Helmet name={p.nome} photo={null} size={58} />,
            detalhe: papel === 'moderador' ? [CARGO[p.cargo], p.regiao].filter(Boolean).join(' · ') : (lugar(p) ?? 'Sem igreja'),
            lado: !p.ativo ? 'Desativado' : p.pendente ? 'Convite enviado' : p.visto ? `Visto em ${formatarDia(p.visto, { day: 'numeric', month: 'short' })}` : '',
          }))} />
          <div className="paginas">
            <span>{numero(valor.total)} {valor.total === 1 ? 'pessoa' : 'pessoas'}</span>
            {valor.total > 50 && <><button className="btn-ghost" disabled={!pagina} onClick={() => setPagina(pagina - 1)}>Anteriores</button><button className="btn-ghost" disabled={(pagina + 1) * 50 >= valor.total} onClick={() => setPagina(pagina + 1)}>Próximas</button></>}
          </div>
        </>
      )}
      {aberta !== null && <Pessoa key={aberta} id={aberta} papelInicial={papel} base={base} master={master} avisar={avisar} aoMudar={recarregar} aoFechar={() => setAberta(null)} />}
    </>
  );
}

function Pessoa({ id, papelInicial, base, master, avisar, aoMudar, aoFechar }: Comum & { id: number | 'nova'; papelInicial: 'aluno' | 'moderador'; aoMudar: () => void; aoFechar: () => void }) {
  const nova = id === 'nova';
  const [p, setP] = useState<any>(nova ? { papel: papelInicial, regiao: [], ativo: true } : null);
  const [erro, setErro] = useState('');
  const [link, setLink] = useState('');
  const [papel, setPapel] = useState(papelInicial);
  useEffect(() => { if (!nova) painel('pessoa', { id }).then((v) => { setP(v); setPapel(v.papel); }, (e) => setErro(e.message)); }, []);
  const convite = 'Seu acesso ao Mergulhando na Palavra. Crie sua senha neste link:';
  return (
    <Folha titulo={nova ? 'Adicionar pessoa' : (p?.nome ?? 'Pessoa')} aoFechar={aoFechar}>
      {erro && <Estado erro={erro} />}
      {link ? (
        <><p>{nova ? 'Conta criada.' : 'Link pronto.'} Envie para {p.nome}. Vale por 3 dias e só pode ser usado uma vez.</p><Link caminho={link} texto={convite} telefone={p.telefone} avisar={avisar} /></>
      ) : p && (
        <>
          {!nova && (
            <section className="resumo-pessoa">
              <p>{p.email}</p>
              <dl>
                <div><dt>Dias ativos em 30</dt><dd>{p.atividade.dias}</dd></div>
                <div><dt>Pontos</dt><dd>{p.pontos}</dd></div>
                <div><dt>Última atividade</dt><dd>{p.atividade.ultima ? formatarDia(p.atividade.ultima, { day: 'numeric', month: 'short' }) : 'Nenhuma'}</dd></div>
              </dl>
              {p.livros.length > 0 && <><h3>Livros</h3><ul>{p.livros.map((l: any, i: number) => <li key={i}>{l.titulo}<span>{STATUS_LIVRO[l.status]} · {l.pagina}/{l.paginas}</span></li>)}</ul></>}
              {p.cursos.length > 0 && <><h3>Cursos</h3><ul>{p.cursos.map((c: any, i: number) => <li key={i}>{c.titulo}<span>{c.feitas}/{c.aulas}</span></li>)}</ul></>}
              {p.clubes.length > 0 && <><h3>Clubes</h3><p>{p.clubes.join(', ')}</p></>}
            </section>
          )}
          <Formulario botao={nova ? 'Criar e gerar link' : 'Salvar'} enviar={async (dados, form) => {
            const regiao = new FormData(form).getAll('regiao').map(Number);
            const r = await painel('pessoaSalvar', { ...dados, id: nova ? null : id, papel, regiao, ativo: nova || dados.ativo === 'on' });
            aoMudar();
            if (r.link) { setP({ ...p, nome: dados.nome, telefone: dados.telefone }); setLink(r.link); } else { avisar('Salvo.'); aoFechar(); }
          }}>
            {master && <Escolha rotulo="Perfil" value={papel} onChange={(e) => setPapel(e.target.value as 'aluno')} opcoes={[['aluno', 'Aluno'], ['moderador', 'Moderador']]} />}
            <Campo rotulo="Nome" name="nome" defaultValue={p.nome} required maxLength={120} />
            {nova && <Campo rotulo="E-mail" name="email" type="email" required />}
            <Campo rotulo="WhatsApp" name="telefone" type="tel" defaultValue={p.telefone} maxLength={32} />
            {papel === 'moderador' && <Escolha rotulo="Função" name="cargo" defaultValue={p.cargo ?? 'lider'} opcoes={Object.entries(CARGO)} />}
            <Escolha rotulo="Igreja" name="igreja" defaultValue={p.igreja ?? (master ? '' : base.igrejas[0]?.id)} opcoes={opcoesDeIgreja(base, master ? 'Sem igreja' : undefined)} />
            {papel === 'moderador' && <fieldset><legend>Região que ele acompanha</legend>{base.igrejas.map((i) => <label className="check" key={i.id}><input type="checkbox" name="regiao" value={i.id} defaultChecked={p.regiao.includes(i.id)} /><span>{i.cidade}/{i.uf} · {i.nome}</span></label>)}</fieldset>}
            {!nova && <label className="check"><input type="checkbox" name="ativo" defaultChecked={p.ativo} /><span>Conta ativa. Desmarcar tira o acesso na hora, sem apagar nada.</span></label>}
          </Formulario>
          {!nova && p.ativo && <button className="btn-subtle" onClick={() => painel('pessoaLink', { id }).then((r) => setLink(r.link), (e) => setErro(e.message))}>Gerar link para nova senha</button>}
        </>
      )}
    </Folha>
  );
}

// ---- Igrejas ----

function Igrejas({ base, avisar, recarregar }: Comum & { recarregar: () => Promise<void> }) {
  const [vista, setVista] = useVista('painel-igrejas');
  const [aberta, setAberta] = useState<Partial<Igreja> | null>(null);
  return (
    <>
      <Titulo nome="Igrejas" vista={base.igrejas.length ? vista : undefined} mudar={setVista}><button className="btn" onClick={() => setAberta({})}>Adicionar</button></Titulo>
      {base.igrejas.length === 0 ? <Estado vazio="Cadastre cada igreja com a cidade. É por ela que alunos e moderadores são organizados." /> : (
        <Colecao vista={vista} abrir={(id) => setAberta(base.igrejas.find((i) => i.id === id)!)} itens={base.igrejas.map((i) => ({ id: i.id, nome: `${i.cidade}/${i.uf}`, detalhe: i.nome, lado: i.ativa ? '' : 'Fora do cadastro' }))} />
      )}
      {aberta && (
        <Folha titulo={aberta.id ? 'Editar igreja' : 'Adicionar igreja'} aoFechar={() => setAberta(null)}>
          <Formulario enviar={async (d) => { await painel('igrejaSalvar', { ...d, id: aberta.id ?? null, ativa: !aberta.id || d.ativa === 'on' }); await recarregar(); avisar('Salvo.'); setAberta(null); }}>
            <Campo rotulo="Nome" name="nome" defaultValue={aberta.nome ?? 'Bola de Neve'} required maxLength={120} />
            <Campo rotulo="Cidade" name="cidade" defaultValue={aberta.cidade} required maxLength={120} />
            <Campo rotulo="UF" name="uf" defaultValue={aberta.uf ?? 'SP'} required maxLength={2} />
            <Campo rotulo="Perfil nas redes (opcional)" name="perfil" type="url" placeholder="https://instagram.com/" defaultValue={aberta.perfil ?? ''} maxLength={500} />
            {aberta.id && <label className="check"><input type="checkbox" name="ativa" defaultChecked={Boolean(aberta.ativa)} /><span>Aparece para novos alunos no cadastro</span></label>}
          </Formulario>
        </Folha>
      )}
    </>
  );
}

// ---- Cursos e clubes ----

const FORMATOS: [string, string][] = [['', 'Não definido'], ['online', 'Online'], ['presencial', 'Presencial'], ['hibrido', 'Híbrido']];

const contar = (n: number, vagas: number | null, um: string, varios: string) => (vagas ? `${n}/${vagas} ${varios}` : `${n} ${n === 1 ? um : varios}`);
const comoItem = (i: any, nome: string, ...detalhes: (string | null)[]): Item => ({ id: i.id, nome, detalhe: [...detalhes, lugar(i) ?? 'Todas as igrejas'].filter(Boolean).join(' · '), lado: i.editavel ? SITUACAO[i.status] : 'Criado pelo master', preso: !i.editavel });

function Curso({ id, base, master, avisar, trocar, aoMudar }: Comum & { id: number | 'novo'; trocar: (id: number | null) => void; aoMudar: () => void }) {
  const novo = id === 'novo';
  const [c, setC] = useState<any>(novo ? { status: 'draft', capa: null, aulas: [], inscritos: [] } : null);
  const [erro, setErro] = useState('');
  const [aula, setAula] = useState<any>(null);
  const abrir = () => painel('curso', { id }).then(setC, (e) => setErro(e.message));
  useEffect(() => { if (!novo) void abrir(); }, []);
  return (
    <Folha titulo={novo ? 'Criar curso' : (c?.titulo ?? 'Curso')} aoFechar={() => trocar(null)}>
      {erro && <Estado erro={erro} />}
      {c && (
        <>
          {!novo && (
            <section className="aulas">
              <h3>Aulas</h3>
              {c.aulas.length === 0 && <p className="muted">Adicione a primeira aula e depois abra o curso para inscrições.</p>}
              <ol>{c.aulas.map((a: any) => <li key={a.id}><button onClick={() => setAula(a)}>{a.titulo}</button></li>)}</ol>
              {aula ? (
                <div className="aula-form" key={aula.id ?? 'nova'}>
                  <Formulario botao="Salvar aula" enviar={async (d) => { await painel('aulaSalvar', { ...d, id: aula.id ?? null, curso: id }); setAula(null); await abrir(); aoMudar(); avisar('Aula salva.'); }}>
                    <Campo rotulo="Título da aula" name="titulo" defaultValue={aula.titulo} required maxLength={180} />
                    <label className="field"><span>Conteúdo</span><textarea name="texto" rows={7} defaultValue={aula.texto ?? ''} /></label>
                    <Campo rotulo="Link do vídeo (opcional)" name="video" type="url" placeholder="https://" defaultValue={aula.video ?? ''} />
                  </Formulario>
                  <button className="btn-subtle" onClick={() => setAula(null)}>Cancelar</button>
                  {aula.id && <button className="btn-subtle perigo" onClick={async () => {
                    if (!confirm(`Excluir a aula "${aula.titulo}"? O progresso dos alunos nela também será apagado.`)) return;
                    try { await painel('aulaExcluir', { id: aula.id, curso: id }); setAula(null); await abrir(); aoMudar(); } catch (e) { setErro((e as Error).message); }
                  }}>Excluir aula</button>}
                </div>
              ) : <button className="btn-ghost" onClick={() => setAula({})}>Adicionar aula</button>}
            </section>
          )}
          <h3>{novo ? '' : 'Dados do curso'}</h3>
          <Formulario botao={novo ? 'Criar curso' : 'Salvar curso'} enviar={async (d) => { const r = await painel('cursoSalvar', { ...d, capa: c.capa, id: novo ? null : id }); aoMudar(); avisar('Salvo.'); if (novo) trocar(r.id); else await abrir(); }}>
            <Campo rotulo="Título" name="titulo" defaultValue={c.titulo} required maxLength={180} />
            <CampoImagem rotulo="Capa (opcional)" dica="Deitada, de preferência 1600 × 900." valor={c.capa} mudar={(capa) => setC({ ...c, capa })} />
            <label className="field"><span>Descrição</span><textarea name="descricao" rows={4} defaultValue={c.descricao} /></label>
            <Escolha rotulo="Para qual igreja" name="igreja" defaultValue={c.igreja ?? ''} opcoes={opcoesDeIgreja(base, master ? 'Todas as igrejas' : 'Escolha')} required={!master} />
            <div className="lado">
              <Escolha rotulo="Formato" name="formato" defaultValue={c.formato ?? ''} opcoes={FORMATOS} />
              <Campo rotulo="Início" name="inicio" type="date" defaultValue={c.inicio} />
              <Campo rotulo="Vagas" name="vagas" type="number" min={1} defaultValue={c.vagas ?? ''} placeholder="Sem limite" />
            </div>
            <Escolha rotulo="Situação" name="status" defaultValue={c.status} opcoes={[['draft', 'Rascunho (alunos não veem)'], ['open', 'Aberto para inscrições'], ['closed', 'Encerrado para novos'], ['archived', 'Arquivado']]} />
          </Formulario>
          {c.inscritos.length > 0 && <section className="resumo-pessoa"><h3>Inscritos</h3><ul>{c.inscritos.map((p: any) => <li key={p.id}>{p.nome}<span>{p.feitas}/{c.aulas.length}</span></li>)}</ul></section>}
        </>
      )}
    </Folha>
  );
}

function Clubes(comum: Comum) {
  const [vista, setVista] = useVista('painel-clubes');
  // /painel?clube=celula, vindo do app, abre a sugestão já preenchida.
  const [sugestao, setSugestao] = useState(() => SUGESTOES_DE_CLUBE.find((s) => s.id === new URLSearchParams(location.search).get('clube')));
  const [aberto, setAberto] = useState<number | 'novo' | null>(sugestao ? 'novo' : null);
  const { valor, erro, recarregar } = useDados<any[]>('clubes');
  useEffect(() => { if (location.search) history.replaceState(null, '', '/painel'); }, []);
  const criar = (s?: (typeof SUGESTOES_DE_CLUBE)[number]) => { setSugestao(s); setAberto('novo'); };
  const restantes = SUGESTOES_DE_CLUBE.filter((s) => !valor?.some((c) => c.nome === s.nome));
  return (
    <>
      <Titulo nome="Clubes" vista={valor?.length ? vista : undefined} mudar={setVista}><button className="btn" onClick={() => criar()}>Criar clube</button></Titulo>
      {erro && <Estado erro={erro} />}
      {valor?.length === 0 && <Estado vazio="Nenhum clube ainda." />}
      {valor && valor.length > 0 && <Colecao vista={vista} abrir={setAberto} itens={valor.map((c) => comoItem(c, c.nome, c.livro, contar(c.membros, c.vagas, 'membro', 'membros')))} />}
      {valor && restantes.length > 0 && (
        <section className="sugestoes"><h2>Sugestões</h2>{restantes.map((s) => <button key={s.id} className="btn-ghost" onClick={() => criar(s)}>{s.nome}<small>{s.resumo}</small></button>)}</section>
      )}
      {aberto !== null && <Clube key={aberto} {...comum} id={aberto} sugestao={sugestao} trocar={setAberto} aoMudar={recarregar} />}
    </>
  );
}

function Clube({ id, sugestao, base, master, avisar, trocar, aoMudar }: Comum & { id: number | 'novo'; sugestao?: object; trocar: (id: number | null) => void; aoMudar: () => void }) {
  const novo = id === 'novo';
  const [c, setC] = useState<any>(novo ? { ...sugestao, tipo: (sugestao as { id?: string } | undefined)?.id ?? null, capa: null, status: 'open', aberto: true, membros: [], encontros: [] } : null);
  const [erro, setErro] = useState('');
  const abrir = () => painel('clube', { id }).then(setC, (e) => setErro(e.message));
  useEffect(() => { if (!novo) void abrir(); }, []);
  const agir = async (acao: string, dados = {}) => { setErro(''); try { await painel(acao, { id, ...dados }); await abrir(); aoMudar(); } catch (e) { setErro((e as Error).message); } };
  return (
    <Folha titulo={novo ? 'Criar clube' : (c?.nome ?? 'Clube')} aoFechar={() => trocar(null)}>
      {erro && <Estado erro={erro} />}
      {c && (
        <>
          {!novo && c.status === 'open' && (
            <section><h3>Convite da turma</h3><Link caminho={`/convite/${c.codigo}`} texto={`Entre na turma ${c.nome} do Mergulhando na Palavra:`} avisar={avisar} />
              <button className="btn-subtle" onClick={() => confirm('Gerar um convite novo? O link atual deixa de funcionar.') && agir('clubeNovoCodigo')}>Trocar convite</button></section>
          )}
          {!novo && <Encontros clube={id} itens={c.encontros} agir={agir} />}
          {!novo && <ConversaDoClube clube={id} />}
          {c.membros.length > 0 && <section className="resumo-pessoa"><h3>Membros</h3><ul>{c.membros.map((m: any) => <li key={m.id}>{m.nome}<button className="btn-subtle perigo" onClick={() => confirm(`Remover ${m.nome} da turma?`) && agir('clubeRemoverMembro', { pessoa: m.id })}>Remover</button></li>)}</ul></section>}
          <h3>{novo ? '' : 'Dados do clube'}</h3>
          <Formulario botao={novo ? 'Criar clube' : 'Salvar clube'} enviar={async (d) => { const r = await painel('clubeSalvar', { ...d, aberto: d.aberto === 'on', capa: c.capa ?? null, id: novo ? null : id }); aoMudar(); avisar('Salvo.'); if (novo) trocar(r.id); else await abrir(); }}>
            <fieldset className="tipos-clube"><legend>Tipo do clube</legend>
              {Object.entries(TIPOS_DE_CLUBE).map(([tipo, rotulo]) => <label key={tipo}><input type="radio" name="tipo" value={tipo} defaultChecked={c.tipo === tipo} required /><img src={capaDoTipo(tipo)} alt="" /><span>{rotulo}</span></label>)}
            </fieldset>
            <Campo rotulo="Nome" name="nome" defaultValue={c.nome} required maxLength={160} />
            <div className="lado"><Campo rotulo="Livro" name="livro" defaultValue={c.livro} maxLength={255} /><Campo rotulo="Autor" name="autor" defaultValue={c.autor} maxLength={180} /></div>
            <label className="field"><span>Descrição</span><textarea name="descricao" rows={3} defaultValue={c.descricao} /></label>
            <Escolha rotulo="Igreja" name="igreja" defaultValue={c.igreja ?? ''} opcoes={opcoesDeIgreja(base, master ? 'Todas as igrejas' : 'Escolha')} required={!master} />
            <div className="lado">
              <Escolha rotulo="Frequência" name="cadencia" defaultValue={c.cadencia ?? ''} opcoes={[['', 'Não definida'], ['semanal', 'Semanal'], ['quinzenal', 'Quinzenal'], ['mensal', 'Mensal']]} />
              <Escolha rotulo="Dia" name="dia" defaultValue={c.dia ?? ''} opcoes={[['', 'Não definido'], ...['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((d, i): [number, string] => [i, d])]} />
              <Escolha rotulo="Formato" name="formato" defaultValue={c.formato ?? ''} opcoes={FORMATOS} />
              <Campo rotulo="Vagas" name="vagas" type="number" min={1} defaultValue={c.vagas ?? ''} placeholder="Sem limite" />
            </div>
            <CampoImagem rotulo="Capa própria (opcional)" dica="Sem ela, o app usa a ilustração do tipo. Deitada, de preferência 1200 × 800." valor={c.capa} mudar={(capa) => setC({ ...c, capa })} />
            <Escolha rotulo="Situação" name="status" defaultValue={c.status} opcoes={[['open', 'Aberto'], ['closed', 'Encerrado para novos'], ['archived', 'Arquivado']]} />
            <label className="check"><input type="checkbox" name="aberto" defaultChecked={c.aberto} /><span>Mostrar no app para os alunos da igreja, que entram sem convite.</span></label>
          </Formulario>
        </>
      )}
    </Folha>
  );
}

function Encontros({ clube, itens, agir }: { clube: number; itens: any[]; agir: (acao: string, dados?: object) => Promise<void> }) {
  const [aberto, setAberto] = useState<any>(null);
  return (
    <section className="aulas">
      <h3>Encontros</h3>
      {itens.length > 0 && <ul className="encontros">{itens.map((e) => <li key={e.id}><button onClick={() => setAberto(e)}>{e.titulo}<small>{formatarDia(e.inicio, { weekday: 'short', day: 'numeric', month: 'short' })}, {formatarHora(e.inicio)}</small></button></li>)}</ul>}
      {aberto ? (
        <div className="aula-form" key={aberto.id ?? 'novo'}>
          <Formulario botao="Salvar encontro" enviar={async (d) => { await painel('encontroSalvar', { ...d, clube, id: aberto.id ?? null }); setAberto(null); await agir('clube'); }}>
            <Campo rotulo="Título" name="titulo" defaultValue={aberto.titulo ?? ''} placeholder="Capítulos 1 a 3" required maxLength={180} />
            <Campo rotulo="Dia e hora" name="inicio" type="datetime-local" defaultValue={aberto.inicio} required />
            <Campo rotulo="Local (opcional)" name="local" defaultValue={aberto.local} maxLength={255} />
            <Campo rotulo="Link da reunião (opcional)" name="link" type="url" placeholder="https://" defaultValue={aberto.link} />
            <label className="field"><span>O que ler ou levar (opcional)</span><textarea name="notas" rows={3} defaultValue={aberto.notas} maxLength={2000} /></label>
          </Formulario>
          <button className="btn-subtle" onClick={() => setAberto(null)}>Cancelar</button>
          {aberto.id && <button className="btn-subtle perigo" onClick={async () => { if (confirm(`Excluir o encontro "${aberto.titulo}"?`)) { await agir('encontroExcluir', { clube, id: aberto.id }); setAberto(null); } }}>Excluir encontro</button>}
        </div>
      ) : <button className="btn-ghost" onClick={() => setAberto({})}>Marcar encontro</button>}
    </section>
  );
}

/** A liderança modera a conversa mesmo sem ser membro da turma. */
function ConversaDoClube({ clube }: { clube: number }) {
  const [posts, setPosts] = useState<any[]>([]);
  const [erro, setErro] = useState('');
  const abrir = async () => { const r = await fetch(`/api/clube?id=${clube}`).catch(() => null); if (r?.ok) setPosts((await r.json()).posts); };
  useEffect(() => { void abrir(); }, []);
  const apagar = async (tipo: string, id: string) => {
    if (!confirm('Apagar esta mensagem? Não dá para desfazer.')) return;
    try { await api('app', 'falaApagar', { tipo, id }); await abrir(); } catch (e) { setErro((e as Error).message); }
  };
  if (!posts.length) return null;
  const linha = (f: any, tipo: string) => <li key={tipo + f.id} className={tipo}><p><strong>{f.author.name}</strong> {f.text}</p><button className="btn-subtle perigo" onClick={() => apagar(tipo, f.id)}>Apagar</button></li>;
  return (
    <details className="moderar"><summary>Conversa da turma ({posts.reduce((n, p) => n + 1 + p.comments.length, 0)})</summary>
      {erro && <Estado erro={erro} />}
      <ul>{posts.flatMap((p) => [linha(p, 'post'), ...p.comments.map((c: any) => linha(c, 'comentario'))])}</ul>
    </details>
  );
}

// ---- Eventos ----

const Dia = ({ inicio }: { inicio: string }) => <span className="data-bloco" aria-hidden="true"><b>{Number(inicio.slice(8, 10))}</b>{formatarDia(inicio, { month: 'short' }).replace('.', '')}</span>;

type Aberto = { tipo: 'evento' | 'curso' | 'escolher'; id: number | 'novo'; formato?: string };

/** Cursos e eventos na mesma lista: quem cria escolhe só o formato. */
function Eventos(comum: Comum) {
  const [vista, setVista] = useVista('painel-eventos');
  const [filtro, setFiltro] = useState('');
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const eventos = useDados<any[]>('eventos');
  const cursos = useDados<any[]>('cursos');
  const itens = eventos.valor && cursos.valor ? [
    ...eventos.valor.map((v) => ({ formato: v.tipo ?? '', item: { ...comoItem(v, v.titulo, NOME_DO_FORMATO[v.tipo] ?? null, `${formatarDia(v.inicio, { day: 'numeric', month: 'short' })}, ${formatarHora(v.inicio)}`, contar(v.inscritos, v.vagas, 'inscrito', 'inscritos')), id: `evento-${v.id}`, marca: <Dia inicio={v.inicio} /> } })),
    ...cursos.valor.map((c) => ({ formato: 'curso', item: { ...comoItem(c, c.titulo, 'Curso', contar(c.aulas, null, 'aula', 'aulas'), contar(c.inscritos, c.vagas, 'inscrito', 'inscritos')), id: `curso-${c.id}`, marca: <span className="data-bloco" aria-hidden="true"><Icone nome="lista" /></span> } })),
  ] : null;
  const formatos = Object.keys(NOME_DO_FORMATO).filter((f) => itens?.some((i) => i.formato === f));
  const erro = eventos.erro || cursos.erro;
  return (
    <>
      <Titulo nome="Eventos" vista={itens?.length ? vista : undefined} mudar={setVista}><button className="btn" onClick={() => setAberto({ tipo: 'escolher', id: 'novo' })}>Criar evento</button></Titulo>
      {erro && <Estado erro={erro} />}
      {itens?.length === 0 && <Estado vazio="Crie um curso, imersão, capacitação, workshop ou congresso. Ele aparece na aba Eventos do app." />}
      {formatos.length > 1 && <div className="chips filtros" role="group" aria-label="Formato"><button className="chip" aria-pressed={!filtro} onClick={() => setFiltro('')}>Todos</button>{formatos.map((f) => <button key={f} className="chip" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>{FORMATOS_DE_EVENTO[f as 'curso'][1]}</button>)}</div>}
      {itens && itens.length > 0 && <Colecao vista={vista} abrir={(chave: string) => { const [tipo, id] = chave.split('-'); setAberto({ tipo: tipo as 'evento', id: Number(id) }); }} itens={itens.filter((i) => !filtro || i.formato === filtro).map((i) => i.item)} />}
      {aberto?.tipo === 'escolher' && (
        <Folha titulo="Qual é o formato?" aoFechar={() => setAberto((a) => (a?.tipo === 'escolher' ? null : a))}>
          <div className="formatos">{Object.entries(NOME_DO_FORMATO).map(([f, nome]) => <button key={f} onClick={() => setAberto({ tipo: f === 'curso' ? 'curso' : 'evento', id: 'novo', formato: f })}><strong>{nome}</strong><small>{EXPLICA[f]}</small></button>)}</div>
        </Folha>
      )}
      {aberto?.tipo === 'evento' && <Evento key={`e${aberto.id}`} {...comum} id={aberto.id} formato={aberto.formato} trocar={(id) => setAberto(id === null ? null : { tipo: 'evento', id })} aoMudar={eventos.recarregar} />}
      {aberto?.tipo === 'curso' && <Curso key={`c${aberto.id}`} {...comum} id={aberto.id} trocar={(id) => setAberto(id === null ? null : { tipo: 'curso', id })} aoMudar={cursos.recarregar} />}
    </>
  );
}

const NOME_DO_FORMATO: Record<string, string> = Object.fromEntries(Object.entries(FORMATOS_DE_EVENTO).map(([f, [nome]]) => [f, nome]));
const EXPLICA: Record<string, string> = { curso: 'Aulas para seguir no próprio ritmo', imersao: 'Um ou mais dias de dedicação', capacitacao: 'Treinamento de líderes e equipes', workshop: 'Encontro prático', congresso: 'Grande encontro, com data e lugar' };

/** Imagem reduzida no aparelho antes de enviar. */
function CampoImagem({ rotulo, dica, valor, mudar, obrigatoria = false }: { rotulo: string; dica: string; valor: string | null; mudar: (v: string | null) => void; obrigatoria?: boolean }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState('');
  return (
    <div className="field campo-imagem">
      <span>{rotulo}</span>
      {valor && <img src={valor} alt="" />}
      <div><button type="button" className="btn-ghost" onClick={() => arquivo.current?.click()}>{valor ? 'Trocar imagem' : 'Escolher imagem'}</button>{valor && !obrigatoria && <button type="button" className="btn-subtle perigo" onClick={() => mudar(null)}>Remover</button>}</div>
      <small className="muted">{dica}</small>
      {aviso && <p className="error" role="alert">{aviso}</p>}
      <input ref={arquivo} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const r = await reduzirImagem(f, 1920);
        setAviso(r ? '' : 'Não deu certo abrir esta imagem. Tente outra.');
        if (r) mudar(r.dados);
      }} />
    </div>
  );
}

function Evento({ id, formato, base, master, avisar, trocar, aoMudar }: Comum & { id: number | 'novo'; formato?: string; trocar: (id: number | null) => void; aoMudar: () => void }) {
  const novo = id === 'novo';
  const [v, setV] = useState<any>(novo ? { status: 'open', tipo: formato, capa: null, inscritos: [] } : null);
  const [erro, setErro] = useState('');
  const abrir = () => painel('evento', { id }).then(setV, (e) => setErro(e.message));
  useEffect(() => { if (!novo) void abrir(); }, []);
  return (
    <Folha titulo={novo ? 'Criar evento' : (v?.titulo ?? 'Evento')} aoFechar={() => trocar(null)}>
      {erro && <Estado erro={erro} />}
      {v && (
        <>
          {v.inscritos.length > 0 && <section className="resumo-pessoa"><h3>Presença ({v.inscritos.filter((p: any) => p.veio).length}/{v.inscritos.length})</h3><ul>{v.inscritos.map((p: any) => <li key={p.id}><label className="check"><input type="checkbox" checked={Boolean(p.veio)} onChange={(e) => painel('eventoPresenca', { id, pessoa: p.id, veio: e.target.checked }).then(abrir, (x) => setErro(x.message))} /><span>{p.nome}</span></label></li>)}</ul></section>}
          <Formulario botao={novo ? 'Criar evento' : 'Salvar evento'} enviar={async (d) => { await painel('eventoSalvar', { ...d, capa: v.capa, id: novo ? null : id }); aoMudar(); avisar('Salvo.'); if (novo) trocar(null); else await abrir(); }}>
            <Escolha rotulo="Formato" name="tipo" defaultValue={v.tipo || 'workshop'} opcoes={TIPOS_COM_DATA.map((t) => [t, NOME_DO_FORMATO[t]])} />
            <Campo rotulo="Título" name="titulo" defaultValue={v.titulo} required maxLength={180} />
            <CampoImagem rotulo="Capa (opcional)" dica="Deitada, de preferência 1600 × 900." valor={v.capa} mudar={(capa) => setV({ ...v, capa })} />
            <div className="lado"><Campo rotulo="Começa" name="inicio" type="datetime-local" defaultValue={v.inicio} required /><Campo rotulo="Termina (opcional)" name="fim" type="datetime-local" defaultValue={v.fim} /></div>
            <Campo rotulo="Local (opcional)" name="local" defaultValue={v.local} maxLength={255} />
            <Campo rotulo="Link (opcional, aparece para quem confirmar)" name="link" type="url" placeholder="https://" defaultValue={v.link} />
            <label className="field"><span>Descrição</span><textarea name="descricao" rows={4} defaultValue={v.descricao} maxLength={5000} /></label>
            <Escolha rotulo="Para qual igreja" name="igreja" defaultValue={v.igreja ?? ''} opcoes={opcoesDeIgreja(base, master ? 'Todas as igrejas' : 'Escolha')} required={!master} />
            <div className="lado">
              <Campo rotulo="Vagas" name="vagas" type="number" min={1} defaultValue={v.vagas ?? ''} placeholder="Sem limite" />
              <Escolha rotulo="Situação" name="status" defaultValue={v.status} opcoes={[['draft', 'Rascunho (alunos não veem)'], ['open', 'Aberto'], ['closed', 'Encerrado para novos'], ['archived', 'Arquivado']]} />
            </div>
          </Formulario>
        </>
      )}
    </Folha>
  );
}

// ---- Início do app ----

const DESTINOS: [string, string][] = [['nenhum', 'Nada, é só um aviso'], ['evento', 'Um evento'], ['curso', 'Um curso'], ['loja', 'A lojinha'], ['link', 'Outro link']];

function InicioDoApp({ base, avisar }: Comum) {
  const { valor, erro, recarregar } = useDados<any>('inicioDoApp');
  const [aberto, setAberto] = useState<any>(null);
  const situacao = (b: any) => { const hoje = hojeIso(); return !b.ativo ? 'Desligado' : b.fim && b.fim < hoje ? 'Terminou' : b.inicio && b.inicio > hoje ? `Entra em ${formatarDia(b.inicio, { day: 'numeric', month: 'short' })}` : 'No ar'; };
  return (
    <>
      <Titulo nome="Início do app"><button className="btn" onClick={() => setAberto({ destino: 'nenhum', ativo: 1, ordem: valor?.banners.length ?? 0, imagem: null })}>Criar banner</button></Titulo>
      {erro && <Estado erro={erro} />}
      {valor?.banners.length === 0 && <Estado vazio="Enquanto não há banner, o app mostra ali os próximos eventos." />}
      {valor && valor.banners.length > 0 && <ul className="banners-lista">{valor.banners.map((b: any) => <li key={b.id}><button onClick={() => setAberto(b)}><img src={b.imagem} alt="" /><span>{b.titulo}<small>{[lugar(b) ?? 'Todas as igrejas', situacao(b)].join(' · ')}</small></span></button></li>)}</ul>}
      {valor && (
        <section className="lojinha">
          <h2>Lojinha</h2>
          <Formulario botao="Salvar link" enviar={async (d) => { await painel('lojaSalvar', d); recarregar(); avisar(d.link ? 'Lojinha ligada no app.' : 'Lojinha desligada.'); }}>
            <Campo rotulo="Link da loja" name="link" type="url" placeholder="https://" defaultValue={valor.loja} />
          </Formulario>
          <p className="muted">Com o link, o botão Lojinha aparece nos livros e nos clubes. Sem ele, nada aparece.</p>
          <h2>Perfil do Mergulhando</h2>
          <Formulario botao="Salvar perfil" enviar={async (d) => { await painel('perfilDoAppSalvar', d); recarregar(); avisar(d.link ? 'Perfil ligado nas Missões.' : 'Perfil desligado.'); }}>
            <Campo rotulo="Link do perfil nas redes" name="link" type="url" placeholder="https://instagram.com/" defaultValue={valor.perfil} />
          </Formulario>
          <p className="muted">Quem compartilha o perfil ganha pontos, uma vez por mês. O perfil de cada igreja fica em Igrejas.</p>
        </section>
      )}
      {aberto && <Banner key={aberto.id ?? 'novo'} b={aberto} base={base} eventos={valor.eventos} cursos={valor.cursos} avisar={avisar} aoMudar={recarregar} aoFechar={() => setAberto(null)} />}
    </>
  );
}

function Banner({ b, base, eventos, cursos, avisar, aoMudar, aoFechar }: { b: any; base: Base; eventos: any[]; cursos: any[]; avisar: Avisar; aoMudar: () => void; aoFechar: () => void }) {
  const [imagem, setImagem] = useState<string | null>(b.imagem);
  const [destino, setDestino] = useState<string>(b.destino);
  const lista = destino === 'evento' ? eventos : cursos;
  return (
    <Folha titulo={b.id ? 'Editar banner' : 'Criar banner'} aoFechar={aoFechar}>
      <Formulario botao={b.id ? 'Salvar banner' : 'Publicar banner'} enviar={async (d) => { await painel('bannerSalvar', { ...d, id: b.id ?? null, destino, capa: imagem, ativo: !b.id || d.ativo === 'on' }); aoMudar(); avisar('Salvo.'); aoFechar(); }}>
        <CampoImagem obrigatoria rotulo="Imagem" dica="Use 1600 × 700, com o texto no centro: no computador, as bordas de cima e de baixo podem ser cortadas." valor={imagem} mudar={setImagem} />
        <Campo rotulo="Título (descreve a imagem para quem não enxerga)" name="titulo" defaultValue={b.titulo} required maxLength={180} />
        <Escolha rotulo="Ao tocar, abre" value={destino} onChange={(e) => setDestino(e.target.value)} opcoes={DESTINOS} />
        {(destino === 'evento' || destino === 'curso') && (lista.length ? <Escolha key={destino} rotulo={destino === 'evento' ? 'Evento' : 'Curso'} name="alvo" defaultValue={b.destino === destino ? b.alvo : lista[0].id} opcoes={lista.map((x) => [x.id, x.titulo])} /> : <p className="muted">Nenhum {destino} aberto agora.</p>)}
        {destino === 'link' && <Campo rotulo="Link" name="alvo" type="url" placeholder="https://" defaultValue={b.destino === 'link' ? b.alvo : ''} required />}
        <div className="lado"><Campo rotulo="Aparece a partir de" name="inicio" type="date" defaultValue={b.inicio ?? ''} /><Campo rotulo="Some depois de" name="fim" type="date" defaultValue={b.fim ?? ''} /></div>
        <div className="lado"><Escolha rotulo="Para quem" name="igreja" defaultValue={b.igreja ?? ''} opcoes={opcoesDeIgreja(base, 'Todas as igrejas')} /><Campo rotulo="Ordem" name="ordem" type="number" min={0} max={999} defaultValue={b.ordem} /></div>
        {b.id && <label className="check"><input type="checkbox" name="ativo" defaultChecked={Boolean(b.ativo)} /><span>Mostrar no app</span></label>}
      </Formulario>
      {b.id && <button className="btn-subtle perigo" onClick={async () => { if (!confirm(`Excluir o banner "${b.titulo}"?`)) return; try { await painel('bannerExcluir', { id: b.id }); aoMudar(); aoFechar(); } catch (e) { avisar((e as Error).message); } }}>Excluir banner</button>}
    </Folha>
  );
}

// ---- Mensagens ----

const PUBLICO: Record<string, string> = { todos: 'Todos', alunos: 'Alunos', moderadores: 'Moderadores' };

function Mensagens({ base, avisar }: Comum) {
  const { valor, erro, recarregar } = useDados<any[]>('mensagens');
  const [publico, setPublico] = useState('todos');
  const [igreja, setIgreja] = useState('');
  const alcance = useDados<{ total: number }>('mensagemEnviar', { publico, igreja, contar: true });
  const total = alcance.valor?.total ?? 0;
  const pessoas = `${numero(total)} ${total === 1 ? 'pessoa' : 'pessoas'}`;
  return (
    <>
      <div className="painel-titulo"><h1>Mensagens</h1></div>
      <div className="painel-dupla">
        <section className="card">
          <h2>Nova mensagem</h2>
          <Formulario botao={total ? `Enviar para ${pessoas}` : 'Ninguém neste público'} enviar={async (d, form) => {
            if (!confirm(`Enviar agora para ${pessoas}? Depois de enviada, não dá para editar.`)) return;
            const r = await painel('mensagemEnviar', { ...d, publico, igreja });
            form.reset();
            recarregar();
            avisar(`Mensagem enviada para ${r.total} ${r.total === 1 ? 'pessoa' : 'pessoas'}.`);
          }}>
            <div className="lado">
              <Escolha rotulo="Para quem" value={publico} onChange={(e) => setPublico(e.target.value)} opcoes={Object.entries(PUBLICO)} />
              <Escolha rotulo="Igreja" value={igreja} onChange={(e) => setIgreja(e.target.value)} opcoes={opcoesDeIgreja(base, 'Todas as igrejas')} />
            </div>
            <Campo rotulo="Título" name="titulo" required maxLength={140} />
            <label className="field"><span>Mensagem</span><textarea name="texto" rows={6} required maxLength={5000} /></label>
          </Formulario>
        </section>
        <section>
          <h2>Enviadas</h2>
          {erro && <Estado erro={erro} />}
          {valor?.length === 0 && <Estado vazio="Nenhuma mensagem enviada." />}
          {valor?.map((m) => (
            <details className="card aula" key={m.id}>
              <summary><span>{m.titulo}<small className="muted">{[PUBLICO[m.publico], lugar(m), formatarDia(m.enviada, { day: 'numeric', month: 'short' })].filter(Boolean).join(' · ')}</small></span><span className="mark">{m.lidos}/{m.enviados} lidas</span></summary>
              <p className="texto">{m.texto}</p>
            </details>
          ))}
        </section>
      </div>
    </>
  );
}
