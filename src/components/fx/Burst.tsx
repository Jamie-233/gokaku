"use client";

import { useMemo, type CSSProperties } from "react";

const COLORS = ["#ff6b81", "#ffd166", "#06d6a0", "#4cc9f0", "#9b5de5", "#ff9f1c"];

type BurstProps = {
  count?: number;
  seed: number;
};

export function Burst({ count = 26, seed }: BurstProps) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2 + ((seed * 7 + index) % 5) * 0.12;
        const distance = 70 + ((seed * 13 + index * 31) % 70);
        return {
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 30,
          rotate: (index * 47 + seed * 11) % 360,
          color: COLORS[(index + seed) % COLORS.length],
          round: index % 3 === 0,
          delay: (index % 6) * 12,
        };
      }),
    [count, seed],
  );

  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
      {pieces.map((piece, index) => (
        <span
          key={index}
          className={`absolute h-2.5 w-1.5 animate-burst ${piece.round ? "rounded-full" : "rounded-[2px]"}`}
          style={
            {
              backgroundColor: piece.color,
              animationDelay: `${piece.delay}ms`,
              "--burst-x": `${piece.x}px`,
              "--burst-y": `${piece.y}px`,
              "--burst-r": `${piece.rotate}deg`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}
