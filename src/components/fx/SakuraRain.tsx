"use client";

import { useEffect, useState, type CSSProperties } from "react";

const PETALS = 28;

export function SakuraRain({ onDone }: { onDone: () => void }) {
  const [petals] = useState(() =>
    Array.from({ length: PETALS }, (_, index) => ({
      left: (index * 37) % 100,
      delay: (index * 173) % 2200,
      duration: 3800 + ((index * 97) % 2400),
      size: 10 + ((index * 7) % 10),
      drift: ((index * 53) % 120) - 60,
    })),
  );

  useEffect(() => {
    const timer = window.setTimeout(onDone, 7000);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {petals.map((petal, index) => (
        <span
          key={index}
          className="absolute -top-6 animate-petal"
          style={
            {
              left: `${petal.left}%`,
              animationDelay: `${petal.delay}ms`,
              animationDuration: `${petal.duration}ms`,
              "--petal-drift": `${petal.drift}px`,
            } as CSSProperties
          }
        >
          <svg viewBox="0 0 20 20" width={petal.size} height={petal.size}>
            <path d="M10 1 C15 4 18 9 10 19 C2 9 5 4 10 1 Z" fill="#ffb7c5" />
            <path d="M10 4 L10 14" stroke="#ff8fa6" strokeWidth="1" />
          </svg>
        </span>
      ))}
    </div>
  );
}
