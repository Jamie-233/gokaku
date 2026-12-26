"use client";

import { Fragment, useMemo } from "react";
import { Markup, renderNodes } from "@/components/Markup";
import { parseMarkup } from "@/content/markup";
import type { LanguageCode } from "@/i18n/languages";
import type { TermDetail } from "@/study/answerTerms";
import { linkTerms } from "@/study/terms";

type TermTextProps = {
  text: string;
  language: LanguageCode;
  termLanguage: string;
  terms: readonly TermDetail[];
  onOpen: (id: string) => void;
};

export function TermText({ text, language, termLanguage, terms, onOpen }: TermTextProps) {
  const parts = useMemo(() => {
    const parsed = parseMarkup(text);
    if (!parsed.ok) return null;
    return linkTerms(parsed.nodes, language, terms.flatMap(({ id, keys }) => keys.map((key) => ({ id, key }))));
  }, [text, language, terms]);
  if (!parts) return <Markup text={text} lang={language} />;
  return (
    <span lang={language} className="whitespace-pre-line">
      {parts.map(({ id, nodes }, index) =>
        id === null ? (
          <Fragment key={index}>{renderNodes(nodes)}</Fragment>
        ) : (
          <button
            key={index}
            type="button"
            lang={termLanguage}
            aria-haspopup="dialog"
            onClick={() => onOpen(id)}
            className="-my-1 rounded-sm py-1 text-start font-bold underline decoration-brand-500 decoration-dotted decoration-2 underline-offset-4 hover:bg-[var(--highlight-bg)]"
          >
            {renderNodes(nodes)}
          </button>
        ),
      )}
    </span>
  );
}
