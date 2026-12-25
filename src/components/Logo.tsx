import { WasureFace } from "./wasure/WasureFace";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 sm:size-10">
        <WasureFace legs={false} className="size-8 sm:size-10" />
      </span>
      <span className="flex items-baseline gap-0.5 @max-[152px]/brand:hidden font-[family-name:var(--font-heading)] text-lg leading-none font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[1.35rem]">
        <span>gokaku</span>
        <span className="text-[var(--logo-suffix,var(--color-brand-500))]">.me</span>
      </span>
    </span>
  );
}
