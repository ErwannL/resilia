/** Logo RÉSILIA : un cycle (l'abonnement) tranché net par un trait volt. */
export function LogoMark({ title }: { title?: string }) {
  return (
    <svg viewBox="0 0 32 32" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id="logo-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8f80ff" />
          <stop offset="1" stopColor="#ff5c93" />
        </linearGradient>
      </defs>
      <circle
        cx="16"
        cy="16"
        r="11"
        fill="none"
        stroke="url(#logo-ring)"
        strokeWidth="3.2"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray="80 20"
        transform="rotate(-32 16 16)"
      />
      <path d="M21.5 3.5 L29 13" stroke="#d4ff3a" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3" fill="#d4ff3a" />
    </svg>
  );
}
