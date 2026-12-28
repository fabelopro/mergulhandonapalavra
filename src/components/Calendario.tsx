import type { ReactNode } from 'react';
import { formatarDia, hojeIso, somarDias } from '../lib/datas';
import { Icone } from './brand';

export interface DiaDoCalendario { classe: string; nome: string; aberto: boolean; abrir: () => void }

/** Mês com os dias marcados. `dia` devolve null para os dias que não abrem. */
export function Calendario({ mes, mudar, de, ate, dia, children }: { mes: string; mudar: (m: string) => void; de?: string; ate?: string; dia: (data: string) => DiaDoCalendario | null; children?: ReactNode }) {
  const hoje = hojeIso();
  const primeiro = `${mes}-01`;
  const vizinho = (n: number) => { const d = new Date(`${primeiro}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const nome = formatarDia(primeiro, { month: 'long', year: 'numeric' });
  const total = Number(somarDias(`${vizinho(1)}-01`, -1).slice(8));
  return (
    <section className="card calendario" aria-label={nome}>
      <div className="linha">
        <button className="icone" onClick={() => mudar(vizinho(-1))} disabled={Boolean(de && mes <= de)} aria-label="Mês anterior"><Icone nome="volta" /></button>
        <h2 className="capitular">{nome}</h2>
        <button className="icone" onClick={() => mudar(vizinho(1))} disabled={Boolean(ate && mes >= ate)} aria-label="Próximo mês"><Icone nome="avanca" /></button>
      </div>
      <div className="mes">
        {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d) => <small key={d}>{d}</small>)}
        {Array.from({ length: total }, (_, i) => {
          const data = `${mes}-${String(i + 1).padStart(2, '0')}`;
          const d = dia(data);
          return <button key={data} className={d?.classe} style={i === 0 ? { gridColumnStart: new Date(`${primeiro}T12:00:00Z`).getUTCDay() + 1 } : undefined} disabled={!d} aria-pressed={d ? d.aberto : undefined} aria-current={data === hoje ? 'date' : undefined} aria-label={`${i + 1}${d ? `, ${d.nome}` : ''}`} onClick={d?.abrir}>{i + 1}</button>;
        })}
      </div>
      {children}
    </section>
  );
}
