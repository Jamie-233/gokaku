export function Logo({ className = "size-8 text-lg" }: { className?: string }) {
  return (
    <span
      lang="ja"
      aria-hidden
      className={`inline-grid shrink-0 -rotate-6 place-items-center rounded-lg bg-stamp-500 font-bold text-white shadow-sm shadow-stamp-500/30 ${className}`}
    >
      合
    </span>
  );
}
