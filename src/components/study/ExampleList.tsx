"use client";

import { useTranslations } from "next-intl";
import { Markup } from "@/components/Markup";
import type { TermExample } from "@/study/answerTerms";
import { SpeakButton } from "./SpeakButton";

export function ExampleList({ examples, lang = "ja" }: { examples: readonly TermExample[]; lang?: string }) {
  const t = useTranslations("study");
  return (
    <ul className="flex flex-col gap-2">
      {examples.map((example) => (
        <li
          key={example.audioId}
          className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
        >
          <SpeakButton audioId={example.audioId} fallbackText={example.text} label={t("listenExample")} size="sm" lang={lang} />
          <div className="min-w-0 flex-1">
            <Markup text={example.text} lang={lang} className="block text-base leading-relaxed font-medium" />
            {example.translation && <p className="mt-1 text-sm text-[var(--text-secondary)]">{example.translation}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
