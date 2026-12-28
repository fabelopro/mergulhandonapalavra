import { useEffect, useId, useState, type FormEvent } from 'react';
import '../styles/app.css';
import { Icone, Mestre } from './brand';
import { api, aplicarTema, temaSalvo } from '../lib/api';

export interface Indicacao { codigo: string; nome: string; igreja: number | null }
interface Igreja { id: number; nome: string; cidade: string; uf: string }

const CIENTE = 'Estou ciente de que os líderes da minha igreja veem meu progresso de leitura, cursos e clubes. Minhas anotações são só minhas.';

function useEnvio(enviar: (dados: Record<string, unknown>) => Promise<void>) {
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados: Record<string, unknown> = Object.fromEntries(new FormData(e.currentTarget));
    if ('ciente' in dados) dados.ciente = true;
    setErro('');
    setEnviando(true);
    try {
      await enviar(dados);
    } catch (falha) {
      setErro((falha as Error).message);
      setEnviando(false);
    }
  };
  return { erro, enviando, onSubmit };
}

function Senha({ nova = false }: { nova?: boolean }) {
  const [visivel, setVisivel] = useState(false);
  const id = useId();
  return (
  <div className="field">
    <label htmlFor={id}>{nova ? 'Crie uma senha (8 caracteres ou mais)' : 'Senha'}</label>
    <div className="com-botao">
    <input id={id} name="senha" type={visivel ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} minLength={nova ? 8 : undefined} required />
    <button type="button" className="icone" aria-pressed={visivel} aria-label="Mostrar senha" onClick={() => setVisivel(!visivel)}><Icone nome="olho" tamanho={20} /></button>
    </div>
  </div>
  );
}

const Ciente = () => <label className="check"><input name="ciente" type="checkbox" required /><span>{CIENTE}</span></label>;

/** Entrada e cadastro do app. */
const nomeLembrado = () => { try { return localStorage.getItem('mergulhando-nome') ?? ''; } catch { return ''; } };

export function Conta({ demo, convite, indicacao, correio, onEnter }: { demo: boolean; convite?: string; indicacao?: Indicacao; correio: boolean; onEnter: (papel?: string) => void }) {
  const [criando, setCriando] = useState(Boolean(convite || indicacao) && !demo);
  const [comConvite, setComConvite] = useState(false);
  const [nome] = useState(nomeLembrado);
  const [esqueci, setEsqueci] = useState(false);
  const [igrejas, setIgrejas] = useState<Igreja[] | null>(null);
  useEffect(() => {
    if (criando && !igrejas) api<Igreja[]>('conta').then(setIgrejas, () => setIgrejas([]));
  }, [criando]);
  const { erro, enviando, onSubmit } = useEnvio(async (dados) => {
    if (demo) return onEnter();
    const { papel } = await api('conta', criando ? 'cadastrar' : 'entrar', indicacao ? { ...dados, indicacao: indicacao.codigo } : dados);
    if (criando && dados.codigo) location.href = `/app?convite=${encodeURIComponent(String(dados.codigo).trim())}`;
    else onEnter(papel);
  });
  if (esqueci) return <EsqueciSenha aoVoltar={() => setEsqueci(false)} />;
  return (
    <main className="login entrada">
      <Mestre altura={criando ? 190 : 270} />
      <h1>{criando ? 'Vire um mergulhador' : nome ? `Bom mergulho de novo, ${nome}` : 'Mergulhando na Palavra'}</h1>
      <p className="lead">{indicacao && criando ? `${indicacao.nome} chamou você. Crie sua conta.` : convite ? 'Crie sua conta para entrar na turma.' : criando ? 'Leia, anote e caminhe com a sua igreja.' : 'Entre com seu e-mail e senha.'}</p>
      <form key={String(criando)} onSubmit={onSubmit}>
        {criando && (
          <>
            {comConvite && <label className="field"><span>Código da turma</span><input name="codigo" autoCapitalize="characters" autoComplete="off" maxLength={40} required /></label>}
            <label className="field"><span>Nome</span><input name="nome" autoComplete="name" required maxLength={120} /></label>
            <label className="field">
              <span>Sua igreja</span>
              <select key={igrejas ? 'pronta' : 'abrindo'} name="igreja" required defaultValue={igrejas?.some((i) => i.id === indicacao?.igreja) ? indicacao!.igreja! : ''}>
                <option value="" disabled>{igrejas ? 'Escolha' : 'Carregando…'}</option>
                {igrejas?.map((i) => <option key={i.id} value={i.id}>{i.cidade}/{i.uf} · {i.nome}</option>)}
              </select>
            </label>
            {igrejas?.length === 0 && <p className="muted">Nenhuma igreja cadastrada ainda. Fale com seu líder.</p>}
            <label className="field"><span>WhatsApp (opcional)</span><input name="telefone" type="tel" autoComplete="tel" maxLength={32} /></label>
          </>
        )}
        <label className="field"><span>E-mail</span><input name="email" type="email" autoComplete="email" placeholder="voce@email.com" required /></label>
        <Senha nova={criando} />
        {criando && <Ciente />}
        {erro && <p className="error" role="alert">{erro}</p>}
        <button className="btn" type="submit" disabled={enviando}>{criando ? 'Criar conta' : <><Icone nome="cadeado" tamanho={18} /> Entrar</>}</button>
      </form>
      {!demo && (
        <>
          {!criando && <button className="btn-ghost largo" onClick={() => { setComConvite(true); setCriando(true); }}>Recebi um convite de turma</button>}
          <button className="btn-subtle" onClick={() => { setComConvite(false); setCriando(!criando); }}>{criando ? 'Já tenho conta' : 'Criar conta'}</button>
          {!criando && (correio ? <button className="btn-subtle" onClick={() => setEsqueci(true)}>Esqueci minha senha</button> : <p className="muted" style={{ fontSize: 13 }}>Esqueceu a senha? Peça um novo link de acesso ao seu líder.</p>)}
          <p className="privacidade"><a href="/privacidade">Privacidade</a></p>
        </>
      )}
    </main>
  );
}

function EsqueciSenha({ aoVoltar }: { aoVoltar: () => void }) {
  const [enviado, setEnviado] = useState('');
  const { erro, enviando, onSubmit } = useEnvio(async (dados) => {
    await api('conta', 'esqueciSenha', dados);
    setEnviado(String(dados.email));
  });
  return (
    <main className="login entrada">
      <Mestre altura={200} />
      <h1>{enviado ? 'Olhe seu e-mail' : 'Esqueci minha senha'}</h1>
      <p className="lead">{enviado ? `Se ${enviado} tiver cadastro, o link chega em instantes. Confira também o spam.` : 'Enviamos um link para você criar outra.'}</p>
      {!enviado && (
        <form onSubmit={onSubmit}>
          <label className="field"><span>E-mail</span><input name="email" type="email" autoComplete="email" autoFocus required /></label>
          {erro && <p className="error" role="alert">{erro}</p>}
          <button className="btn" type="submit" disabled={enviando}>Enviar link</button>
        </form>
      )}
      <button className="btn-subtle" onClick={aoVoltar}>Voltar para a entrada</button>
    </main>
  );
}

/** Páginas /acesso/[token] e /primeiro-acesso. */
export default function DefinirAcesso({ token, nome, pedirCiencia }: { token?: string; nome?: string; pedirCiencia?: boolean }) {
  useEffect(() => aplicarTema(temaSalvo()), []);
  const { erro, enviando, onSubmit } = useEnvio(async (dados) => {
    await api('conta', token ? 'definirSenha' : 'primeiroAcesso', { ...dados, token });
    location.replace(token ? '/entrar' : '/painel');
  });
  return (
    <main className="login entrada">
      <Mestre altura={200} />
      <h1>{token ? `Olá, ${nome}` : 'Primeiro acesso'}</h1>
      <p className="lead">{token ? 'Crie sua senha para entrar no Mergulhando.' : 'Crie a conta master com o código guardado na hospedagem.'}</p>
      <form onSubmit={onSubmit}>
        {!token && (
          <>
            <label className="field"><span>Código</span><input name="codigo" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></label>
            <label className="field"><span>Nome</span><input name="nome" autoComplete="name" required maxLength={120} /></label>
            <label className="field"><span>E-mail</span><input name="email" type="email" autoComplete="email" required /></label>
          </>
        )}
        <Senha nova />
        {pedirCiencia && <Ciente />}
        {erro && <p className="error" role="alert">{erro}</p>}
        <button className="btn" type="submit" disabled={enviando}>Entrar</button>
      </form>
    </main>
  );
}
