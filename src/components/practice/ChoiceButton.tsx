import { Check, LoaderCircle, Undo2 } from "lucide-react";
import { Markup } from "@/components/Markup";
import { Burst } from "@/components/fx/Burst";

export type ChoiceState = "idle" | "checking" | "correct" | "wrong" | "missed" | "dimmed";

const STYLES: Record<ChoiceState, string> = {
  idle: "bg-white border-ink-900 shadow-[0_4px_0_var(--color-ink-900)] enabled:hover:bg-pop-yellow enabled:active:translate-y-[3px] enabled:active:shadow-[0_1px_0_var(--color-ink-900)]",
  checking: "bg-pop-paper border-ink-900 translate-y-[3px] shadow-[0_1px_0_var(--color-ink-900)]",
  correct: "bg-success-500 text-white border-ink-900 shadow-[0_4px_0_var(--color-ink-900)] animate-pop",
  wrong: "bg-amber-100 border-ink-900 shadow-[0_4px_0_var(--color-ink-900)] animate-shake",
  missed: "bg-success-50 border-success-600 border-dashed",
  dimmed: "bg-white border-ink-900/25 opacity-55",
};

const BADGES: Record<ChoiceState, string> = {
  idle: "border-2 border-ink-900 bg-pop-cream text-ink-900",
  checking: "border-2 border-ink-900 bg-ink-900 text-white",
  correct: "border-2 border-ink-900 bg-white text-success-600",
  wrong: "border-2 border-ink-900 bg-amber-400 text-ink-900",
  missed: "border-2 border-success-600 bg-success-500 text-white",
  dimmed: "border-2 border-ink-900/25 bg-white text-ink-400",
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
      className={`group relative flex min-h-16 w-full items-center gap-4 rounded-2xl border-[2.5px] px-4 py-3 text-start font-medium transition-[transform,box-shadow,background-color] duration-100 disabled:cursor-default ${STYLES[state]}`}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold transition-colors ${BADGES[state]}`}>
        {state === "checking" ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : state === "correct" || state === "missed" ? (
          <Check className="size-5" strokeWidth={3} aria-hidden />
        ) : state === "wrong" ? (
          <Undo2 className="size-5" strokeWidth={3} aria-hidden />
        ) : (
          number
        )}
      </span>
      <Markup text={text} className="text-lg leading-relaxed" />
      {burstSeed !== null && <Burst seed={burstSeed} />}
    </button>
  );
}
