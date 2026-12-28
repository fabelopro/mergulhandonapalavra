import { useEffect, useState } from 'react';
import { Icone } from './brand';

export type Vista = 'grade' | 'lista';

/** Grade é o padrão. A escolha fica guardada neste aparelho, por tela. */
export function useVista(tela: string): [Vista, (v: Vista) => void] {
  const [vista, setVista] = useState<Vista>('grade');
  const chave = `mergulhando-vista-${tela}`;
  useEffect(() => { try { if (localStorage.getItem(chave) === 'lista') setVista('lista'); } catch { /* sem armazenamento */ } }, []);
  return [vista, (v) => { setVista(v); try { localStorage.setItem(chave, v); } catch { /* sem armazenamento */ } }];
}

export const TrocarVista = ({ vista, mudar }: { vista: Vista; mudar: (v: Vista) => void }) => (
  <div className="vista" role="group" aria-label="Visualização">
    <button type="button" aria-pressed={vista === 'grade'} aria-label="Ver em grade" onClick={() => mudar('grade')}><Icone nome="grade" tamanho={18} /></button>
    <button type="button" aria-pressed={vista === 'lista'} aria-label="Ver em lista" onClick={() => mudar('lista')}><Icone nome="lista" tamanho={18} /></button>
  </div>
);
