"use client";

import { ChevronDown, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { targetChoices } from "@/domain/currentExam";
import { EXAM_FILTER_ID, focusExamFilter } from "./examFilter";
import { ExamFinder } from "./ExamFinder";
import { useHomeExam } from "./HomeExam";

const SHOWN_EXAMS = 2;

const chip =
  "scene-heading scene-outline relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-[17px] text-[1.03rem] whitespace-nowrap lg:min-h-13 lg:px-[21px] lg:text-lg";

export function ExamPicker() {
  const t = useTranslations("home");
  const { live, current, card, pick } = useHomeExam();
  const first = live.slice(0, SHOWN_EXAMS);
  const shown = first.includes(card) ? first : [...first.slice(0, SHOWN_EXAMS - 1), card];
  const targets = targetChoices(current);

  return (
    <div role="group" aria-label={t("pickLabel")} className="flex flex-wrap items-center gap-2 lg:gap-2.5">
      {shown.map((item) =>
        item === card ? (
          <span key={item.id} className={`${chip} bg-[var(--scene-accent)] text-[var(--scene-on-accent)] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[var(--scene-right-mark)]`}>
            {`${item.name} ${current.target.toUpperCase()}`.trim()}
            {targets.length > 1 && (
              <>
                <ChevronDown className="size-[18px]" strokeWidth={2.8} aria-hidden />
                <select
                  aria-label={t("levelLabel")}
                  value={current.target}
                  onChange={(event) => pick(item.id, event.target.value, "home_picker")}
                  className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0"
                >
                  {targets.map((value) => (
                    <option key={value} value={value}>
                      {item.name} {value.toUpperCase()}
                    </option>
                  ))}
                </select>
              </>
            )}
          </span>
        ) : (
          <button key={item.id} type="button" onClick={() => pick(item.id, null, "home_picker")} className={`${chip} bg-[var(--scene-card)] hover:bg-[var(--scene-hover)]`}>
            {item.name}
          </button>
        ),
      )}
      <a href={`#${EXAM_FILTER_ID}`} onClick={focusExamFilter} className={`${chip} bg-[var(--scene-card)] hover:bg-[var(--scene-hover)] lg:hidden`}>
        <Search className="size-[18px]" strokeWidth={2.8} aria-hidden />
        {t("searchShort")}
      </a>
      <ExamFinder />
    </div>
  );
}
