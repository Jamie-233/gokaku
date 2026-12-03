export type HankoMood = "neutral" | "happy" | "cheer" | "sad" | "sleepy";

type HankoProps = {
  mood?: HankoMood;
  className?: string;
};

function Eyes({ mood }: { mood: HankoMood }) {
  if (mood === "happy" || mood === "cheer") {
    return (
      <g fill="none" stroke="#2a1a1f" strokeWidth="3.2" strokeLinecap="round">
        <path d="M33 56 q5 -6 10 0" />
        <path d="M57 56 q5 -6 10 0" />
      </g>
    );
  }
  if (mood === "sleepy") {
    return (
      <g fill="none" stroke="#2a1a1f" strokeWidth="3.2" strokeLinecap="round">
        <path d="M33 56 q5 4 10 0" />
        <path d="M57 56 q5 4 10 0" />
      </g>
    );
  }
  return (
    <g fill="#2a1a1f">
      <ellipse cx="38" cy="55" rx="3.6" ry="4.4" />
      <ellipse cx="62" cy="55" rx="3.6" ry="4.4" />
      <circle cx="39.2" cy="53.4" r="1.2" fill="#fff" />
      <circle cx="63.2" cy="53.4" r="1.2" fill="#fff" />
    </g>
  );
}

function Mouth({ mood }: { mood: HankoMood }) {
  switch (mood) {
    case "cheer":
      return <path d="M42 66 q8 11 16 0 z" fill="#2a1a1f" stroke="#2a1a1f" strokeWidth="2" strokeLinejoin="round" />;
    case "happy":
      return <path d="M43 66 q7 7 14 0" fill="none" stroke="#2a1a1f" strokeWidth="3" strokeLinecap="round" />;
    case "sad":
      return <path d="M44 70 q6 -6 12 0" fill="none" stroke="#2a1a1f" strokeWidth="3" strokeLinecap="round" />;
    case "sleepy":
      return <ellipse cx="50" cy="68" rx="3" ry="2.4" fill="#2a1a1f" />;
    default:
      return <path d="M45 66 q5 4 10 0" fill="none" stroke="#2a1a1f" strokeWidth="3" strokeLinecap="round" />;
  }
}

const RED = "oklch(0.56 0.21 27)";
const RED_DARK = "oklch(0.45 0.17 27)";
const GOLD = "oklch(0.86 0.14 85)";
const INK = "#2a1a1f";

export function Hanko({ mood = "neutral", className = "size-24" }: HankoProps) {
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden>
      <ellipse cx="50" cy="106" rx="30" ry="4" fill="currentColor" opacity="0.12" />
      <path d="M50 8 C79 8 94 33 93 61 C92 89 74 103 50 103 C26 103 8 89 7 61 C6 33 21 8 50 8 Z" fill={RED} />
      <path d="M50 103 C74 103 92 89 93 61 C90 84 72 97 50 97 C28 97 10 84 7 61 C8 89 26 103 50 103 Z" fill={RED_DARK} opacity="0.55" />
      <path d="M19 40 q5 -18 24 -25" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="50" cy="45" rx="27" ry="22" fill="#fff8f0" stroke={GOLD} strokeWidth="2.5" />
      <g fill="none" stroke={INK} strokeLinecap="round">
        <path d="M30 34 q7 -6 15 -1" strokeWidth="4" />
        <path d="M55 33 q8 -5 15 1" strokeWidth="4" />
        <path d="M27 47 q-1 7 4 12" strokeWidth="2.2" />
        <path d="M73 47 q1 7 -4 12" strokeWidth="2.2" />
      </g>
      <g transform="translate(0 -10)">
        <ellipse cx="33" cy="64" rx="4.5" ry="2.8" fill="#ff9fb0" opacity="0.8" />
        <ellipse cx="67" cy="64" rx="4.5" ry="2.8" fill="#ff9fb0" opacity="0.8" />
        <Eyes mood={mood} />
        <Mouth mood={mood} />
      </g>
      <g fill="none" stroke={GOLD} strokeWidth="2" strokeLinecap="round" opacity="0.9">
        <path d="M17 74 q5 8 13 11" />
        <path d="M83 74 q-5 8 -13 11" />
      </g>
      <text x="50" y="93" textAnchor="middle" fontSize="22" fontWeight="900" fill={GOLD} lang="ja">
        合
      </text>
      {mood === "sad" && <path d="M77 36 q4 7 0 10 q-4 -3 0 -10z" fill="#8fd3ff" />}
      {mood === "cheer" && (
        <g fill="oklch(0.85 0.17 90)">
          <path d="M90 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
          <path d="M9 22 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" />
        </g>
      )}
      {mood === "sleepy" && (
        <g fill="currentColor" opacity="0.55" fontWeight="700">
          <text x="82" y="20" fontSize="12">z</text>
          <text x="91" y="10" fontSize="9">z</text>
        </g>
      )}
    </svg>
  );
}
