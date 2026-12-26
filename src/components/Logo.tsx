import { WasureFace } from "./wasure/WasureFace";

export function Logo() {
  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5">
      <span data-logo-mark className="grid size-8 shrink-0 place-items-center transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 sm:size-10">
        <WasureFace legs={false} className="size-full" />
      </span>
      <span data-logo-word className="flex items-baseline @max-[104px]/brand:hidden @max-[156px]/brand:text-[0.95rem] @max-[128px]/brand:text-[0.875rem] font-[family-name:var(--font-heading)] text-lg leading-none font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[1.35rem]">
        <span>gokaku</span>
        <span className="text-[var(--logo-suffix,var(--color-brand-600))]">.me</span>
      </span>
    </span>
  );
}
