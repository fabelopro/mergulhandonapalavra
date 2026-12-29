import { formatarDia, hojeIso, somarDias } from '../lib/datas';
import { fimDoPrazo, PRAZOS, ritmoDoPrazo } from '../lib/ritmo';

export const paginas = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'página' : 'páginas'}`;
export const diaCurto = (d: string) => formatarDia(d, { day: 'numeric', month: 'short', ...(d < somarDias(hojeIso(), 330) ? {} : { year: 'numeric' }) }).replace('.', '');

/** "Em quanto tempo você quer ler?": cada opção já mostra o esforço do dia. */
export function EscolherPrazo({ livro, valor, mudar, outros = 0, folego, fila }: { /** Páginas por dia dos outros livros, e quanto cabe no dia. */ outros?: number; folego?: number; fila?: () => void; livro: { totalPages: number; currentPage: number; readToday: number }; valor: string | null; mudar: (fim: string | null) => void }) {
  const hoje = hojeIso();
  const conta = valor ? ritmoDoPrazo(livro, valor, hoje) : null;
  return (
    <div className="prazo">
      <div className="prazo-opcoes" role="group" aria-label="Prazo de leitura">
        {PRAZOS.map(([dias, nome]) => {
          const fim = fimDoPrazo(dias, hoje);
          return <button type="button" key={dias} aria-pressed={valor === fim} onClick={() => mudar(valor === fim ? null : fim)}><strong>{nome}</strong><small>{ritmoDoPrazo(livro, fim, hoje).porDia} p./dia</small></button>;
        })}
        <label className={valor && !PRAZOS.some(([d]) => fimDoPrazo(d, hoje) === valor) ? 'escolhida' : ''}><strong>Outra data</strong><input type="date" aria-label="Terminar em" min={hoje} max={somarDias(hoje, 1095)} value={valor ?? ''} onChange={(e) => mudar(e.target.value || null)} /></label>
      </div>
      {conta && !conta.vencido && <p className="prazo-conta" aria-live="polite"><b>{conta.porDia}</b><span>{conta.porDia === 1 ? 'página' : 'páginas'} por dia<small>para terminar em {diaCurto(valor!)}</small></span></p>}
      {conta && !conta.vencido && folego && outros + conta.porDia > folego ? (
        <div className="prazo-passa" role="status">
          <p>{outros > 0 ? <>Com os outros livros, seu dia vai de {outros} para <b>{paginas(outros + conta.porDia)}</b>. No seu fôlego cabem {folego}.</> : <>É mais do que as {folego} páginas por dia do seu fôlego.</>}</p>
          {fila && outros > 0 && <button type="button" className="btn-subtle" onClick={fila}>Deixar este na fila</button>}
        </div>
      ) : null}
    </div>
  );
}
