import { useEffect, useRef, useState } from 'react';
import { agenda, FORMATOS_DE_EVENTO, type ItemDaAgenda } from '../lib/eventos';
import type { AppState } from '../lib/tipos';
import { Data, periodo } from './Eventos';
import { Mestre } from './brand';
import { Setas } from './Setas';

export type Abrir = (tipo: 'evento' | 'curso', id: string) => void;

const Agendado = ({ i }: { i: ItemDaAgenda }) => {
  const { title, cover } = i.tipo === 'evento' ? i.e : i.c;
  return (
    <span className={`slide-evento${cover ? ' com-capa' : ''}`} style={cover ? { backgroundImage: `url("${cover}")` } : undefined}>
      {i.inicio && <Data inicio={i.inicio} />}
      <span><strong>{title}</strong><small>{[i.formato && FORMATOS_DE_EVENTO[i.formato][0], i.inicio && periodo(i.inicio, i.tipo === 'evento' ? i.e.end : null)].filter(Boolean).join(' · ')}</small></span>
    </span>
  );
};

/** Logo após o Olá. Mostra os banners do painel; sem nenhum, os próximos eventos. */
export function Banners({ state, abrir }: { state: AppState; abrir: Abrir }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [atual, setAtual] = useState(0);
  const [parado, setParado] = useState(false);
  const slides = state.banners.length
    ? state.banners.filter((b) => b.target !== 'loja' || state.store).map((b) => {
        const foto = <img src={b.image} alt={b.title} />;
        const link = b.target === 'link' ? b.ref : b.target === 'loja' ? state.store! : '';
        if (link) return <a key={b.id} href={link} target="_blank" rel="noopener noreferrer">{foto}</a>;
        if (b.target === 'evento' || b.target === 'curso') return <button key={b.id} onClick={() => abrir(b.target as 'evento', b.ref)}>{foto}</button>;
        return <div key={b.id}>{foto}</div>;
      })
    : agenda(state).slice(0, 4).map((i) => <button key={i.tipo + (i.tipo === 'evento' ? i.e.id : i.c.id)} onClick={() => abrir(i.tipo, i.tipo === 'evento' ? i.e.id : i.c.id)}><Agendado i={i} /></button>);
  if (!slides.length && state.user.role === 'master') slides.push(<a key="novo" href="/painel?secao=inicio"><span className="slide-evento convite-banner"><span><strong>Seu banner aparece aqui</strong><small>Criar no painel</small></span><Mestre altura={170} /></span></a>);

  const ir = (n: number) => { const t = trilho.current; t?.scrollTo({ left: n * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  // Passa sozinho até a pessoa tocar.
  useEffect(() => {
    if (parado || slides.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const relogio = setInterval(() => { if (!document.hidden) ir((atual + 1) % slides.length); }, 6000);
    return () => clearInterval(relogio);
  }, [parado, atual, slides.length]);
  if (!slides.length) return null;
  return (
    <section className="banners" aria-label="Destaques" onPointerDown={() => setParado(true)} onFocus={() => setParado(true)} onMouseEnter={() => setParado(true)}>
      <Setas trilho={trilho} itens={slides.length} />
      <div ref={trilho} className="banners-trilho" onScroll={(e) => setAtual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{slides}</div>
      {slides.length > 1 && <div className="banners-pontos">{slides.map((_, i) => <button key={i} aria-label={`Destaque ${i + 1} de ${slides.length}`} aria-current={i === atual || undefined} onClick={() => ir(i)}><i /></button>)}</div>}
    </section>
  );
}
