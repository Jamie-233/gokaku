export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={`shrink-0 transition-transform duration-300 group-hover:-rotate-6 ${className}`}>
      <path
        d="M50 3 L58 11 C66 21 80 31 97 37 L93 44 C76 40 62 32 50 20 C38 32 24 40 7 44 L3 37 C20 31 34 21 42 11 Z"
        fill="#d7261e"
        stroke="#8e1212"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M50 28 C75 28 90 46 90 67 C90 88 73 99 50 99 C27 99 10 88 10 67 C10 46 25 28 50 28 Z" fill="#d7261e" stroke="#8e1212" strokeWidth="2" />
      <path d="M14 46 C30 39 70 39 86 46 L85 54 C70 48 30 48 15 54 Z" fill="#fff" stroke="#8e1212" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M83 48 L95 44 L91 52 L97 57 L84 54 Z" fill="#fff" stroke="#8e1212" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M22 53 C34 50 66 50 78 53 C82 66 76 82 50 84 C24 82 18 66 22 53 Z" fill="#fff8ef" />
      <path d="M26 59 C31 54 39 54 45 59 M74 59 C69 54 61 54 55 59" fill="none" stroke="#1d1416" strokeWidth="4.6" strokeLinecap="round" />
      <circle cx="37" cy="66" r="6" fill="#fff" stroke="#1d1416" strokeWidth="1.8" />
      <circle cx="37" cy="66" r="3.4" fill="#1d1416" />
      <circle cx="63" cy="66" r="6" fill="#fff" stroke="#1d1416" strokeWidth="1.8" />
      <circle cx="63" cy="66" r="3.4" fill="#1d1416" />
      <path
        d="M50 75 C44 72 36 72 30 77 C33 80 37 80 40 77 M50 75 C56 72 64 72 70 77 C67 80 63 80 60 77"
        fill="none"
        stroke="#1d1416"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x="50" y="96" textAnchor="middle" fontSize="12" fontWeight="900" fill="#f3c54f" lang="ja">
        合
      </text>
    </svg>
  );
}
