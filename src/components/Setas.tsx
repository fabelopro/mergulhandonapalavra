import { useEffect, useState, type RefObject } from 'react';
import { Icone } from './brand';

/** Com mouse não dá para arrastar com o dedo: as setas passam o carrossel e somem quando tudo cabe. */
export function Setas({ trilho, itens }: { trilho: RefObject<HTMLElement | null>; itens: number }) {
  const [pode, setPode] = useState({ antes: false, depois: false });
  useEffect(() => {
    const t = trilho.current;
    if (!t) return;
    const ver = () => setPode({ antes: t.scrollLeft > 4, depois: t.scrollLeft + t.clientWidth < t.scrollWidth - 4 });
    ver();
    t.addEventListener('scroll', ver, { passive: true });
    const tamanho = new ResizeObserver(ver);
    tamanho.observe(t);
    return () => { t.removeEventListener('scroll', ver); tamanho.disconnect(); };
  }, [itens]);
  const ir = (lado: number) => {
    const t = trilho.current!;
    const passo = (t.children[0] as HTMLElement).offsetWidth;
    t.scrollBy({ left: lado * passo * Math.max(1, Math.floor(t.clientWidth / passo) - 1 || 1), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  if (!pode.antes && !pode.depois) return null;
  return (
    <div className="setas">
      <button type="button" aria-label="Anteriores" disabled={!pode.antes} onClick={() => ir(-1)}><Icone nome="volta" tamanho={20} /></button>
      <button type="button" aria-label="Próximos" disabled={!pode.depois} onClick={() => ir(1)}><Icone nome="avanca" tamanho={20} /></button>
    </div>
  );
}
