import { useEffect, useState, type FormEvent } from 'react';
import '../styles/app.css';
import { Mascot } from './brand';
import { api, aplicarTema, temaSalvo } from '../lib/api';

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

const Senha = ({ nova = false }: { nova?: boolean }) => (
  <label className="field">
    <span>{nova ? 'Crie uma senha (8 caracteres ou mais)' : 'Senha'}</span>
    <input name="senha" type="password" autoComplete={nova ? 'new-password' : 'current-password'} minLength={nova ? 8 : undefined} required />
  </label>
);

const Ciente = () => <label className="check"><input name="ciente" type="checkbox" required /><span>{CIENTE}</span></label>;

/** Entrada e cadastro do app. */
export function Conta({ demo, convite, onEnter }: { demo: boolean; convite?: string; onEnter: (papel?: string) => void }) {
  const [criando, setCriando] = useState(Boolean(convite) && !demo);
  const [igrejas, setIgrejas] = useState<Igreja[] | null>(null);
  useEffect(() => {
    if (criando && !igrejas) api<Igreja[]>('conta').then(setIgrejas, () => setIgrejas([]));
  }, [criando]);
  const { erro, enviando, onSubmit } = useEnvio(async (dados) => {
    if (demo) return onEnter();
    onEnter((await api('conta', criando ? 'cadastrar' : 'entrar', dados)).papel);
  });
  return (
    <main className="login">
      <div className="mascot-row"><Mascot size={128} /></div>
      <p className="eyebrow">Mergulhando na Palavra</p>
      <h1>A Palavra, com calma.</h1>
      <p className="lead">{convite ? 'Crie sua conta para entrar na turma.' : 'Leitura acompanhada, clube de leitura e uma missão por dia.'}</p>
      <form key={String(criando)} onSubmit={onSubmit}>
        {criando && (
          <>
            <label className="field"><span>Nome</span><input name="nome" autoComplete="name" required maxLength={120} /></label>
            <label className="field">
              <span>Sua igreja</span>
              <select name="igreja" required defaultValue="">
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
        <button className="btn" type="submit" disabled={enviando}>{criando ? 'Criar conta' : 'Entrar'}</button>
      </form>
      {!demo && (
        <>
          <button className="btn-subtle" onClick={() => setCriando(!criando)}>{criando ? 'Já tenho conta' : 'Criar conta'}</button>
          {!criando && <p className="muted" style={{ fontSize: 13 }}>Esqueceu a senha? Peça um novo link de acesso ao seu líder.</p>}
        </>
      )}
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
    <main className="login">
      <div className="mascot-row"><Mascot size={110} /></div>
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
