"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { savedTarget, resolveCurrentExam, type CurrentExam, type ExamWish } from "@/domain/currentExam";
import type { ExamId } from "@/domain/exams";
import type { ExamCard } from "@/domain/examUi";
import { useLocalOwner } from "@/practice/localRecords";
import { useActiveExam } from "@/practice/useActiveExam";
import { useStudyGoal } from "@/practice/useStudyGoal";
import { rememberExamChoice, type ChoiceSource } from "./examChoice";

type HomeExam = {
  cards: ExamCard[];
  live: ExamCard[];
  userId: string | null;
  current: CurrentExam;
  card: ExamCard;
  pick: (exam: ExamId, target: string | null, source: ChoiceSource) => void;
};

const HomeExamContext = createContext<HomeExam | null>(null);

export function useHomeExam(): HomeExam {
  const value = useContext(HomeExamContext);
  if (!value) throw new Error("useHomeExam needs a HomeExamProvider");
  return value;
}

function subscribeAddress(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}

function wishOf(query: string): ExamWish {
  const params = new URLSearchParams(query);
  return { exam: params.get("exam"), level: params.get("level") };
}

export function HomeExamProvider({ cards, children }: { cards: ExamCard[]; children: ReactNode }) {
  const query = useSyncExternalStore(subscribeAddress, () => window.location.search, () => "");
  const [picked, setPicked] = useState<{ query: string; wish: ExamWish } | null>(null);
  const userId = useLocalOwner() ?? null;
  const live = useMemo(() => cards.filter((card) => card.live), [cards]);
  const rememberedExam = useActiveExam();
  const wish = picked?.query === query ? picked.wish : wishOf(query);
  const start = resolveCurrentExam({ asked: wish, remembered: { exam: rememberedExam }, live: live.map(({ id }) => id) });
  const goal = useStudyGoal(start?.exam ?? cards[0].id, userId);
  const card = live.find(({ id }) => id === start?.exam);
  if (!start || !card) return null;

  const current = savedTarget(start, wish, goal && goal !== "skip" ? goal.target : null);
  const pick: HomeExam["pick"] = (exam, target, source) => {
    setPicked({ query, wish: { exam, level: target } });
    rememberExamChoice(exam, target, userId, source);
  };

  return <HomeExamContext.Provider value={{ cards, live, userId, current, card, pick }}>{children}</HomeExamContext.Provider>;
}
