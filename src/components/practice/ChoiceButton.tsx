import { Check, LoaderCircle, X } from "lucide-react";
import { Markup } from "@/components/Markup";
import { Burst } from "@/components/fx/Burst";

export type ChoiceState = "idle" | "checking" | "correct" | "wrong" | "missed" | "dimmed";

const STYLES: Record<ChoiceState, string> = {
  idle: "bg-[var(--choice-bg)] border-[var(--choice-border)] text-[var(--text-primary)] shadow-[var(--choice-shadow)] enabled:hover:bg-[var(--choice-hover)] enabled:active:translate-y-[2px]",
  checking: "bg-[var(--surface-subtle)] border-[var(--border-strong)] text-[var(--text-primary)] translate-y-[2px]",
  correct: "bg-success-500 text-white border-success-600 shadow-[var(--choice-shadow)] animate-pop",
  wrong: "bg-[var(--sheet-miss)] text-[var(--text-primary)] border-danger-500 shadow-[var(--choice-shadow)] animate-shake",
  missed: "bg-success-500 text-white border-success-600",
  dimmed: "bg-[var(--choice-bg)] border-[var(--border-subtle)] text-[var(--text-muted)] opacity-55",
};

const BADGES: Record<ChoiceState, string> = {
  idle: "border border-[var(--border-strong)] bg-[var(--choice-badge-bg)] text-[var(--text-primary)]",
  checking: "border border-[var(--border-strong)] bg-brand-500 text-white",
  correct: "border border-white/60 bg-white text-success-600",
  wrong: "border border-danger-500 bg-danger-500 text-white",
  missed: "border border-white/60 bg-white text-success-600",
  dimmed: "border border-[var(--border-subtle)] bg-[var(--choice-badge-bg)] text-[var(--text-muted)]",
};

type ChoiceButtonProps = {
  marker: string;
  text: string | null;
  lang: string;
  state: ChoiceState;
  label: string;
  tag?: string;
  disabled: boolean;
  burstSeed: number | null;
  onChoose: () => void;
};

export function ChoiceButton({ marker, text, lang, state, label, tag, disabled, burstSeed, onChoose }: ChoiceButtonProps) {
  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      aria-label={tag ? `${label} · ${tag}` : label}
      aria-pressed={state === "checking" || state === "correct" || state === "wrong"}
      className={`group relative flex min-h-16 w-full items-center gap-4 rounded-2xl border-[length:var(--pop-border-width)] px-4 py-3 text-start font-medium transition-[transform,box-shadow,background-color] duration-100 disabled:cursor-default ${STYLES[state]}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold transition-colors ${BADGES[state]}`}>
        {state === "checking" ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : state === "correct" || state === "missed" ? (
          <Check className="size-5" strokeWidth={3} aria-hidden />
        ) : state === "wrong" ? (
          <X className="size-5" strokeWidth={3} aria-hidden />
        ) : (
          marker
        )}
      </span>
      {text !== null && <Markup text={text} lang={lang} className="min-w-0 flex-1 text-lg leading-relaxed" />}
      {tag && (
        <span
          className={`ms-auto shrink-0 rounded-md px-2 py-0.5 text-xs font-extrabold whitespace-nowrap ${state === "wrong" ? "bg-danger-500 text-white" : "bg-white/90 text-success-600"}`}
        >
          {tag}
        </span>
      )}
      {burstSeed !== null && <Burst seed={burstSeed} />}
    </button>
  );
}
