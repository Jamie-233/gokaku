import type { DarumaStage } from "@/practice/play";

const INK = "#2b1d1a";
const GOLD = "#f3c54f";
const FACE = "#fff7ec";

type DarumaProps = DarumaStage & {
  color?: string;
  happy?: boolean;
  className?: string;
};

function Pupil({ cx }: { cx: number }) {
  return (
    <g className="origin-center animate-ink [transform-box:fill-box]">
      <circle cx={cx} cy={52} r={6} fill={INK} />
      <circle cx={cx + 2} cy={50} r={1.8} fill="#fff" />
    </g>
  );
}

export function Daruma({ leftEye, rightEye, glow, color = "#d62b2b", happy = false, className = "size-24" }: DarumaProps) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <path
        d="M60 8C30 8 14 36 14 68c0 30 20 46 46 46s46-16 46-46C106 36 90 8 60 8Z"
        fill={color}
        stroke={glow >= 3 ? GOLD : INK}
        strokeWidth={glow >= 3 ? 5 : 3}
      />
      {glow >= 1 && <path d="M30 96c18 8 42 8 60 0" fill="none" stroke={GOLD} strokeWidth={4} strokeLinecap="round" />}
      <ellipse cx={60} cy={52} rx={30} ry={26} fill={FACE} stroke={glow >= 2 ? GOLD : INK} strokeWidth={glow >= 2 ? 4 : 2.5} />
      <path d="M36 40q8-7 16 0M68 40q8-7 16 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <circle cx={44} cy={52} r={10} fill="#fff" stroke={INK} strokeWidth={2.5} />
      <circle cx={76} cy={52} r={10} fill="#fff" stroke={INK} strokeWidth={2.5} />
      {leftEye && <Pupil cx={44} />}
      {rightEye && <Pupil cx={76} />}
      <path d="M38 66q9 4 16-1M82 66q-9 4-16-1" fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
      <path
        d={happy ? "M52 71q8 7 16 0" : "M54 73q6-3 12 0"}
        fill="none"
        stroke={INK}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <text x={60} y={101} textAnchor="middle" fontSize={15} fontWeight={700} fill={glow >= 1 ? GOLD : "#ffffffcc"}>
        合
      </text>
    </svg>
  );
}
