"use client";

import { useTranslations } from "next-intl";
import { useHomeExam } from "./HomeExam";
import { HungryMonster } from "./monsters";
import { ExamSnack } from "./snacks";

export function Mouth({ className }: { className?: string }) {
  const t = useTranslations("home");
  const { current, card } = useHomeExam();
  const label = current.target.toUpperCase();
  return (
    <HungryMonster label={t("mouthLabel", { exam: `${card.name} ${label}`.trim() })} className={className}>
      <ExamSnack key={`${current.exam} ${label}`} exam={current.exam} label={label} />
    </HungryMonster>
  );
}
