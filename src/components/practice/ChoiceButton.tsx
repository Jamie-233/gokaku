import { Check, LoaderCircle, X } from "lucide-react";
import { Markup } from "@/components/Markup";
import { Burst } from "@/components/fx/Burst";

export type ChoiceState = "idle" | "checking" | "correct" | "wrong" | "missed" | "dimmed";

const STYLES: Record<ChoiceState, string> = {
  idle: "bg-white ring-1 ring-ink-900/8 enabled:hover:-translate-y-0.5 enabled:hover:bg-brand-50/60 enabled:hover:shadow-md enabled:hover:shadow-brand-500/10 enabled:hover:ring-2 enabled:hover:ring-brand-400/70 dark:bg-ink-900 dark:ring-white/10 dark:enabled:hover:bg-brand-500/10",
  checking: "bg-brand-50 ring-2 ring-brand-400 dark:bg-brand-500/15",
  correct: "bg-success-50 ring-2 ring-success-500 animate-pop dark:bg-success-500/15",
  wrong: "bg-danger-50 ring-2 ring-danger-500 animate-shake dark:bg-danger-500/15",
  missed: "bg-success-50 ring-2 ring-success-500/70 dark:bg-success-500/10",
  dimmed: "bg-white opacity-45 ring-1 ring-ink-900/5 dark:bg-ink-900 dark:ring-white/5",
};

const BADGES: Record<ChoiceState, string> = {
  idle: "bg-ink-100 text-ink-600 group-enabled:group-hover:bg-brand-500 group-enabled:group-hover:text-white dark:bg-white/10 dark:text-ink-300",
  checking: "bg-brand-500 text-white",
  correct: "bg-success-500 text-white",
  wrong: "bg-danger-500 text-white",
  missed: "bg-success-500 text-white",
  dimmed: "bg-ink-100 text-ink-400 dark:bg-white/5",
};

type ChoiceButtonProps = {
  number: number;
  text: string;
  state: ChoiceState;
  label: string;
  disabled: boolean;
  burstSeed: number | null;
  onChoose: () => void;
};

export function ChoiceButton({ number, text, state, label, disabled, burstSeed, onChoose }: ChoiceButtonProps) {
  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      aria-label={label}
      aria-pressed={state === "checking" || state === "correct" || state === "wrong"}
      className={`pressable group relative flex min-h-16 w-full items-center gap-4 rounded-2xl px-4 py-3 text-start disabled:cursor-default ${STYLES[state]}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold transition-colors ${BADGES[state]}`}>
        {state === "checking" ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : state === "correct" || state === "missed" ? (
          <Check className="size-5" strokeWidth={3} aria-hidden />
        ) : state === "wrong" ? (
          <X className="size-5" strokeWidth={3} aria-hidden />
        ) : (
          number
        )}
      </span>
      <Markup text={text} className="text-lg leading-relaxed" />
      {burstSeed !== null && <Burst seed={burstSeed} />}
    </button>
  );
}
