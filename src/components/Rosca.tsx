/** Livros por status: rosca com o total no meio e os números na legenda. */
const FATIAS = [['Em jornada', 'jornada'], ['Concluído', 'concluido'], ['Na fila', 'fila'], ['Pausado', 'pausado'], ['Abandonado', 'abandonado']] as const;

export function Rosca({ valores, lidas, paginas }: { valores: Record<string, number>; lidas: number; paginas: number }) {
  const total = FATIAS.reduce((n, [nome]) => n + (valores[nome] ?? 0), 0);
  const visiveis = FATIAS.filter(([nome]) => valores[nome]);
  if (!total) return null;
  const VOLTA = 2 * Math.PI * 80;
  const vao = visiveis.length > 1 ? 4 : 0;
  let andou = 0;
  return (
    <div className="rosca">
      <div className="rosca-desenho">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {visiveis.map(([nome, cor]) => {
            const arco = ((valores[nome] ?? 0) / total) * VOLTA;
            const inicio = andou;
            andou += arco;
            return <circle key={nome} cx="100" cy="100" r="80" fill="none" stroke={`var(--serie-${cor})`} strokeWidth="30" strokeDasharray={`${Math.max(1, arco - vao)} ${VOLTA}`} strokeDashoffset={-inicio} transform="rotate(-90 100 100)"><title>{`${nome}: ${valores[nome]}`}</title></circle>;
          })}
        </svg>
        <p><strong>{total.toLocaleString('pt-BR')}</strong>{total === 1 ? 'livro' : 'livros'}</p>
      </div>
      <div>
        <ul>{visiveis.map(([nome, cor]) => <li key={nome}><i style={{ background: `var(--serie-${cor})` }} />{nome}<b>{valores[nome].toLocaleString('pt-BR')}</b></li>)}</ul>
        <p className="paginas-lidas"><strong>{lidas.toLocaleString('pt-BR')}</strong> de {paginas.toLocaleString('pt-BR')} páginas lidas</p>
        <div className="bar" aria-hidden="true"><i style={{ width: `${paginas ? (lidas / paginas) * 100 : 0}%` }} /></div>
      </div>
    </div>
  );
}
