import { useEffect, useState } from 'react';
import { PALAVRAS, sortearPalavra } from '../lib/inspiracao';
import { partesDoVerso, type VersoDoDia } from '../lib/versiculos';
import type { Destino } from './Biblia';
import { Icone } from './brand';

const VISTAS = 'palavras-vistas';
const MEIA_HORA = 30 * 60_000;
let atual: { verso: VersoDoDia; em: number } | undefined;

/** Uma Palavra ao acaso. Lembra das últimas para não repetir logo. */
function sortear(): VersoDoDia {
  let vistas: string[] = [];
  try { vistas = JSON.parse(localStorage.getItem(VISTAS) ?? '[]'); } catch { /* sorteia entre todas */ }
  if (!Array.isArray(vistas)) vistas = [];
  const verso = sortearPalavra(vistas);
  try { localStorage.setItem(VISTAS, JSON.stringify([verso.reference, ...vistas].slice(0, PALAVRAS.length - 12))); } catch { /* pode repetir */ }
  atual = { verso, em: Date.now() };
  return verso;
}
const daVez = () => (atual && Date.now() - atual.em < MEIA_HORA ? atual.verso : sortear());

/** Só inspiração: não vale pontos nem pede nada. Troca a cada abertura do app. */
export function Inspiracao({ onLer }: { onLer: (d: Destino) => void }) {
  const [verso, setVerso] = useState(daVez);
  useEffect(() => {
    const voltou = () => { if (document.visibilityState === 'visible') setVerso(daVez()); };
    document.addEventListener('visibilitychange', voltou);
    return () => document.removeEventListener('visibilitychange', voltou);
  }, []);
  const [antes, grifo, depois] = partesDoVerso(verso);
  return (
    <section className="palavra" aria-label="Uma Palavra para você">
      <blockquote key={verso.reference} aria-live="polite" className={verso.text.length > 150 ? 'longo' : undefined}>{antes}{grifo && <mark>{grifo}</mark>}{depois}</blockquote>
      <div className="linha">
        <button type="button" className="palavra-ref" onClick={() => onLer({ book: verso.livro, chapter: verso.capitulo })} aria-label={`${verso.reference}, ler o capítulo`}>{verso.reference}<Icone nome="avanca" tamanho={16} /></button>
        <button type="button" className="btn-subtle" onClick={() => setVerso(sortear())}><Icone nome="girar" tamanho={18} /> Outra Palavra</button>
      </div>
    </section>
  );
}
