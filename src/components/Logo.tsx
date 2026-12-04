import Image from "next/image";
import daruma from "@/assets/brand/daruma.svg";

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <Image
        src={daruma}
        alt=""
        unoptimized
        priority
        className="h-10 w-auto shrink-0 transition-transform duration-300 group-hover:-rotate-6"
      />
      <span className="font-[family-name:var(--font-heading)] text-xl leading-none font-extrabold tracking-tight">
        gokaku<span className="text-brand-500">.me</span>
      </span>
    </span>
  );
}
