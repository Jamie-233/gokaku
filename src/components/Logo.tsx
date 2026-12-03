export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={`shrink-0 transition-transform duration-300 group-hover:-rotate-6 ${className}`}>
      <rect width="120" height="120" rx="28" fill="#c8202a" />
      <path d="M60 14 C86 14 100 36 100 64 C100 92 82 106 60 106 C38 106 20 92 20 64 C20 36 34 14 60 14 Z" fill="#fff4e8" stroke="#f2c14e" strokeWidth="3" />
      <path d="M36 46 L60 30 L84 46" fill="none" stroke="#1d1416" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="49" cy="58" r="7" fill="none" stroke="#1d1416" strokeWidth="3" />
      <circle cx="71" cy="58" r="7" fill="#1d1416" />
      <rect x="44" y="74" width="32" height="20" rx="4" fill="none" stroke="#c8202a" strokeWidth="5.5" />
    </svg>
  );
}
