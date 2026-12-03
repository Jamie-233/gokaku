export type HankoMood = "neutral" | "happy" | "cheer" | "sad" | "sleepy";

type HankoProps = {
  mood?: HankoMood;
  className?: string;
};

const RED = "#d7261e";
const RED_EDGE = "#8e1212";
const GOLD = "#f3c54f";
const INK = "#1d1416";

function Eyes({ mood }: { mood: HankoMood }) {
  if (mood === "happy" || mood === "cheer") {
    return (
      <g fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round">
        <path d="M31 70 q6 -7 12 0" />
        <path d="M57 70 q6 -7 12 0" />
      </g>
    );
  }
  if (mood === "sleepy") {
    return (
      <g fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round">
        <path d="M31 69 q6 5 12 0" />
        <path d="M57 69 q6 5 12 0" />
      </g>
    );
  }
  return (
    <g>
      <circle cx="37" cy="70" r="6" fill="#fff" stroke={INK} strokeWidth="1.8" />
      <circle cx="63" cy="70" r="6" fill="#fff" stroke={INK} strokeWidth="1.8" />
      <circle cx={mood === "sad" ? 37 : 38} cy={mood === "sad" ? 72 : 70} r="3.4" fill={INK} />
      <circle cx={mood === "sad" ? 63 : 64} cy={mood === "sad" ? 72 : 70} r="3.4" fill={INK} />
    </g>
  );
}

function Brows({ mood }: { mood: HankoMood }) {
  const d =
    mood === "sad"
      ? "M27 61 C32 57 39 58 44 62 M73 61 C68 57 61 58 56 62"
      : mood === "happy" || mood === "cheer"
        ? "M27 60 C32 54 39 54 44 58 M73 60 C68 54 61 54 56 58"
        : "M26 62 C31 57 39 57 45 63 M74 62 C69 57 61 57 55 63";
  return <path d={d} fill="none" stroke={INK} strokeWidth="4.6" strokeLinecap="round" />;
}

function Mouth({ mood }: { mood: HankoMood }) {
  switch (mood) {
    case "cheer":
      return <path d="M44 84 q6 8 12 0 z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />;
    case "happy":
      return <path d="M45 84 q5 5 10 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />;
    case "sad":
      return <path d="M45 87 q5 -4 10 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />;
    case "sleepy":
      return <ellipse cx="50" cy="85" rx="2.6" ry="2" fill={INK} />;
    default:
      return <path d="M46 85 h8" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />;
  }
}

export function Hanko({ mood = "neutral", className = "size-24" }: HankoProps) {
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden>
      <ellipse cx="50" cy="107" rx="32" ry="4" fill="currentColor" opacity="0.12" />
      <path
        d="M50 4 L58 12 C66 22 80 32 97 38 L93 45 C76 41 62 33 50 21 C38 33 24 41 7 45 L3 38 C20 32 34 22 42 12 Z"
        fill={RED}
        stroke={RED_EDGE}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M50 30 C75 30 90 48 90 69 C90 90 73 102 50 102 C27 102 10 90 10 69 C10 48 25 30 50 30 Z" fill={RED} stroke={RED_EDGE} strokeWidth="2" />
      <path d="M14 48 C30 41 70 41 86 48 L85 56 C70 50 30 50 15 56 Z" fill="#fff" stroke={RED_EDGE} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M83 50 L95 46 L91 54 L97 59 L84 56 Z" fill="#fff" stroke={RED_EDGE} strokeWidth="1.5" strokeLinejoin="round" />
      <text x="50" y="50.6" textAnchor="middle" fontSize="6.4" fontWeight="900" fill={RED} lang="ja">
        必勝
      </text>
      <path d="M21 56 C34 53 66 53 79 56 C83 70 77 89 50 91 C23 89 17 70 21 56 Z" fill="#fff8ef" />
      <Brows mood={mood} />
      <Eyes mood={mood} />
      <path
        d="M50 79 C44 76 36 76 30 81 C33 84 37 84 40 81 M50 79 C56 76 64 76 70 81 C67 84 63 84 60 81"
        fill="none"
        stroke={INK}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Mouth mood={mood} />
      <text x="50" y="100" textAnchor="middle" fontSize="10" fontWeight="900" fill={GOLD} lang="ja">
        合
      </text>
      {mood === "sad" && <path d="M78 62 q4 7 0 10 q-4 -3 0 -10z" fill="#8fd3ff" />}
      {mood === "cheer" && (
        <g fill={GOLD}>
          <path d="M90 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
          <path d="M9 18 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" />
        </g>
      )}
      {mood === "sleepy" && (
        <g fill="currentColor" opacity="0.55" fontWeight="700">
          <text x="84" y="28" fontSize="12">z</text>
          <text x="92" y="18" fontSize="9">z</text>
        </g>
      )}
    </svg>
  );
}
