export function FuriganaIcon({ visible, className }: { visible: boolean; className?: string }) {
  return (
    <span lang="ja" aria-hidden className={`relative inline-flex flex-col items-center leading-none ${className ?? ""}`}>
      <span className={`text-[9px] font-bold tracking-tighter transition-opacity ${visible ? "opacity-100" : "opacity-30"}`}>じ</span>
      <span className="text-base font-bold">字</span>
      {!visible && <span className="absolute top-1/2 left-1/2 h-0.5 w-6 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-current" />}
    </span>
  );
}
