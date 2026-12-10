/**
 * Visuel du héros : chaque abonnement est un fil qui draine le compte.
 * Les fils « fuite » sont en plasma ; l'un d'eux est tranché (résilié) : plus rien n'y coule.
 * Purement décoratif (aria-hidden), marques et montants FICTIFS.
 */
interface Thread {
  name: string;
  price: string;
  tag?: string;
  kind: 'normal' | 'leak' | 'cut';
}

const THREADS: Thread[] = [
  { name: 'StreamFlix', price: '15,99 €/mois', tag: '+18 %', kind: 'leak' },
  { name: 'MusicBox', price: '10,99 € ×2', tag: 'doublon', kind: 'leak' },
  { name: 'GymPlus', price: '29,90 €/mois', tag: 'résilié', kind: 'cut' },
  { name: 'NewsDaily', price: '0 € → 7,99 €', tag: 'essai', kind: 'leak' },
  { name: 'CloudDrive+', price: '2,99 €/mois', kind: 'normal' },
];

const CHIP_W = 168;
const CHIP_H = 44;
const CORE = { x: 452, y: 232 };
const CUT_AT = 0.5;

function rowY(i: number): number {
  return 26 + i * 84;
}

function bezier(t: number, p0: number, p1: number, p2: number, p3: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

export function HeroThreads() {
  return (
    <svg className="threads" viewBox="0 0 540 470" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="t-normal" x1="0" x2="1">
          <stop offset="0" stopColor="#8f80ff" stopOpacity="0.25" />
          <stop offset="1" stopColor="#8f80ff" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="t-leak" x1="0" x2="1">
          <stop offset="0" stopColor="#ff5c93" stopOpacity="0.25" />
          <stop offset="1" stopColor="#ff5c93" stopOpacity="0.95" />
        </linearGradient>
        <radialGradient id="t-core">
          <stop offset="0" stopColor="#d4ff3a" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#8f80ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#05060b" stopOpacity="0" />
        </radialGradient>
        <filter id="t-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {THREADS.map((t, i) => {
        const y0 = rowY(i) + CHIP_H / 2;
        const x0 = CHIP_W + 4;
        const c1x = x0 + 120;
        const c2x = CORE.x - 140;
        const d = `M${x0} ${y0} C ${c1x} ${y0}, ${c2x} ${CORE.y}, ${CORE.x - 30} ${CORE.y}`;
        const stroke = t.kind === 'normal' ? 'url(#t-normal)' : t.kind === 'leak' ? 'url(#t-leak)' : '#5a5f7d';
        const cx = bezier(CUT_AT, x0, c1x, c2x, CORE.x - 30);
        const cy = bezier(CUT_AT, y0, y0, CORE.y, CORE.y);
        return (
          <g key={t.name}>
            {t.kind === 'cut' ? (
              <>
                <path className="thread" d={d} stroke={stroke} pathLength={100} strokeDasharray="44 14 42" strokeOpacity="0.8" />
                <g className="cut-group">
                  <circle cx={cx} cy={cy} r="14" fill="#d4ff3a" opacity="0.18" filter="url(#t-glow)" />
                  <path d={`M${cx - 9} ${cy + 12} L${cx + 9} ${cy - 12}`} stroke="#d4ff3a" strokeWidth="3" strokeLinecap="round" />
                </g>
              </>
            ) : (
              <>
                <path className="thread" d={d} stroke={stroke} />
                <path
                  className={`flow${i % 2 ? ' slow' : ''}`}
                  d={d}
                  stroke={t.kind === 'leak' ? '#ff9dbf' : '#c9c1ff'}
                />
              </>
            )}
            <g className={`chip${t.kind === 'leak' ? ' leak' : ''}`}>
              <rect x="2" y={rowY(i)} width={CHIP_W} height={CHIP_H} rx="13" />
              <text x="18" y={rowY(i) + 19}>
                {t.name}
              </text>
              <text className="price" x="18" y={rowY(i) + 34}>
                {t.price}
              </text>
              {t.tag && (
                <text className={`tag${t.kind === 'cut' ? ' ok' : ''}`} x={CHIP_W - 10} y={rowY(i) + 19} textAnchor="end">
                  {t.tag}
                </text>
              )}
            </g>
          </g>
        );
      })}

      <circle cx={CORE.x} cy={CORE.y} r="86" fill="url(#t-core)" opacity="0.6" />
      <circle cx={CORE.x} cy={CORE.y} r="32" fill="#0a0c16" stroke="#d4ff3a" strokeWidth="1.5" />
      <text x={CORE.x} y={CORE.y + 8} textAnchor="middle" fill="#d4ff3a" style={{ font: '700 22px var(--font-display)' }}>
        €
      </text>
      <text className="core-label" x={CORE.x} y={CORE.y + 58} textAnchor="middle">
        VOTRE COMPTE
      </text>
    </svg>
  );
}
