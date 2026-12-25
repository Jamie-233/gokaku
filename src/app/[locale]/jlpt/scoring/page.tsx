import { ArrowRight, CheckCircle2, ExternalLink, Info } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Faq } from "@/components/Faq";
import { SameTotalExample } from "@/components/scoring/SameTotalExample";
import { ScoringChecker } from "@/components/scoring/ScoringChecker";
import { ScoringPracticeLink } from "@/components/scoring/ScoringPracticeLink";
import { LEVELS } from "@/domain/jlpt";
import { SCORING_RULES, SCORING_SOURCE } from "@/domain/jlptScore";
import { LEVEL_COLORS } from "@/domain/jlptStage";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { breadcrumbList } from "@/seo/breadcrumbs";
import { scoringFaq } from "@/seo/jlptFaq";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/scoring">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.scoring" });
  return pageMetadata({
    locale,
    path: "/jlpt/scoring",
    title: t("title"),
    description: t("description"),
  });
}

export default async function JlptScoringPage({
  params,
}: PageProps<"/[locale]/jlpt/scoring">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "scoring" });
  const level = await getTranslations({ locale, namespace: "level" });
  const categories = await getTranslations({ locale, namespace: "mock.result.categories" });
  const faq = await getTranslations({ locale, namespace: "faq" });
  const nav = await getTranslations({ locale, namespace: "nav" });
  const names = await getTranslations({ locale, namespace: "play.exams" });
  const faqItems = await scoringFaq(locale);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <JsonLd
        data={breadcrumbList(locale, [
          { name: nav("home"), path: "/" },
          { name: names("jlpt"), path: "/jlpt" },
          { name: t("title"), path: "/jlpt/scoring" },
        ])}
      />
      <header className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        <section aria-labelledby="why-title" className="flex flex-col gap-3">
          <h2 id="why-title" className="text-lg font-bold tracking-tight">
            {t("whyTitle")}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t("whyAnswer")}</p>
          <SameTotalExample />
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t("exampleNote")}</p>
          <div>
            <ScoringPracticeLink level="n2" section="LIS" />
          </div>
        </section>
      </header>

      <ScoringChecker />

      <section aria-labelledby="rules-title" className="card flex flex-col gap-3 p-5">
        <h2 id="rules-title" className="text-lg font-bold tracking-tight">
          {t("rulesTitle")}
        </h2>
        <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {(["ruleScale", "ruleSections", "ruleBoth"] as const).map((key) => (
            <li key={key} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="levels-title" className="flex flex-col gap-4">
        <h2 id="levels-title" className="text-lg font-bold tracking-tight">
          {t("levelsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {LEVELS.toReversed().map((id) => {
            const rule = SCORING_RULES[id];
            return (
              <li key={id} className="card flex flex-col gap-3 p-4">
                <div className="flex items-center gap-3">
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-xl border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] font-[family-name:var(--font-heading)] font-extrabold ${LEVEL_COLORS[id].tile}`}
                  >
                    {id.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-[var(--text-muted)]">{t("overall")}</span>
                    <span className="font-extrabold tabular-nums">
                      {level("passScore", { mark: rule.totalPassMark, max: rule.totalMax })}
                    </span>
                  </span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-muted)]">{t("sectional")}</h3>
                  <dl className="mt-1 divide-y divide-[var(--border-nav)] text-sm">
                    {rule.categories.map((category) => (
                      <div key={category.key} className="flex items-center justify-between gap-3 py-2">
                        <dt className="text-[var(--text-secondary)]">{categories(category.key)}</dt>
                        <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                          {level("passScore", { mark: category.passMark, max: category.maxScore })}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <Link
                  href={`/jlpt/${id}`}
                  className="inline-flex min-h-8 items-center gap-1.5 self-start text-sm font-semibold text-brand-500 underline-offset-4 hover:underline"
                >
                  {t("practiceLink", { level: id.toUpperCase() })}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card flex flex-col gap-3 p-5 text-sm text-[var(--text-secondary)]">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
          <span>{t("estimateNote")}</span>
        </p>
        <a
          href={SCORING_SOURCE.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-brand-500 underline-offset-4 hover:underline"
        >
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          {t("source", { title: SCORING_SOURCE.title })}
        </a>
      </section>

      <Faq title={faq("title")} items={faqItems} />
    </div>
  );
}
