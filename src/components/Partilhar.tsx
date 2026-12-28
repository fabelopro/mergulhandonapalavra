import { useEffect, useState } from 'react';
import { desenharCartao, type Cartao } from '../lib/cartao';
import { Gaveta } from './Gaveta';
import { Icone } from './brand';

/** Cartão pronto com as saídas: WhatsApp, compartilhar do aparelho, baixar e copiar. */
export function Partilhar({ titulo, cartao, mensagem, aoPartilhar, aoFechar }: { titulo: string; cartao: Cartao; mensagem: string; aoPartilhar?: () => void; aoFechar: () => void }) {
  const [imagem, setImagem] = useState<{ url: string; arquivo: File } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const completa = `${mensagem}\n\n${location.origin}`;
  useEffect(() => {
    let url = '';
    let vivo = true;
    desenharCartao(cartao).then((b) => {
      if (!vivo) return;
      url = URL.createObjectURL(b);
      setImagem({ url, arquivo: new File([b], 'mergulhando-na-palavra.png', { type: 'image/png' }) });
    }, () => vivo && setFalhou(true));
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, []);
  const doAparelho = imagem && typeof navigator.canShare === 'function' && navigator.canShare({ files: [imagem.arquivo] });
  return (
    <Gaveta titulo={titulo} aoFechar={aoFechar}>
      {falhou && <blockquote className="citado">{cartao.texto}</blockquote>}
      {!falhou && <div className="cartao-previa" aria-busy={!imagem}>{imagem && <img src={imagem.url} alt={`Cartão: ${cartao.texto}`} />}</div>}
      <div className="saidas">
        {doAparelho && <button type="button" className="btn" onClick={() => navigator.share({ files: [imagem.arquivo], text: completa }).then(() => aoPartilhar?.(), () => { /* a pessoa desistiu */ })}><Icone nome="enviar" tamanho={20} /> Compartilhar imagem</button>}
        <a className={doAparelho ? 'btn-ghost' : 'btn'} href={`https://wa.me/?text=${encodeURIComponent(completa)}`} target="_blank" rel="noopener noreferrer" onClick={() => aoPartilhar?.()}>Enviar no WhatsApp</a>
        {imagem && <a className="btn-ghost" href={imagem.url} download="mergulhando-na-palavra.png" onClick={() => aoPartilhar?.()}>Baixar imagem</a>}
        <button type="button" className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(completa); setCopiado(true); aoPartilhar?.(); } catch { setCopiado(false); } }}>{copiado ? 'Texto copiado' : 'Copiar texto'}</button>
      </div>
    </Gaveta>
  );
}
