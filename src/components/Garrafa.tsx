import { useEffect, useRef, useState } from 'react';
import { garrafaDoDia } from '../lib/garrafa';
import { PONTOS } from '../lib/pontos';
import type { VersoDoDia } from '../lib/versiculos';
import type { Agir } from './Livros';
import { Partilhar } from './Partilhar';
import { Icone } from './brand';

const GUARDADA = 'garrafa-aberta';
const lerAberta = () => { try { return localStorage.getItem(GUARDADA); } catch { return null; } };

/**
 * Espalhe a Palavra. Antes da leitura, a garrafa está trancada; depois dela,
 * chega lacrada; aberta, revela para quem mandar o versículo; enviada, vira
 * missão realizada.
 */
export function Garrafa({ dia, verso, lida, feita, agir }: { dia: string; verso: VersoDoDia; lida: boolean; feita: boolean; agir: Agir }) {
  const [cena, setCena] = useState(false);
  const [aberta, setAberta] = useState(() => lerAberta() === dia);
  const { para } = garrafaDoDia(dia);
  if (!lida) return <p className="garrafa-trancada"><span className="garrafa-foto" aria-hidden="true" /><span>Leia o versículo para liberar a <b>missão secreta</b> de hoje.</span></p>;
  return (
    <>
      <button type="button" className={`garrafa${feita ? ' realizada' : ''}`} onClick={() => setCena(true)}>
        {feita ? (
          <><span className="selo" aria-hidden="true"><Icone nome="certo" tamanho={26} /></span><span className="garrafa-texto"><strong>Missão realizada</strong><small>Você entregou a Palavra hoje. Mandar para mais alguém?</small></span><Icone nome="avanca" tamanho={20} /></>
        ) : (
          <><span className="garrafa-texto"><strong>{aberta ? 'Falta entregar' : 'Chegou uma garrafa para você'}</strong><small>{aberta ? `Mande a Palavra para ${para}.` : 'Dentro dela há uma missão secreta. Só hoje.'}</small></span><span className="btn-ouro">{aberta ? <>Entregar <b>+{PONTOS.espalhe}</b></> : 'Abrir a garrafa'}</span></>
        )}
      </button>
      {cena && <Cena dia={dia} verso={verso} jaAberta={aberta} jaFeita={feita} agir={agir} aoAbrir={() => { setAberta(true); try { localStorage.setItem(GUARDADA, dia); } catch { /* reabre lacrada, sem prejuízo */ } }} aoFechar={() => setCena(false)} />}
    </>
  );
}

type Passo = 'lacrada' | 'abrindo' | 'missao' | 'realizada';

function Cena({ dia, verso, jaAberta, jaFeita, agir, aoAbrir, aoFechar }: { dia: string; verso: VersoDoDia; jaAberta: boolean; jaFeita: boolean; agir: Agir; aoAbrir: () => void; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const [passo, setPasso] = useState<Passo>(jaAberta || jaFeita ? 'missao' : 'lacrada');
  const [recado, setRecado] = useState('');
  const [ganhou, setGanhou] = useState(false);
  const [cartao, setCartao] = useState(false);
  const { para, dica } = garrafaDoDia(dia);
  const link = `${location.origin}/palavra/${dia}`;
  const mensagem = `Li isto hoje e lembrei de você:\n\n${verso.text}\n${verso.reference}\n\n${link}`;

  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLElement>('.cena-lacrada .btn-ouro')?.focus(); }, []);
  useEffect(() => { if (passo !== 'lacrada') titulo.current?.focus({ preventScroll: true }); }, [passo]);

  const abrir = () => {
    setPasso('abrindo');
    navigator.vibrate?.(30);
    aoAbrir();
    setTimeout(() => setPasso('missao'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1300);
  };
  const entregar = async (texto: string) => {
    setRecado(texto);
    // Sem conexão o aviso do app explica, e a missão continua aberta.
    if (!jaFeita && !ganhou) {
      if (!(await agir('versiculoCompartilhar', { livro: verso.livro, capitulo: verso.capitulo, versiculo: verso.versiculo }))) return;
      setGanhou(true);
      navigator.vibrate?.([40, 60, 40]);
    }
    setPasso('realizada');
  };
  if (cartao) return <Partilhar titulo="Mandar como imagem" cartao={{ texto: verso.text, rodape: verso.reference }} mensagem={`Li isto hoje e lembrei de você:\n\n${verso.text}\n${verso.reference}`} aoPartilhar={() => { setCartao(false); void entregar('A imagem está pronta para a conversa.'); }} aoFechar={() => setCartao(false)} />;

  return (
    <dialog ref={ref} className={`cena ${passo}`} aria-label="Missão secreta" onClose={aoFechar}>
      <img className="cena-fundo" src="/marca/garrafa.webp" alt="" />
      <i className="cena-luz" aria-hidden="true" />
      <button type="button" className="icone cena-fechar" onClick={() => ref.current?.close()} aria-label="Fechar"><Icone nome="fecha" /></button>
      {(passo === 'lacrada' || passo === 'abrindo') && (
        <div className="cena-lacrada">
          <h2>Alguém precisa do que você acabou de ler</h2>
          <p>Quebre o lacre para descobrir quem.</p>
          <button type="button" className="btn-ouro" disabled={passo === 'abrindo'} onClick={abrir}>Quebrar o lacre</button>
        </div>
      )}
      {passo === 'missao' && (
        <div className="pergaminho">
          <p className="pergaminho-guia">Sua missão de hoje</p>
          <h2 ref={titulo} tabIndex={-1}>Mande esta Palavra para {para}</h2>
          <p>{dica}</p>
          <blockquote>{verso.text}<cite>{verso.reference}</cite></blockquote>
          <div className="saidas">
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer" onClick={() => void entregar('No WhatsApp, escolha a conversa e envie.')}>Enviar no WhatsApp</a>
            <div>
              <button type="button" className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(link); } catch { return setRecado('Não deu para copiar aqui. Use o WhatsApp.'); } void entregar('Link copiado. Agora é só colar na conversa.'); }}>Copiar link</button>
              <button type="button" className="btn-ghost" onClick={() => setCartao(true)}>Mandar imagem</button>
            </div>
          </div>
          {recado && <p role="status">{recado}</p>}
        </div>
      )}
      {passo === 'realizada' && (
        <div className="cena-realizada">
          <span className="selo grande" aria-hidden="true"><Icone nome="certo" tamanho={64} /></span>
          <h2 ref={titulo} tabIndex={-1}>Missão realizada</h2>
          <p role="status">{recado}</p>
          {ganhou && <p className="cena-pontos">+{PONTOS.espalhe} pontos</p>}
          <button type="button" className="btn-ouro" onClick={() => ref.current?.close()}>Concluir</button>
          <button type="button" className="btn-subtle" onClick={() => { setRecado(''); setPasso('missao'); }}>Mandar para mais alguém</button>
        </div>
      )}
    </dialog>
  );
}
