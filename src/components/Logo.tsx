export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden>
      <path d="M32 5C17 5 7 18 7 35c0 16 10 24 25 24s25-8 25-24C57 18 47 5 32 5Z" fill="#E1312F" />
      <path d="M32 7.5c-11.5 0-19.5 8.5-21.5 21 3.5-8 11-13 21.5-13s18 5 21.5 13C51.5 16 43.5 7.5 32 7.5Z" fill="#F25A55" opacity="0.45" />
      <path d="M12.5 46.5C16.5 54 23.5 57.5 32 57.5S47.5 54 51.5 46.5C46 51 39.5 53 32 53s-14-2-19.5-6.5Z" fill="#B81D20" opacity="0.45" />
      <path d="M32 5C17 5 7 18 7 35c0 16 10 24 25 24s25-8 25-24C57 18 47 5 32 5Z" stroke="#1C2333" strokeWidth="3" />
      <path d="M19.5 49.5Q32 54.5 44.5 49.5" stroke="#FBBF24" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M32 45.5l3 3.5-3 3.5-3-3.5 3-3.5Z" fill="#FBBF24" />
      <path d="M32 16c-11 0-17 6-17 14s6 13 17 13 17-5 17-13-6-14-17-14Z" fill="#FFF8EE" stroke="#1C2333" strokeWidth="2.5" />
      <path d="M20 23.5q4.5-4 9-1M35 22.5q4.5-3 9 1" stroke="#1C2333" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="24.5" cy="30" r="4.8" fill="#FFFFFF" stroke="#1C2333" strokeWidth="2" />
      <circle cx="39.5" cy="30" r="4.8" fill="#FFFFFF" stroke="#1C2333" strokeWidth="2" />
      <circle cx="25" cy="30" r="2.7" fill="#1C2333" />
      <circle cx="39" cy="30" r="2.7" fill="#1C2333" />
      <circle cx="26" cy="29" r="0.95" fill="#FFFFFF" />
      <circle cx="40" cy="29" r="0.95" fill="#FFFFFF" />
      <circle cx="19" cy="35" r="2.1" fill="#F25A55" opacity="0.35" />
      <circle cx="45" cy="35" r="2.1" fill="#F25A55" opacity="0.35" />
      <path d="M28 36.8q4 3.2 8 0" stroke="#1C2333" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center transition-transform duration-300 group-hover:-rotate-6">
        <BrandMark className="size-9" />
      </span>
      <span className="flex items-baseline gap-0.5 font-[family-name:var(--font-heading)] text-[1.35rem] leading-none font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">
        <span>gokaku</span>
        <span className="text-brand-500">.me</span>
      </span>
      <span
        lang="ja"
        aria-hidden
        className="hidden rounded-md border-[1.5px] border-brand-500/70 bg-brand-500/10 px-1.5 py-0.5 font-serif text-[11px] leading-none font-bold text-brand-500 sm:inline-block"
      >
        合格
      </span>
    </span>
  );
}
