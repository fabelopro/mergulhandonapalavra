/**
 * Marca do Mergulhando: escafandro (máscara da foto do usuário),
 * mestre mergulhador (mascote) e capa tipográfica de livro.
 * Desenho próprio em SVG, cores só dos tokens (via currentColor/vars).
 */

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

/** Escafandro ampliado: moldura fixa, só a foto muda dentro do vidro. */
export function Helmet({
  name,
  photo,
  size = 44,
  level,
}: {
  name: string;
  photo: string | null;
  size?: number;
  level?: number;
}) {
  const uid = `glass-${name.replace(/\W/g, '')}-${size}`;
  return (
    <span className="helmet" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100" width={size} height={size} role="presentation">
        <defs>
          <clipPath id={uid}>
            <circle cx="50" cy="52" r="27" />
          </clipPath>
        </defs>
        {/* capacete */}
        <path
          d="M50 6c24 0 40 16 40 40v14c0 6-4 10-10 10H20c-6 0-10-4-10-10V46C10 22 26 6 50 6z"
          fill="var(--action)"
        />
        <path d="M10 62h80v6H10z" fill="var(--gold)" />
        <rect x="34" y="74" width="32" height="10" rx="4" fill="var(--abyss)" opacity="0.85" />
        {/* rebites */}
        {[18, 82].map((x) => (
          <circle key={x} cx={x} cy="34" r="3" fill="var(--gold)" />
        ))}
        {/* vidro */}
        <circle cx="50" cy="52" r="29" fill="var(--gold)" />
        <circle cx="50" cy="52" r="27" fill="var(--glass)" />
        {photo ? (
          <image
            href={photo}
            x="23"
            y="25"
            width="54"
            height="54"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${uid})`}
          />
        ) : (
          <text
            x="50"
            y="60"
            textAnchor="middle"
            fontSize="22"
            fontWeight="700"
            fill="var(--action)"
            fontFamily="inherit"
          >
            {initials(name)}
          </text>
        )}
        {/* reflexo sutil */}
        <ellipse cx="40" cy="40" rx="12" ry="7" fill="#ffffff" opacity="0.28" transform="rotate(-24 40 40)" />
      </svg>
      {level != null && <span className="helmet-level">{level}</span>}
    </span>
  );
}

/** Mestre mergulhador: mascote quente e latinizado, com livro. */
export function Mascot({ size = 120 }: { size?: number }) {
  return (
    <svg viewBox="0 0 160 160" width={size} height={size} role="img" aria-label="Mestre mergulhador">
      {/* bolhas */}
      {[
        [22, 34, 5],
        [34, 18, 3.5],
        [132, 26, 4.5],
        [142, 46, 3],
        [124, 12, 2.6],
      ].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke="var(--water)" strokeWidth="2" opacity="0.8" />
      ))}
      {/* corpo: roupa clássica azul */}
      <path d="M48 156c0-30 14-46 32-46s32 16 32 46z" fill="var(--action)" />
      <path d="M48 156c0-30 14-46 32-46v46z" fill="var(--abyss)" opacity="0.18" />
      <rect x="72" y="112" width="16" height="44" fill="var(--gold)" opacity="0.9" />
      {/* braços */}
      <path d="M52 122c-12 6-18 16-18 28l14 4c2-10 6-16 12-20z" fill="var(--action)" />
      <path d="M108 122c12 6 18 16 18 28l-14 4c-2-10-6-16-12-20z" fill="var(--action)" />
      {/* livro aberto */}
      <path d="M80 128c-8-6-20-7-30-3v26c10-4 22-3 30 3 8-6 20-7 30-3v-26c-10-4-22-3-30 3z" fill="#ffffff" stroke="var(--border)" />
      <path d="M80 128v26" stroke="var(--border)" strokeWidth="2" />
      {[134, 141, 148].map((y) => (
        <g key={y} stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" opacity="0.65">
          <path d={`M58 ${y}h14`} />
          <path d={`M88 ${y}h14`} />
        </g>
      ))}
      {/* mãos: pele morena */}
      <circle cx="46" cy="150" r="7" fill="#a9714b" />
      <circle cx="114" cy="150" r="7" fill="#a9714b" />
      {/* cabeça */}
      <circle cx="80" cy="76" r="34" fill="#b57a52" />
      {/* cabelo escuro */}
      <path d="M46 72c0-22 14-36 34-36s34 14 34 36c0-4-2-14-8-20-10 4-42 4-52 0-6 6-8 16-8 20z" fill="#2a1c12" />
      {/* rosto acolhedor */}
      <circle cx="68" cy="78" r="3.4" fill="#2a1c12" />
      <circle cx="92" cy="78" r="3.4" fill="#2a1c12" />
      <path d="M70 92c6 6 14 6 20 0" fill="none" stroke="#2a1c12" strokeWidth="3" strokeLinecap="round" />
      <circle cx="58" cy="88" r="5" fill="#c98a5e" opacity="0.8" />
      <circle cx="102" cy="88" r="5" fill="#c98a5e" opacity="0.8" />
      {/* barba curta */}
      <path d="M58 96c6 12 38 12 44 0-2 14-12 20-22 20S60 110 58 96z" fill="#2a1c12" opacity="0.9" />
      {/* escafandro aberto ao lado da cabeça: aro dourado */}
      <path d="M40 108a46 46 0 0 1 80 0" fill="none" stroke="var(--gold)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="40" cy="108" r="6" fill="var(--gold)" />
      <circle cx="120" cy="108" r="6" fill="var(--gold)" />
    </svg>
  );
}

/** Capa tipográfica: título legível e autor, nunca bloco de cor. */
export function BookCover({ title, author, large = false }: { title: string; author: string; large?: boolean }) {
  const short = title.split(':')[0];
  const surname = author.trim().split(/\s+/).slice(-1)[0];
  return (
    <span className={`cover${large ? ' cover-large' : ''}`} aria-hidden="true">
      <span className="cover-rule" />
      <span className="cover-title">{short}</span>
      <span className="cover-author">{surname}</span>
    </span>
  );
}
