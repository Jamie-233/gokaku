import type { ReactNode } from "react";
import { Hanko, type HankoMood } from "./Hanko";

export function EmptyState({ mood, title, body, action }: { mood: HankoMood; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm animate-rise flex-col items-center gap-3 py-10 text-center">
      <Hanko mood={mood} className="size-28 animate-float" />
      <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
      <p className="text-[var(--text-secondary)]">{body}</p>
      {action}
    </div>
  );
}
