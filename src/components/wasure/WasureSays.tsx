export function WasureSays({ line, className = "" }: { line: string; className?: string }) {
  return (
    <p
      className={`relative w-fit max-w-xs animate-pop rounded-2xl border-[1.5px] border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 text-start text-sm font-semibold text-[var(--text-secondary)] [animation-delay:400ms] ${className}`}
    >
      <span
        aria-hidden
        className="absolute -start-[7px] top-1/2 size-3 -translate-y-1/2 rotate-45 border-b-[1.5px] border-s-[1.5px] border-[var(--border-strong)] bg-[var(--surface-subtle)]"
      />
      <span className="relative">{line}</span>
    </p>
  );
}
