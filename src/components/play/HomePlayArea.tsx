"use client";

import { useState } from "react";
import type { SessionQuestion } from "@/components/practice/types";
import type { Level } from "@/domain/jlpt";
import { useNow, useProgress } from "@/practice/useLearner";
import { OmikujiCard } from "./OmikujiCard";
import { TrialQuestion } from "./TrialQuestion";

export function HomePlayArea({ trials }: { trials: Partial<Record<Level, SessionQuestion>> }) {
  const [progress] = useProgress();
  const now = useNow();
  const [engagedTrial, setEngagedTrial] = useState(false);

  const selectedLevel = progress.goal ?? "n5";
  const activeTrial = trials[selectedLevel] ?? trials.n5 ?? Object.values(trials)[0] ?? null;
  const hasHistory = now !== null && Object.keys(progress.days).length > 0;
  const showTrial = Boolean(activeTrial) && (!hasHistory || engagedTrial);

  if (showTrial && activeTrial) {
    return (
      <div id="trial-section" className="grid items-start gap-6 scroll-mt-24 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <TrialQuestion key={activeTrial.id} question={activeTrial} onAnswered={() => setEngagedTrial(true)} />
        </div>
        <div className="lg:col-span-4">
          <OmikujiCard />
        </div>
      </div>
    );
  }

  return (
    <OmikujiCard expanded />
  );
}
