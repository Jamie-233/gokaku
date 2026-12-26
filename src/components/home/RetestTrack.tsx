"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type CSSProperties } from "react";
import { EXAMS } from "@/domain/exams";
import { BlankStem } from "./BlankStem";
import { useHomeExam } from "./HomeExam";
import type { HomeSample } from "./HomeQuestion";
import { RetestMonster, type RetestStep } from "./monsters";

const STOPS = ["first", "second", "third", "fourth"] as const;
const SHOWN_FIRST: RetestStep = 2;

export function RetestTrack({ samples: initialSamples = [] }: { samples?: HomeSample[] }) {
  const t = useTranslations("home");
  const { current, samples: contextSamples, activeSample } = useHomeExam();
  const [step, setStep] = useState<RetestStep>(SHOWN_FIRST);
  const samples = contextSamples.length > 0 ? contextSamples : initialSamples;
  const sample = activeSample ?? samples.find(({ exam }) => exam === current.exam) ?? null;

  return (
    <div className="scene-card min-w-0 rounded-[32px] px-[18px] py-5 lg:px-[30px] lg:py-7">
      {sample && (
        <>
          <p className="scene-heading flex items-center gap-2.5 text-base lg:text-[1.2rem]">
            {t("retestTag")}
            <span className="scene-body text-[0.85rem] font-semibold text-[var(--scene-soft)] lg:text-[0.94rem]">{sample.label}</span>
          </p>
          <BlankStem stem={sample.question.stem} lang={EXAMS[sample.exam].questionLanguage} className="mt-1.5 text-[1.06rem] leading-[1.7] lg:text-xl" />
        </>
      )}
      <div className="relative mt-2 pt-[136px] min-[390px]:pt-[154px] lg:pt-[216px]">
        <div className="scene-retest-mover absolute top-0 flex h-[136px] items-end justify-center min-[390px]:h-[154px] lg:h-[220px]" style={{ "--retest-step": step } as CSSProperties}>
          <RetestMonster step={step} className="h-[132px] w-auto max-w-none shrink-0 min-[390px]:h-[150px] lg:h-[216px]" />
        </div>
        <ol className="scene-track relative grid grid-cols-4">
          {STOPS.map((stop, index) => (
            <li key={stop}>
              <button
                type="button"
                aria-pressed={index === step}
                onClick={() => setStep(index as RetestStep)}
                className="scene-heading relative flex min-h-[62px] w-full cursor-pointer flex-col items-center gap-1.5 text-base leading-[1.2] lg:text-lg"
              >
                <span
                  className={`grid size-[37px] place-items-center rounded-full ${
                    index < step ? "bg-[var(--scene-right-mark)] text-[var(--scene-card)]" : `border-4 bg-[var(--scene-card)] ${index === step ? "border-[var(--scene-accent)]" : "border-[var(--scene-track)]"}`
                  }`}
                >
                  {index < step && <Check className="size-5" strokeWidth={3.6} aria-hidden />}
                </span>
                {t(`retestSteps.${stop}`)}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <p role="status" className="scene-heading mt-3 text-center text-[1.06rem] lg:mt-4 lg:text-[1.2rem]">
        {step === 0 ? t("retestStart") : t("retestProgress", { done: step, left: STOPS.length - step })}
      </p>
    </div>
  );
}
