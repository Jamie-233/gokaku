"use client";

export const CODE_LENGTH = 6;

type CodeInputProps = {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
};

export function CodeInput({ label, value, disabled, onChange, onComplete }: CodeInputProps) {
  return (
    <div className="group relative">
      <input
        value={value}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
          onChange(digits);
          if (digits.length === CODE_LENGTH) onComplete(digits);
        }}
        disabled={disabled}
        aria-label={label}
        autoFocus
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        className="absolute inset-0 z-10 size-full cursor-text text-base opacity-0 disabled:cursor-not-allowed"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: CODE_LENGTH }, (_, index) => {
          const active = !disabled && index === Math.min(value.length, CODE_LENGTH - 1);
          return (
            <span
              key={index}
              className={`grid aspect-[4/5] place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] text-2xl font-bold tabular-nums transition-shadow ${active ? "group-focus-within:ring-2 group-focus-within:ring-brand-500" : ""} ${disabled ? "opacity-60" : ""}`}
            >
              {value[index] ?? (active ? <span className="hidden h-7 w-0.5 animate-pulse rounded bg-brand-500 group-focus-within:block" /> : "")}
            </span>
          );
        })}
      </div>
    </div>
  );
}
