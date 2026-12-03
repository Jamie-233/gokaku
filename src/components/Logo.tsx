import Image from "next/image";
import daruma from "@/assets/brand/daruma.svg";
import wordmark from "@/assets/brand/wordmark.svg";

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
      <span
        aria-hidden
        className="block h-7 bg-current"
        style={{
          aspectRatio: `${wordmark.width} / ${wordmark.height}`,
          mask: `url(${wordmark.src}) center / contain no-repeat`,
          WebkitMask: `url(${wordmark.src}) center / contain no-repeat`,
        }}
      />
    </span>
  );
}
