"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { searchExams, type ExamMatch } from "@/domain/examUi";
import { useHomeExam } from "./HomeExam";

export function ExamFinder() {
  const t = useTranslations("home");
  const { cards, pick } = useHomeExam();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const matches = searchExams(query, cards);
  const asked = query.trim() !== "";

  const choose = ({ card, target }: ExamMatch) => {
    if (!card.live) return;
    pick(card.id, target?.value ?? null, "home_search");
    setQuery("");
    setOpen(false);
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const first = matches.find(({ card }) => card.live);
        if (first) choose(first);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      className="relative hidden lg:block lg:min-w-[200px] lg:max-w-[290px] lg:flex-1 xl:w-[290px] xl:flex-none"
    >
      <div className="scene-field h-13 ps-5 pe-1">
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          aria-label={t("searchLabel")}
          aria-controls={listId}
          placeholder={t("searchPlaceholder")}
          autoComplete="off"
          enterKeyHint="search"
          className="scene-input"
        />
        <button type="submit" aria-label={t("searchButton")} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--scene-accent)] text-[var(--scene-on-accent)]">
          <Search className="size-[19px]" strokeWidth={3} aria-hidden />
        </button>
      </div>
      <p role="status" className="sr-only">{open && asked && t("foundCount", { count: matches.length })}</p>
      <div id={listId}>
        {open && asked && (
          <div className="scene-card absolute inset-x-0 top-full z-30 mt-2 rounded-3xl p-2 text-start">
            {matches.length === 0 ? (
              <p className="px-3 py-2 text-[0.95rem] text-[var(--scene-soft)]">{t("searchEmpty", { query: query.trim() })}</p>
            ) : (
              <ul>
                {matches.map((match) => {
                  const { card, target } = match;
                  const name = target ? `${card.name} ${target.label}` : card.name;
                  const row = "flex min-h-12 w-full items-center gap-2 rounded-2xl px-3 text-start";
                  return (
                    <li key={card.id}>
                      {card.live ? (
                        <button type="button" onClick={() => choose(match)} className={`${row} scene-heading cursor-pointer hover:bg-[var(--scene-hover)]`}>
                          {name}
                        </button>
                      ) : (
                        <p className={`${row} justify-between text-[var(--scene-soft)]`}>
                          <span className="scene-heading">{name}</span>
                          <span className="text-sm whitespace-nowrap">{t("soon")}</span>
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
