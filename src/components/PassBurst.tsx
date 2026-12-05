"use client";

import Image, { type StaticImageData } from "next/image";
import { useState, type CSSProperties } from "react";
import { Hanko } from "@/components/Hanko";

const TIMELINE = "2.8s cubic-bezier(0.3, 0.7, 0.3, 1) both";

const SHARDS = [
  { dx: "-46vmin", dy: "-18vmin", r: "-220deg", color: "#d7261e", size: 18 },
  { dx: "-38vmin", dy: "14vmin", r: "160deg", color: "#f3c54f", size: 12 },
  { dx: "-24vmin", dy: "-30vmin", r: "-120deg", color: "#f3c54f", size: 10 },
  { dx: "-52vmin", dy: "2vmin", r: "260deg", color: "#b81c1a", size: 14 },
  { dx: "44vmin", dy: "-20vmin", r: "200deg", color: "#d7261e", size: 18 },
  { dx: "36vmin", dy: "16vmin", r: "-180deg", color: "#f3c54f", size: 12 },
  { dx: "22vmin", dy: "-32vmin", r: "140deg", color: "#f3c54f", size: 10 },
  { dx: "54vmin", dy: "0vmin", r: "-260deg", color: "#b81c1a", size: 14 },
];

function animation(name: string): CSSProperties {
  return { animation: `${name} ${TIMELINE}` };
}

export function PassBurst({
  art,
  mark,
  replayLabel,
}: {
  art: StaticImageData;
  mark: string;
  replayLabel: string;
}) {
  const [run, setRun] = useState(0);

  return (
    <button
      type="button"
      onClick={() => setRun((count) => count + 1)}
      aria-label={replayLabel}
      className="relative isolate block aspect-[2/1] w-full overflow-hidden sm:order-2 sm:aspect-auto sm:h-full sm:min-h-80"
    >
      <span key={run} className="absolute inset-0">
        <span
          aria-hidden
          className="absolute inset-0 -z-10 [background:repeating-conic-gradient(from_0deg_at_50%_55%,#ffd76a66_0deg_6deg,transparent_6deg_20deg)]"
          style={animation("pb-rays")}
        />
        <Image
          src={art}
          alt=""
          priority
          sizes="(min-width: 640px) 55vw, 100vw"
          className="absolute inset-0 size-full object-cover"
          style={animation("pb-art")}
        />
        <span
          aria-hidden
          className="absolute inset-x-0 top-[14%] bottom-[8%] grid place-items-center"
        >
          <span className="relative aspect-[100/112] h-full">
            <span
              className="absolute inset-0 [clip-path:inset(0_49.5%_0_0)]"
              style={animation("pb-left")}
            >
              <Hanko className="size-full" />
            </span>
            <span
              className="absolute inset-0 [clip-path:inset(0_0_0_50%)]"
              style={animation("pb-right")}
            >
              <Hanko className="size-full" />
            </span>
            <svg
              viewBox="0 0 100 112"
              className="absolute inset-0 size-full overflow-visible"
            >
              <path
                d="M50 22 L46 36 L53 48 L47 62 L54 74 L48 88 L52 104"
                pathLength={1}
                fill="none"
                stroke="#ffd76a"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1"
                className="drop-shadow-[0_0_6px_#ffb800]"
                style={animation("pb-crack")}
              />
            </svg>
          </span>
        </span>
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          {SHARDS.map((shard, index) => (
            <span
              key={index}
              className="absolute top-[55%] left-1/2 [clip-path:polygon(50%_0,100%_60%,30%_100%,0_40%)]"
              style={
                {
                  width: shard.size,
                  height: shard.size,
                  background: shard.color,
                  "--dx": shard.dx,
                  "--dy": shard.dy,
                  "--r": shard.r,
                  ...animation("pb-shard"),
                } as CSSProperties
              }
            />
          ))}
        </span>
        <span
          aria-hidden
          className="absolute top-[55%] left-1/2 -mt-[30%] -ml-[30%] aspect-square w-[60%] rounded-full [background:radial-gradient(circle,#fffbe8_0%,#ffd76acc_35%,transparent_70%)]"
          style={animation("pb-flash")}
        />
        <span
          lang="ja"
          aria-hidden
          className="absolute end-4 bottom-4 grid size-16 place-items-center rounded-2xl border-[3px] border-stamp-600 bg-white/70 text-xl font-black text-stamp-600 shadow-[0_0_24px_#ffd76a] sm:end-6 sm:bottom-6 sm:size-20 sm:text-2xl"
          style={animation("pb-stamp")}
        >
          {mark}
        </span>
      </span>
    </button>
  );
}
