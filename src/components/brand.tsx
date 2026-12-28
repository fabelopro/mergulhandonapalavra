import { useId } from 'react';
import type { Crop } from '../lib/tipos';

/**
 * Marca do Mergulhando. O Mestre Mergulhador é o mascote e guia. O escafandro é
 * a moldura de cada mergulhador: fixa, só a foto dentro do vidro muda.
 */

const VIDRO = { cx: 484, cy: 455, r: 232 };
/** Em tamanho pequeno o vidro abre, para o rosto continuar reconhecível. */
const VIDRO_ABERTO = { ...VIDRO, r: 284 };
const PARAFUSOS = Array.from({ length: 8 }, (_, i) => {
  const angulo = ((22.5 + i * 45) * Math.PI) / 180;
  return [VIDRO.cx + 252 * Math.cos(angulo), VIDRO.cy + 252 * Math.sin(angulo)].map(Math.round);
});

const iniciais = (nome: string) => {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes.at(-1)![0] : '')).toUpperCase();
};

/** Posição da foto que cobre o vidro inteiro, com o enquadramento escolhido. */
function encaixe(crop: Crop | null, vidro: typeof VIDRO) {
  const { x, y, zoom, a } = crop ?? { x: 0, y: 0, zoom: 1, a: 1 };
  const lado = vidro.r * 2;
  const width = lado * zoom * Math.max(a, 1);
  const height = lado * zoom * Math.max(1 / a, 1);
  return { width, height, x: vidro.cx - width / 2 + (x * (width - lado)) / 2, y: vidro.cy - height / 2 + (y * (height - lado)) / 2 };
}

export function Helmet({ name, photo, crop = null, size = 44, level }: { name: string; photo: string | null; crop?: Crop | null; size?: number; level?: number }) {
  const id = useId();
  const ref = (parte: string) => `url(#${id}${parte})`;
  const vidro = size < 110 ? VIDRO_ABERTO : VIDRO;
  const abertura = vidro.r / VIDRO.r;
  return (
    <span className="helmet" style={{ width: size }} role="img" aria-label={name}>
      <svg viewBox="62 55 844 800" width={size} aria-hidden="true">
        <defs>
          <radialGradient id={`${id}casco`} cx="0.42" cy="0.32" r="0.78">
            <stop offset="0" stopColor="var(--casco-luz)" />
            <stop offset="0.55" stopColor="var(--casco)" />
            <stop offset="1" stopColor="var(--casco-sombra)" />
          </radialGradient>
          <linearGradient id={`${id}aro`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--aro-luz)" />
            <stop offset="1" stopColor="var(--aro)" />
          </linearGradient>
          <linearGradient id={`${id}metal`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#aab6cb" />
            <stop offset="0.45" stopColor="#ccd5e4" />
            <stop offset="1" stopColor="#97a6bf" />
          </linearGradient>
          <clipPath id={`${id}vidro`}><circle {...vidro} /></clipPath>
        </defs>
        <circle cx="484" cy="455" r="400" fill={ref('casco')} />
        <ellipse cx="342" cy="214" rx="146" ry="74" transform="rotate(-24 342 214)" fill="#fff" opacity="0.24" />
        {[62, 796].map((x) => (
          <g key={x}>
            <rect x={x} y="345" width="110" height="220" rx="52" fill={ref('metal')} />
            <circle cx={x + 55} cy="455" r="28" fill="#74869f" />
          </g>
        ))}
        <circle cx="484" cy="455" r={vidro.r + (vidro === VIDRO ? 40 : 36)} fill={ref('aro')} />
        {vidro === VIDRO && PARAFUSOS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="11" fill="var(--aro-sombra)" />)}
        <g clipPath={ref('vidro')}>
          <circle {...vidro} fill="#eaf1ff" />
          {photo ? (
            <image href={photo} {...encaixe(crop, vidro)} preserveAspectRatio="xMidYMid slice" />
          ) : (
            <text x="484" y="464" textAnchor="middle" dominantBaseline="central" fontSize={(iniciais(name).length > 1 ? 190 : 230) * abertura} fontWeight="800" fill="#071a3a">{iniciais(name)}</text>
          )}
          <ellipse cx="372" cy="300" rx="150" ry="62" transform="rotate(-28 372 300)" fill="#fff" opacity={photo && vidro !== VIDRO ? 0 : 0.18} />
        </g>
      </svg>
      {level != null && <span className="helmet-level">{level}</span>}
    </span>
  );
}

export const MESTRE = { src: '/marca/mestre-alta.webp', width: 704, height: 1082 };

/** O Mestre na água. A arte termina nas pernas, então a base sempre fica na borda da cena. */
export function Mestre({ altura = 220, children }: { altura?: number; children?: React.ReactNode }) {
  return (
    <div className="agua" style={{ height: altura }}>
      <i /><i /><i /><i /><i />
      <img {...MESTRE} alt="Mestre Mergulhador acenando, com a Bíblia na mão" />
      {children}
    </div>
  );
}

/** Capa enviada pela pessoa ou capa tipográfica com título legível. */
export function BookCover({ title, author, cover = null, large = false }: { title: string; author: string; cover?: string | null; large?: boolean }) {
  if (cover) return <img className={`cover-img${large ? ' cover-large' : ''}`} src={cover} alt="" />;
  // A maior palavra define o tamanho da letra, para o título nunca ser cortado no meio.
  const maior = (texto: string) => ({ '--n': Math.max(1, ...texto.split(/\s+/).map((p) => p.length)) }) as React.CSSProperties;
  const titulo = title.split(':')[0];
  const sobrenome = author.trim().split(/\s+/).at(-1) ?? '';
  return (
    <span className={`cover${large ? ' cover-large' : ''}`} aria-hidden="true">
      <span className="cover-rule" />
      <span className="cover-title" style={maior(titulo)}>{titulo}</span>
      <span className="cover-author" style={maior(sobrenome)}>{sobrenome}</span>
    </span>
  );
}

const TRACOS = {
  grade: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  enviar: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7h14v-7', marcador: 'M7 4h10v16l-5-4-5 4z', estrela: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z', sino: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', lugar: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', fixar: 'M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6',
  mais: 'M12 5v14M5 12h14', girar: 'M19 12a7 7 0 1 1-2.1-5M19 3.5V8h-4.5', menos: 'M5 12h14', busca: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', calendario: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  ordem: 'M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3', volta: 'M15 5l-7 7 7 7', avanca: 'M9 5l7 7-7 7', fecha: 'M6 6l12 12M18 6L6 18',
  codigo: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.5 9v6M16 9v6',
  camera: 'M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', lixo: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  olho: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', cadeado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', certo: 'M5 12.5l4.5 4.5L19 7.5',
} as const;

export const Icone = ({ nome, tamanho = 22 }: { nome: keyof typeof TRACOS; tamanho?: number }) => (
  <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACOS[nome]} /></svg>
);
