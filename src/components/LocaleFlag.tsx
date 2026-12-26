import type { FlagCode } from "@/i18n/languages";

const US_STRIPES = [0, 2.46, 4.92, 7.38, 9.85, 12.31, 14.77];

const US_STARS: readonly [number, number][] = [
  [1.8, 1.6],
  [4.2, 1.6],
  [6.6, 1.6],
  [9.0, 1.6],
  [3.0, 3.4],
  [5.4, 3.4],
  [7.8, 3.4],
  [1.8, 5.2],
  [4.2, 5.2],
  [6.6, 5.2],
  [9.0, 5.2],
  [3.0, 7.0],
  [5.4, 7.0],
  [7.8, 7.0],
];

const CN_SMALL_STARS: readonly [number, number, number][] = [
  [8.2, 1.9, 23],
  [9.6, 3.6, 46],
  [9.6, 5.9, 0],
  [8.2, 7.6, 20],
];

function starPoints(cx: number, cy: number, outerRadius: number, rotationDeg = 0): string {
  const innerRadius = outerRadius * 0.382;
  const points: string[] = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = ((index * 36 - 90 + rotationDeg) * Math.PI) / 180;
    const x = (cx + Math.cos(angle) * radius).toFixed(2);
    const y = (cy + Math.sin(angle) * radius).toFixed(2);
    points.push(`${x},${y}`);
  }
  return points.join(" ");
}

function FlagArt({ flag }: { flag: FlagCode }) {
  if (flag === "JP") {
    return (
      <>
        <rect width="24" height="16" fill="#FFFFFF" />
        <circle cx="12" cy="8" r="4.6" fill="#BC002D" />
      </>
    );
  }
  if (flag === "US") {
    return (
      <>
        <rect width="24" height="16" fill="#FFFFFF" />
        {US_STRIPES.map((y) => (
          <rect key={y} y={y} width="24" height="1.23" fill="#B22234" />
        ))}
        <rect width="10.6" height="8.62" fill="#3C3B6E" />
        {US_STARS.map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.52" fill="#FFFFFF" />
        ))}
      </>
    );
  }
  if (flag === "CN") {
    return (
      <>
        <rect width="24" height="16" fill="#DE2910" />
        <polygon points={starPoints(4.2, 4.5, 2.3)} fill="#FFDE00" />
        {CN_SMALL_STARS.map(([cx, cy, rotation]) => (
          <polygon key={`${cx}-${cy}`} points={starPoints(cx, cy, 0.75, rotation)} fill="#FFDE00" />
        ))}
      </>
    );
  }
  return (
    <>
      <rect width="24" height="16" fill="#DA251D" />
      <polygon points={starPoints(12, 8.2, 4.6)} fill="#FFDE00" />
    </>
  );
}

export function LocaleFlag({ flag, className = "" }: { flag: FlagCode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden
      data-flag={flag}
      className={`block! h-4 w-6 shrink-0 rounded-[3px] shadow-[0_0_0_1px_var(--border-subtle)] ${className}`}
    >
      <FlagArt flag={flag} />
    </svg>
  );
}
