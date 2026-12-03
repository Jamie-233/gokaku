import Image from "next/image";
import daruma from "@/assets/brand/daruma.svg";

export type HankoMood = "neutral" | "happy" | "cheer" | "sad" | "sleepy";

const GOLD = "#f3c54f";

function Accent({ mood }: { mood: HankoMood }) {
  if (mood === "cheer") {
    return (
      <g fill={GOLD}>
        <path d="M88 8 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" />
        <path d="M10 16 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" />
      </g>
    );
  }
  if (mood === "happy") {
    return <path d="M90 14 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z" fill={GOLD} />;
  }
  if (mood === "sad") {
    return <path d="M84 40 q5 8 0 12 q-5 -4 0 -12z" fill="#8fd3ff" />;
  }
  if (mood === "sleepy") {
    return (
      <g fill="currentColor" opacity="0.6" fontWeight="700">
        <text x="84" y="22" fontSize="12">z</text>
        <text x="93" y="12" fontSize="9">z</text>
      </g>
    );
  }
  return null;
}

export function Hanko({ mood = "neutral", className = "size-24" }: { mood?: HankoMood; className?: string }) {
  return (
    <span aria-hidden className={`relative inline-block ${className}`}>
      <Image src={daruma} alt="" unoptimized className="size-full object-contain" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        <Accent mood={mood} />
      </svg>
    </span>
  );
}
