import { ExternalLink } from "lucide-react";
import type { OfficialSource } from "@/domain/examScoring";

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

export function OfficialSourceLink({ title, url, compact = false }: OfficialSource & { compact?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 font-semibold text-brand-500 underline-offset-4 hover:underline ${compact ? "min-h-8 text-xs" : "min-h-11"}`}
    >
      <ExternalLink className={`shrink-0 ${compact ? "size-3.5" : "size-4"}`} aria-hidden />
      <span lang={JAPANESE.test(title) ? "ja" : "en"}>{title}</span>
    </a>
  );
}
