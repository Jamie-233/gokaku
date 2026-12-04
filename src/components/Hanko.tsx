export type HankoMood = "neutral" | "happy" | "cheer" | "sad" | "sleepy";

const INK = "#1C2333";
const GOLD = "#FBBF24";

function Eyes({ mood }: { mood: HankoMood }) {
  if (mood === "happy" || mood === "cheer") {
    return (
      <>
        <path d="M20.5 31q4-4.5 8 0M35.5 31q4-4.5 8 0" stroke={INK} strokeWidth="2.8" strokeLinecap="round" fill="none" />
      </>
    );
  }
  if (mood === "sleepy") {
    return (
      <>
        <path d="M20.5 31h8M35.5 31h8" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </>
    );
  }
  return (
    <>
      <circle cx="24.5" cy="30" r="4.8" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
      <circle cx="39.5" cy="30" r="4.8" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
      <circle cx="25" cy={mood === "sad" ? 31.2 : 30} r="2.7" fill={INK} />
      <circle cx="39" cy={mood === "sad" ? 31.2 : 30} r="2.7" fill={INK} />
      <circle cx="26" cy={mood === "sad" ? 30.2 : 29} r="0.95" fill="#FFFFFF" />
      <circle cx="40" cy={mood === "sad" ? 30.2 : 29} r="0.95" fill="#FFFFFF" />
    </>
  );
}

function Mouth({ mood }: { mood: HankoMood }) {
  if (mood === "cheer") {
    return <path d="M26.5 35.5q5.5 5.5 11 0Z" fill="#E1312F" stroke={INK} strokeWidth="2" strokeLinejoin="round" />;
  }
  if (mood === "happy") {
    return <path d="M27.5 36.2q4.5 4 9 0" stroke={INK} strokeWidth="2.5" strokeLinecap="round" fill="none" />;
  }
  if (mood === "sad") {
    return <path d="M28.5 38.5q3.5-2.8 7 0" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
  }
  if (mood === "sleepy") {
    return <circle cx="32" cy="37.5" r="2.2" fill={INK} />;
  }
  return <path d="M28 36.8q4 3 8 0" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />;
}

function Accent({ mood }: { mood: HankoMood }) {
  if (mood === "cheer") {
    return (
      <g fill={GOLD} stroke={INK} strokeWidth="1.2" strokeLinejoin="round">
        <path d="M56 4l1.5 3.5 3.5 1.5-3.5 1.5L56 14l-1.5-3.5L51 9l3.5-1.5L56 4Z" />
        <path d="M8 9l1.1 2.4 2.4 1.1-2.4 1.1L8 16l-1.1-2.4L4.5 12.5l2.4-1.1L8 9Z" />
      </g>
    );
  }
  if (mood === "happy") {
    return (
      <path d="M56 7l1.3 3 3 1.3-3 1.3-1.3 3-1.3-3-3-1.3 3-1.3L56 7Z" fill={GOLD} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    );
  }
  if (mood === "sad") {
    return <path d="M50 28q3.5 5.5 0 8.5q-3.5-3 0-8.5Z" fill="#60A5FA" stroke={INK} strokeWidth="1.3" />;
  }
  if (mood === "sleepy") {
    return (
      <g fill={INK} opacity="0.65" fontWeight="800">
        <text x="51" y="15" fontSize="9">z</text>
        <text x="57" y="9" fontSize="7">z</text>
      </g>
    );
  }
  return null;
}

export function Hanko({ mood = "neutral", className = "size-24" }: { mood?: HankoMood; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={`inline-block overflow-visible ${className}`} aria-hidden>
      <path d="M32 5C17 5 7 18 7 35c0 16 10 24 25 24s25-8 25-24C57 18 47 5 32 5Z" fill="#E1312F" />
      <path d="M32 7.5c-11.5 0-19.5 8.5-21.5 21 3.5-8 11-13 21.5-13s18 5 21.5 13C51.5 16 43.5 7.5 32 7.5Z" fill="#F25A55" opacity="0.45" />
      <path d="M12.5 46.5C16.5 54 23.5 57.5 32 57.5S47.5 54 51.5 46.5C46 51 39.5 53 32 53s-14-2-19.5-6.5Z" fill="#B81D20" opacity="0.45" />
      <path d="M32 5C17 5 7 18 7 35c0 16 10 24 25 24s25-8 25-24C57 18 47 5 32 5Z" stroke={INK} strokeWidth="3" />
      <path d="M19.5 49.5Q32 54.5 44.5 49.5" stroke={GOLD} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M32 45.5l3 3.5-3 3.5-3-3.5 3-3.5Z" fill={GOLD} />
      <path d="M32 16c-11 0-17 6-17 14s6 13 17 13 17-5 17-13-6-14-17-14Z" fill="#FFF8EE" stroke={INK} strokeWidth="2.5" />
      <path
        d={mood === "sad" ? "M20 22.5q4.5 2.5 9 1M35 23.5q4.5 1.5 9-1" : "M20 23.5q4.5-4 9-1M35 22.5q4.5-3 9 1"}
        stroke={INK}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <Eyes mood={mood} />
      <circle cx="19" cy="35" r="2.1" fill="#F25A55" opacity="0.35" />
      <circle cx="45" cy="35" r="2.1" fill="#F25A55" opacity="0.35" />
      <Mouth mood={mood} />
      <Accent mood={mood} />
    </svg>
  );
}
