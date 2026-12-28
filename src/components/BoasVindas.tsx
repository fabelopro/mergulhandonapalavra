import { useState } from 'react';
import type { AppState } from '../lib/tipos';
import { Mestre } from './brand';
import type { Agir } from './Livros';
import { EscolherMeta, FotoNoEscafandro } from './Perfil';

/** Primeira abertura: o Mestre recebe, a pessoa escolhe a meta e veste o escafandro. */
export function BoasVindas({ state, agir, onFim }: { state: AppState; agir: Agir; onFim: (adicionarLivro: boolean) => void }) {
  const [passo, setPasso] = useState(0);
  const fim = async (livro: boolean) => { if (await agir('boasVindasConcluir')) onFim(livro); };
  const passos = [
    { titulo: `Bem-vindo a bordo, ${state.user.name.split(' ')[0]}`, texto: 'Eu sou o Mestre Mergulhador. Aqui cada leitor é um mergulhador. Juntos, somos um exército.', acao: 'Vamos mergulhar', corpo: null },
    { titulo: 'Quanto você quer ler por dia?', texto: 'Comece com o que cabe na sua rotina.', acao: 'Continuar', corpo: <EscolherMeta goal={state.goal} agir={agir} /> },
    { titulo: 'Vista seu escafandro', texto: 'Sua turma vai reconhecer você por ele.', acao: state.user.photo ? 'Ficou bom' : 'Usar minhas iniciais', corpo: <FotoNoEscafandro user={state.user} agir={agir} tamanho={180} /> },
    { titulo: 'O que você está lendo?', texto: 'Traga o livro que você já começou.', acao: 'Adicionar livro', corpo: null },
  ];
  const p = passos[passo];
  const ultimo = passo === passos.length - 1;
  return (
    <main className="boas-vindas">
      {!p.corpo && <Mestre altura={330} />}
      <div className="conteudo">
        <h1>{p.titulo}</h1>
        <p className="lead">{p.texto}</p>
        {p.corpo}
      </div>
      <footer>
        <button className="btn largo" onClick={() => (ultimo ? fim(true) : setPasso(passo + 1))}>{p.acao}</button>
        <button className="btn-subtle" onClick={() => fim(false)}>{ultimo ? 'Depois eu adiciono' : 'Pular'}</button>
        <div className="pontos" role="img" aria-label={`Passo ${passo + 1} de ${passos.length}`}>{passos.map((_, i) => <i key={i} className={i === passo ? 'ativo' : ''} />)}</div>
      </footer>
    </main>
  );
}
