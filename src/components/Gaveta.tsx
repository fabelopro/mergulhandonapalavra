import { useEffect, useRef, type ReactNode } from 'react';
import { Icone } from './brand';

/** Painel que sobe da base no celular e fica no centro no computador. */
export function Gaveta({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="gaveta" aria-label={titulo} onClose={aoFechar} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="gaveta-corpo">
        <header><h2>{titulo}</h2><button type="button" className="icone" onClick={() => ref.current?.close()} aria-label="Fechar"><Icone nome="fecha" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
