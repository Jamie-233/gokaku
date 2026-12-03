"use server";

import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { gradeAnswer, type GradedAnswer } from "./practiceContent";

export async function checkAnswer(questionId: unknown, choice: unknown, locale: unknown): Promise<GradedAnswer | null> {
  if (typeof questionId !== "string" || !/^N[1-5]-(VOC|GRA|REA|LIS)-[0-9]{4}$/.test(questionId)) return null;
  if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 1 || choice > 4) return null;
  if (typeof locale !== "string" || !hasLocale(routing.locales, locale)) return null;
  return gradeAnswer(questionId, choice, locale);
}
