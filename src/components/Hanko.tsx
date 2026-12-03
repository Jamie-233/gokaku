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

export function Hanko({ mood = "neutral", className = "size-24" }: HankoProps) {
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden>
      <ellipse cx="50" cy="106" rx="30" ry="4" fill="currentColor" opacity="0.12" />
      <rect x="37" y="6" width="26" height="20" rx="9" fill="oklch(0.5 0.17 28)" />
      <rect x="42" y="22" width="16" height="8" rx="3" fill="oklch(0.5 0.17 28)" />
      <rect x="14" y="26" width="72" height="74" rx="30" fill="oklch(0.64 0.2 28)" />
      <path d="M26 44 q6 -12 20 -14" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="29" cy="66" rx="6" ry="3.6" fill="#ff9fb0" opacity="0.85" />
      <ellipse cx="71" cy="66" rx="6" ry="3.6" fill="#ff9fb0" opacity="0.85" />
      <Eyes mood={mood} />
      <Mouth mood={mood} />
      <text x="50" y="92" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" opacity="0.9" lang="ja">
        合
      </text>
      {mood === "sad" && <path d="M76 40 q4 7 0 10 q-4 -3 0 -10z" fill="#8fd3ff" />}
      {mood === "cheer" && (
        <g fill="oklch(0.85 0.17 90)">
          <path d="M88 20 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
          <path d="M10 30 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" />
        </g>
      )}
      {mood === "sleepy" && (
        <g fill="currentColor" opacity="0.55" fontWeight="700">
          <text x="80" y="24" fontSize="12">z</text>
          <text x="89" y="13" fontSize="9">z</text>
        </g>
      )}
    </svg>
  );
}
