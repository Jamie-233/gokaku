"use client";

import { ArrowRight, ChevronDown, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { firstSetHref, resolveCurrentExam, savedTarget } from "@/domain/currentExam";
import { examOfQuestion, type ExamCategory } from "@/domain/exams";
import { parseSection } from "@/domain/jlpt";
import { categoriesOf, searchExams, type ExamCard } from "@/domain/examUi";
import { Link } from "@/i18n/navigation";
import type { Progress } from "@/practice/progress";
import { practicePlace, readPracticeResume } from "@/practice/resume";
import { goalMatchesResume } from "@/practice/studyGoal";
import { useProgress } from "@/practice/useLearner";
import { useStudyGoal } from "@/practice/useStudyGoal";
import { rememberExamChoice } from "./examChoice";
import { EXAM_FILTER_ID } from "./examFilter";
import { useHomeExam } from "./HomeExam";
import { EXAM_SNACKS, LevelSnack, Snack, SnackTile } from "./snacks";

const BIG_CARDS = 2;
const PHONE_ROWS = 4;

function subscribeResume(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("pageshow", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("pageshow", notify);
  };
}

function hasPracticed({ solved, reviews }: Progress, exam: ExamCard["id"]): boolean {
  return [solved, reviews].some((record) => Object.keys(record).some((id) => examOfQuestion(id) === exam));
}

function ContinueLink({ card }: { card: ExamCard }) {
  const t = useTranslations("home");
  const sections = useTranslations("sections");
  const goals = useTranslations("studyGoal");
  const { userId } = useHomeExam();
  const [progress] = useProgress();
  const goal = useStudyGoal(card.id, userId);
  const raw = useSyncExternalStore(subscribeResume, () => JSON.stringify(readPracticeResume(card.id, userId)), () => "null");
  const saved: ReturnType<typeof readPracticeResume> = JSON.parse(raw);
  const place = saved && goalMatchesResume(card.id, goal, saved.href) ? practicePlace(saved.href) : null;
  const start = resolveCurrentExam({ asked: { exam: card.id }, remembered: {}, live: [card.id] });
  if (!start) return null;

  const own = savedTarget(start, {}, goal && goal !== "skip" ? goal.target : null);
  const row = "scene-heading scene-outline mt-3.5 flex min-h-[50px] items-center justify-between gap-2.5 rounded-[18px] px-4 text-[1.03rem] hover:bg-[var(--scene-accent)] hover:text-[var(--scene-on-accent)]";
  const resumed = saved && place;
  const placeLabel =
    place &&
    ("part" in place
      ? goals("part", { n: place.part })
      : (() => {
          const known = parseSection(place.section);
          const sectionName = known ? sections(`${known}.name`) : place.section;
          return place.level === "all" ? sectionName : `${place.level.toUpperCase()} ${sectionName}`;
        })());
  return (
    <Link
      href={resumed ? saved.href : firstSetHref(own)}
      onClick={() => rememberExamChoice(card.id, null, userId, "home_hub")}
      className={`${row} ${resumed ? "bg-[var(--scene-continue)]" : "bg-[var(--scene-card)]"}`}
    >
      {resumed && placeLabel
        ? t("resume", { place: placeLabel, position: saved.index + 1 })
        : t(hasPracticed(progress, card.id) ? "again" : "fresh")}
      <ArrowRight className="size-5 shrink-0" strokeWidth={2.8} aria-hidden />
    </Link>
  );
}

function Fact({ label, children, nowrap = false, className = "" }: { label: string; children: ReactNode; nowrap?: boolean; className?: string }) {
  return (
    <div className={`min-w-0 ${nowrap ? "shrink-0 whitespace-nowrap" : ""} ${className}`}>
      <dt className="text-[0.78rem] leading-[1.4] font-semibold text-[var(--scene-soft)] lg:text-[0.85rem]">{label}</dt>
      <dd className={`scene-heading text-base leading-[1.4] lg:text-lg ${nowrap ? "tabular-nums whitespace-nowrap" : ""}`}>{children}</dd>
    </div>
  );
}

function BigCard({ card }: { card: ExamCard }) {
  const t = useTranslations("home");
  const { userId } = useHomeExam();
  const hasQuestions = Boolean(card.facts && card.facts.questions > 0);
  const hasMocks = Boolean(card.facts && card.facts.mocks > 0);
  const factColumns =
    hasQuestions && hasMocks
      ? "grid-cols-2 min-[360px]:grid-cols-[auto_auto_minmax(0,1fr)]"
      : hasQuestions || hasMocks
        ? "grid-cols-[auto_minmax(0,1fr)]"
        : "grid-cols-1";
  const targetLayout = card.targets.length <= 3 ? "justify-start gap-2.5" : "justify-between gap-0.5";
  return (
    <li className="scene-tile relative flex min-w-0 flex-col rounded-[32px] px-[18px] pt-5 pb-[18px] lg:p-7">
      <Snack name={EXAM_SNACKS[card.id].snack} className="absolute -top-[42px] right-3.5 w-[108px] lg:-top-[58px] lg:right-6 lg:w-[140px]" />
      <h3 className="pe-28 text-[1.8rem] leading-[1.15] lg:pe-36 lg:text-[2.4rem]">
        <Link href={`/${card.id}`} onClick={() => rememberExamChoice(card.id, null, userId, "home_hub")} className="-my-[5.5px] inline-flex min-h-11 min-w-11 items-center hover:underline lg:my-0">
          {card.name}
        </Link>
      </h3>
      <p className="pe-28 text-[0.94rem] text-[var(--scene-soft)] lg:pe-36">{card.fullName}</p>
      {card.targets.length > 0 && (
        <ul className={`mt-4 -mx-1 mb-3.5 flex ${targetLayout}`}>
          {card.targets.map(({ value, label, href }, index) => (
            <li key={value} className="max-w-[76px] flex-1">
              <Link href={href} aria-label={`${card.name} ${label}`} onClick={() => rememberExamChoice(card.id, value, userId, "home_hub")} className="scene-hop block">
                <LevelSnack exam={card.id} label={label} index={index} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <dl className={`mt-auto grid ${factColumns} gap-x-4 gap-y-2 border-t-2 border-dotted border-[var(--scene-rule)] pt-3 min-[360px]:gap-x-5 lg:gap-x-[34px]`}>
        {hasQuestions && card.facts && <Fact label={t("factQuestions")} nowrap>{card.facts.questions}</Fact>}
        {hasMocks && card.facts && <Fact label={t("factMocks")} nowrap>{t("mockCount", { count: card.facts.mocks })}</Fact>}
        <Fact label={t("factRule")} className={hasQuestions && hasMocks ? "max-[359px]:col-span-2" : ""}>{card.rule}</Fact>
      </dl>
      <ContinueLink card={card} />
    </li>
  );
}

function RowBody({ card }: { card: ExamCard }) {
  const t = useTranslations("home");
  return (
    <>
      <SnackTile exam={card.id} className="size-[68px] self-start lg:size-[78px] lg:self-center" />
      <span className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-4">
        <span className="block min-w-0 flex-1">
          <span className="scene-heading me-2.5 text-xl leading-[1.3] lg:text-[1.38rem]">{card.name}</span>
          <span className="text-[0.94rem] leading-[1.3] font-semibold">{card.scale}</span>
          <span className="block text-[0.97rem] leading-[1.55] lg:text-base">{t("ruleLine", { rule: card.rule })}</span>
        </span>
        {card.live ? (
          <span className="scene-heading mt-1 inline-flex items-center gap-1.5 text-[0.97rem] lg:mt-0">
            {t("open")}
            <ArrowRight className="size-[17px]" strokeWidth={2.8} aria-hidden />
          </span>
        ) : (
          <span className="scene-heading scene-outline mt-1.5 inline-flex rounded-full px-[11px] py-0.5 text-[0.85rem] whitespace-nowrap lg:mt-0">{t("soon")}</span>
        )}
      </span>
    </>
  );
}

const rowClass = "scene-tile flex h-full gap-[15px] rounded-[26px] px-4 py-[15px] lg:gap-[18px] lg:py-[18px] lg:ps-[18px] lg:pe-[22px]";
const rowsClass = "scene-rows grid gap-3 lg:grid-cols-2 lg:gap-x-[22px] lg:gap-y-[18px]";

function Row({ card, className = "" }: { card: ExamCard; className?: string }) {
  const { userId } = useHomeExam();
  return (
    <li className={`min-w-0 ${className}`}>
      {card.live ? (
        <Link href={`/${card.id}`} onClick={() => rememberExamChoice(card.id, null, userId, "home_hub")} className={`${rowClass} scene-lift`}>
          <RowBody card={card} />
        </Link>
      ) : (
        <div className={rowClass}>
          <RowBody card={card} />
        </div>
      )}
    </li>
  );
}

function SoonRows({ cards, folded }: { cards: ExamCard[]; folded: boolean }) {
  const t = useTranslations("home");
  const rows = <ul className={rowsClass}>{cards.map((card) => <Row key={card.id} card={card} />)}</ul>;
  if (!folded) return <div className="mt-[22px]">{rows}</div>;
  return (
    <details className="scene-tile group mt-3.5 rounded-[26px] px-[18px]">
      <summary className="scene-heading flex min-h-[62px] cursor-pointer list-none items-center gap-2.5 text-[1.06rem] [&::-webkit-details-marker]:hidden">
        {cards.slice(0, 3).map((card) => <Snack key={card.id} name={EXAM_SNACKS[card.id].snack} className="w-[42px] shrink-0" />)}
        <span className="whitespace-nowrap">{t("soonCount", { count: cards.length })}</span>
        <ChevronDown className="ms-auto size-[22px] shrink-0 transition-transform group-open:rotate-180" strokeWidth={2.8} aria-hidden />
      </summary>
      <div className="pb-3 [&_li>div]:px-0 [&_li>div]:shadow-none">{rows}</div>
    </details>
  );
}

const chip =
  "scene-heading min-h-11 shrink-0 cursor-pointer rounded-full bg-[color-mix(in_srgb,var(--scene-card)_55%,transparent)] px-[17px] text-[0.94rem] aria-pressed:bg-[var(--scene-button)] aria-pressed:text-[var(--scene-button-text)]";

export function ExamHub() {
  const t = useTranslations("home");
  const { cards, live } = useHomeExam();
  const [category, setCategory] = useState<ExamCategory | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const categories = categoriesOf(cards);
  const asked = query.trim() !== "";
  const found = asked ? new Set(searchExams(query, cards).map(({ card }) => card.id)) : null;
  const shown = cards.filter((card) => (!category || card.category === category) && (!found || found.has(card.id)));
  const leading = live.slice(0, BIG_CARDS);
  const big = shown.filter((card) => leading.includes(card));
  const open = shown.filter((card) => card.live && !leading.includes(card));
  const soon = shown.filter((card) => !card.live);
  const cut = !expanded && open.length > PHONE_ROWS;
  const narrowed = asked || category !== null;

  return (
    <>
      <div className="mt-[18px] grid gap-3 lg:mt-6 lg:grid-cols-[1fr_320px] lg:items-center">
        {categories.length > 1 && (
          <div role="group" aria-label={t("categoryLabel")} className="-mx-5 -my-1.5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 py-1.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            {[null, ...categories].map((item) => (
              <button key={item ?? "all"} type="button" aria-pressed={item === category} onClick={() => setCategory(item)} className={chip}>
                {item ? t(`categories.${item}`) : t("allCategories")}
              </button>
            ))}
          </div>
        )}
        <label className="scene-field h-[50px] ps-[18px] lg:col-start-2">
          <input
            id={EXAM_FILTER_ID}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t("searchLabel")}
            placeholder={t("filterPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
            className="scene-input"
          />
          <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[var(--scene-filter-badge)]">
            <Search className="size-[19px]" strokeWidth={3} aria-hidden />
          </span>
        </label>
      </div>
      <p role="status" className="sr-only">{narrowed && t("foundCount", { count: shown.length })}</p>
      <div>
        {big.length > 0 && <ul className="mt-[62px] grid gap-x-[22px] gap-y-[58px] lg:mt-[74px] lg:grid-cols-2">{big.map((card) => <BigCard key={card.id} card={card} />)}</ul>}
        {open.length > 0 && (
          <ul className={`mt-[22px] ${rowsClass}`}>
            {open.map((card, index) => <Row key={card.id} card={card} className={cut && index >= PHONE_ROWS ? "max-lg:hidden" : ""} />)}
          </ul>
        )}
        {cut && (
          <div className="mt-6 flex justify-center lg:hidden">
            <button type="button" onClick={() => setExpanded(true)} className="scene-button">
              {t("showAll", { count: big.length + open.length })}
              <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
            </button>
          </div>
        )}
        {soon.length > 0 && <SoonRows cards={soon} folded={open.length > 0} />}
        {shown.length === 0 && <p className="mt-10 text-[1.06rem] text-[var(--scene-soft-blue)]">{t("searchEmpty", { query: query.trim() })}</p>}
      </div>
    </>
  );
}
