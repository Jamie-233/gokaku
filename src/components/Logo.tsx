import Image from "next/image";
import daruma from "@/assets/brand/daruma.svg";

export function Logo() {
  return (
    <Image
      src={daruma}
      alt=""
      unoptimized
      priority
      className="h-10 w-auto shrink-0 transition-transform duration-300 group-hover:-rotate-6"
    />
  );
}
