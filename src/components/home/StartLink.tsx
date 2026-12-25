"use client";

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { firstSetHref } from "@/domain/currentExam";
import { Link } from "@/i18n/navigation";
import { useHomeExam } from "./HomeExam";

export function StartLink({ className = "" }: { className?: string }) {
  const t = useTranslations("home");
  const { current } = useHomeExam();
  return (
    <Link href={firstSetHref(current)} className={`scene-button ${className}`}>
      {t("start")}
      <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
    </Link>
  );
}
