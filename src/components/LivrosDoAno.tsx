import type { Book } from '../lib/tipos';
import { hojeIso } from '../lib/datas';
import { livrosDoAno } from '../lib/ritmo';

/** O que a pessoa cadastrou no ano, o que leu e o que deixou pelo caminho. */
export function LivrosDoAno({ livros }: { livros: Book[] }) {
  const ano = hojeIso().slice(0, 4);
  const { cadastrados, lidos, abandonados, andamento, semPrazo } = livrosDoAno(livros, ano);
  if (!cadastrados && !semPrazo) return null;
  const parte = (n: number) => ({ width: `${cadastrados ? (n / cadastrados) * 100 : 0}%` });
  return (
    <section className="livros-ano">
      <h2>Livros em {ano}</h2>
      <p className="lidos-de"><b>{lidos}</b><span>{lidos === 1 ? 'lido' : 'lidos'} de {cadastrados} {cadastrados === 1 ? 'cadastrado' : 'cadastrados'}</span></p>
      <div className="barra-ano" aria-hidden="true">{lidos > 0 && <i className="lidos" style={parte(lidos)} />}{abandonados > 0 && <i className="abandonados" style={parte(abandonados)} />}</div>
      <ul>
        {abandonados > 0 && <li className="abandonados"><b>{abandonados}</b> {abandonados === 1 ? 'abandonado' : 'abandonados'}</li>}
        {andamento > 0 && <li><b>{andamento}</b> {andamento === 1 ? 'ainda aberto' : 'ainda abertos'}</li>}
      </ul>
      <small>Conta como lido o livro com prazo escolhido e leitura concluída.{semPrazo > 0 && ` ${semPrazo === 1 ? 'Um concluído sem prazo ficou' : `${semPrazo} concluídos sem prazo ficaram`} de fora.`}</small>
    </section>
  );
}
