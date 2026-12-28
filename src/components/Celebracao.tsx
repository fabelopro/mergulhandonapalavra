import { useState } from 'react';
import { PONTOS } from '../lib/pontos';
import type { Celebration } from '../lib/tipos';
import { Mestre } from './brand';
import { Partilhar } from './Partilhar';

export interface Festa { titulo: string; pontos: number; itens: Celebration[] }

/** Uma festa só, mesmo que várias conquistas cheguem juntas. */
export function montarFesta(itens: Celebration[], missao = false): Festa | null {
  if (!itens.length && !missao) return null;
  const nivel = itens.find((i) => i.code === 'subiu-de-nivel');
  const principal = itens.find((i) => i.code === 'objetivo') ?? itens.find((i) => i.code === 'livro-concluido') ?? itens.find((i) => i.code === 'curso') ?? itens.find((i) => i.code === 'livro-biblia') ?? itens.find((i) => i.code === 'semana-perfeita') ?? nivel ?? itens[0];
  const titulo = missao && !principal ? 'Missão de hoje feita' : principal === nivel && nivel ? `Você chegou ao ${nivel.name.toLowerCase()}` : itens.length > 1 && !nivel ? `${itens.length} conquistas de uma vez` : principal.name;
  return { titulo, pontos: itens.reduce((n, i) => n + i.points, 0) + (missao ? PONTOS.missao : 0) + (itens.some((i) => i.code === 'semana-perfeita') ? PONTOS.semanaPerfeita : 0), itens };
}

export function Celebracao({ festa, nome, aoPartilhar, aoFechar }: { festa: Festa; nome: string; aoPartilhar: () => void; aoFechar: () => void }) {
  const [cartao, setCartao] = useState(false);
  const frase = festa.itens.length ? festa.itens.map((i) => i.name).join(', ') : festa.titulo;
  if (cartao) return <Partilhar titulo="Compartilhar conquista" cartao={{ texto: festa.titulo, destaque: `${nome} no Mergulhando`, rodape: festa.itens.length > 1 ? frase : (festa.itens[0]?.description ?? '') }} mensagem={`${festa.titulo}. ${frase === festa.titulo ? '' : `${frase}.`}`.trim()} aoPartilhar={aoPartilhar} aoFechar={aoFechar} />;
  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-label={festa.titulo}>
      <div className="card">
        <Mestre altura={220} />
        <h2>{festa.titulo}</h2>
        {festa.itens.length === 1 && festa.itens[0].name === festa.titulo ? <p className="muted">{festa.itens[0].description}</p> : festa.itens.length > 0 && <ul className="festa">{festa.itens.map((i) => <li key={i.id}><span>{i.name}</span>{i.points > 0 && <b>+{i.points}</b>}</li>)}</ul>}
        {festa.pontos > 0 && <p><span className="mark mark-gold">+{festa.pontos}</span></p>}
        <button className="btn largo" autoFocus onClick={aoFechar}>Continuar</button>
        {festa.itens.length > 0 && <button className="btn-subtle" onClick={() => setCartao(true)}>Compartilhar</button>}
      </div>
    </div>
  );
}
