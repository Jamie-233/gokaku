import type { ReactNode } from "react";
import { WasureArt, type WasureScene } from "./wasure/WasureArt";

export function EmptyState({ scene, title, body, action }: { scene: WasureScene; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm animate-rise flex-col items-center gap-3 py-10 text-center">
      <WasureArt scene={scene} className="size-32 origin-bottom animate-wasure-idle" />
      <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
      <p className="text-[var(--text-secondary)]">{body}</p>
      {action}
    </div>
  );
}
