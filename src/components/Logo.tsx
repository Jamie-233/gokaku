import { Hanko } from "./Hanko";

export function Logo({ className = "size-9" }: { className?: string }) {
  return <Hanko mood="happy" className={`shrink-0 transition-transform duration-300 group-hover:-rotate-12 ${className}`} />;
}
