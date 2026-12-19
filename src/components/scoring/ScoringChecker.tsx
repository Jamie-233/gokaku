"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { LEVELS, type Level } from "@/domain/jlpt";
import {
  checkPass,
  checkerAnchor,
  levelFromAnchor,
  type PassOutcome,
  type PassVerdict,
  type ScoreIssue,
} from "@/domain/jlptPassCheck";
import { SCORING_RULES } from "@/domain/jlptScore";
import { ScoringPracticeLink } from "./ScoringPracticeLink";

const DEFAULT_LEVEL: Level = "n2";

const NEXT_STEP: Record<PassOutcome, "failed" | "total" | "pass"> = {
  sectionShort: "failed",
  bothShort: "failed",
  totalShort: "total",
  pass: "pass",
};

const fieldClass =
  "h-11 w-full rounded-xl border bg-[var(--surface-input)] px-3 text-base font-semibold tabular-nums text-[var(--text-primary)]";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function useLocationHash(): string {
  return useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => "",
  );
}

export function ScoringChecker() {
  const t = useTranslations("scoring");
  const hash = useLocationHash();
  const [choice, setChoice] = useState<{ level: Level; hash: string } | null>(null);
  const level = choice?.hash === hash ? choice.level : (levelFromAnchor(hash) ?? DEFAULT_LEVEL);

  return (
    <section aria-labelledby="checker-title" className="card relative flex flex-col gap-4 p-5">
      {LEVELS.map((id) => (
        <span key={id} id={checkerAnchor(id)} tabIndex={-1} className="absolute top-0 scroll-mt-20 outline-none" />
      ))}
      <div className="flex flex-col gap-1.5">
        <h2 id="checker-title" className="text-lg font-bold tracking-tight">
          {t("checkTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t("checkHint")}</p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="score-level" className="text-sm font-bold text-[var(--text-secondary)]">
          {t("level")}
        </label>
        <select
          id="score-level"
          value={level}
          autoComplete="off"
          onChange={(event) => setChoice({ level: event.target.value as Level, hash })}
          className={`${fieldClass} border-[var(--border-subtle)]`}
        >
          {LEVELS.toReversed().map((id) => (
            <option key={id} value={id}>
              {id.toUpperCase()}
            </option>
          ))}
        </select>
      </div>
      <ScoreForm key={level} level={level} />
    </section>
  );
}

function ScoreForm({ level }: { level: Level }) {
  const t = useTranslations("scoring");
  const categories = useTranslations("mock.result.categories");
  const rule = SCORING_RULES[level];
  const [values, setValues] = useState<string[]>(() => rule.categories.map(() => ""));
  const [issues, setIssues] = useState<(ScoreIssue | null)[]>([]);
  const [verdict, setVerdict] = useState<PassVerdict | null>(null);

  const edit = (index: number, value: string) => {
    setValues((current) => current.map((item, position) => (position === index ? value : item)));
    setIssues((current) => current.map((item, position) => (position === index ? null : item)));
    setVerdict(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = checkPass(level, values);
    if (result.ok) {
      setIssues([]);
      setVerdict(result.verdict);
      return;
    }
    setIssues(result.issues);
    setVerdict(null);
    const firstInvalid = result.issues.findIndex((issue) => issue !== null);
    event.currentTarget.querySelectorAll("input")[firstInvalid]?.focus();
  };

  return (
    <>
      <form onSubmit={submit} noValidate autoComplete="off" className="flex flex-col gap-3">
        <div className={`grid gap-3 ${rule.categories.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {rule.categories.map((category, index) => {
            const fieldId = `score-${category.key}`;
            const issue = issues[index];
            return (
              <div key={category.key} className="flex flex-col justify-end gap-1">
                <label htmlFor={fieldId} className="text-sm font-bold text-[var(--text-secondary)]">
                  {categories(category.key)}
                </label>
                <span id={`${fieldId}-range`} className="text-xs text-[var(--text-muted)]">
                  {t("range", { max: category.maxScore, mark: category.passMark })}
                </span>
                <input
                  id={fieldId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={values[index]}
                  onChange={(event) => edit(index, event.target.value)}
                  aria-invalid={Boolean(issue)}
                  aria-describedby={issue ? `${fieldId}-range ${fieldId}-issue` : `${fieldId}-range`}
                  className={`${fieldClass} ${issue ? "border-danger-500" : "border-[var(--border-subtle)]"}`}
                />
                {issue && (
                  <span id={`${fieldId}-issue`} className="text-xs font-semibold text-[var(--text-danger)]">
                    {t(issue, { max: category.maxScore })}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="submit"
          className="pressable pop h-11 rounded-xl bg-brand-500 px-5 text-sm font-bold text-white sm:self-start"
        >
          {t("check")}
        </button>
      </form>
      <div role="status">{verdict && <Verdict verdict={verdict} />}</div>
    </>
  );
}

function Verdict({ verdict }: { verdict: PassVerdict }) {
  const t = useTranslations("scoring");
  const categories = useTranslations("mock.result.categories");
  const passed = verdict.outcome === "pass";
  const Icon = passed ? CheckCircle2 : XCircle;
  const rows = [
    {
      key: "total",
      name: t("total"),
      score: verdict.total,
      maxScore: verdict.totalMax,
      passMark: verdict.totalPassMark,
      margin: verdict.totalMargin,
    },
    ...verdict.categories.map((category) => ({ ...category, name: categories(category.key) })),
  ];

  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border-nav)] pt-4">
      <p className="flex items-start gap-2 font-bold">
        <Icon
          className={`mt-0.5 size-5 shrink-0 ${passed ? "text-success-600 dark:text-success-500" : "text-[var(--text-danger)]"}`}
          aria-hidden
        />
        <span>{t(`outcomes.${verdict.outcome}`, { level: verdict.level.toUpperCase() })}</span>
      </p>
      <dl className="divide-y divide-[var(--border-nav)] text-sm">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-[var(--text-secondary)]">
              {row.name}{" "}
              <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
                {t("minMark", { mark: row.passMark })}
              </span>
            </dt>
            <dd className="shrink-0 text-end font-semibold tabular-nums">
              {row.score} / {row.maxScore}
              <span
                className={`block text-xs ${row.margin < 0 ? "text-[var(--text-danger)]" : "text-[var(--text-muted)]"}`}
              >
                {row.margin === 0
                  ? t("exact")
                  : t(row.margin < 0 ? "short" : "above", { points: Math.abs(row.margin) })}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {verdict.practice.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <p className="text-sm font-semibold">{t(`next.${NEXT_STEP[verdict.outcome]}`)}</p>
          <div className="flex flex-wrap gap-2.5">
            {verdict.practice.map((section) => (
              <ScoringPracticeLink key={section} level={verdict.level} section={section} />
            ))}
          </div>
        </div>
      )}
      <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t("checkNote")}</p>
    </div>
  );
}
