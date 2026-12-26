import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { preload } from "react-dom";
import { ExamHub } from "@/components/home/ExamHub";
import { ExamPicker } from "@/components/home/ExamPicker";
import { HomeExamProvider } from "@/components/home/HomeExam";
import { HomeQuestion, type HomeSample } from "@/components/home/HomeQuestion";
import { CloudEdge, FlatMonster, ForkMonster, PlateScore, PlateSections, PlateTime } from "@/components/home/monsters";
import { Mouth } from "@/components/home/Mouth";
import { RetestTrack } from "@/components/home/RetestTrack";
import { StartLink } from "@/components/home/StartLink";
import { EXAMS, type ExamId } from "@/domain/exams";
import { examTargets, orderedExams, type ExamCard } from "@/domain/examUi";
import { HEADING_ZH_FACE, HEADING_ZH_URL } from "@/fonts/headingZh";
import { LANGUAGES, type LanguageCode } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { openExamList } from "@/seo/examList";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import { loadExamFacts, loadHomeQuestion } from "@/server/practiceContent";
import "@/components/home/art.css";
import "@/components/home/scene.css";

export const revalidate = 3600;

const SAMPLE_EXAMS = 3;

const PLATES = [
  { key: "mockSections", Plate: PlateSections },
  { key: "mockTime", Plate: PlateTime },
  { key: "mockScore", Plate: PlateScore },
] as const;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.home" });
  return pageMetadata({ locale, path: "/", title: t("title"), description: t("description") });
}

async function examCards(locale: LanguageCode, live: readonly ExamId[], upcoming: readonly ExamId[]): Promise<ExamCard[]> {
  const t = await getTranslations({ locale, namespace: "play" });
  return Promise.all(
    [...live, ...upcoming].map(async (id): Promise<ExamCard> => {
      const open = live.includes(id);
      return {
        id,
        category: EXAMS[id].category,
        live: open,
        name: t(`exams.${id}`),
        fullName: t(`exams.${id}Sub`),
        scale: t(`examScale.${id}`),
        rule: t(`examRule.${id}`),
        facts: open ? await loadExamFacts(id) : null,
        targets: open ? examTargets(id) : [],
        terms: EXAMS[id].searchTerms,
      };
    }),
  );
}

async function homeSamples(live: readonly ExamId[]): Promise<HomeSample[]> {
  const samples = await Promise.all(
    live.slice(0, SAMPLE_EXAMS).map(async (exam) => {
      const sample = EXAMS[exam].sample;
      const question = sample && (await loadHomeQuestion(sample.questionId));
      return sample && question ? { exam, label: sample.label, question } : null;
    }),
  );
  return samples.filter((sample) => sample !== null);
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const { live, upcoming } = orderedExams(locale);
  const [seo, t, cards, samples, examList] = await Promise.all([
    getTranslations({ locale, namespace: "seo.home" }),
    getTranslations({ locale, namespace: "home" }),
    examCards(locale, live, upcoming),
    homeSamples(live),
    openExamList(locale),
  ]);
  if (locale === "zh") preload(HEADING_ZH_URL, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  return (
    <HomeExamProvider cards={cards}>
      {locale === "zh" && <style>{HEADING_ZH_FACE}</style>}
      <JsonLd
        data={{
          "@type": "WebSite",
          name: SITE_NAME,
          url: absoluteUrl(locale, "/"),
          inLanguage: LANGUAGES[locale].hreflang,
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            alternateName: BRAND_NAME,
            description: seo("organization"),
            url: SITE_URL,
            logo: `${SITE_URL}/icons/icon-512.png`,
            sameAs: [...OFFICIAL_PROFILES],
          },
        }}
      />
      <JsonLd data={examList} />
      <div className="home-scene">
        <section aria-labelledby="home-title" className="relative overflow-x-clip bg-[var(--scene-hero)]">
          <div className="scene-wrap lg:grid lg:grid-cols-[minmax(0,1fr)_390px] lg:items-center lg:gap-8 xl:grid-cols-[1fr_500px] xl:gap-10">
            <div className="min-w-0 lg:pb-16">
              <p className="scene-heading scene-outline inline-block rounded-full bg-[var(--scene-card)] px-3.5 py-[3px] text-[0.9rem] lg:px-[18px] lg:py-[5px] lg:text-lg">{t("kicker")}</p>
              <h1 id="home-title" className="scene-title mt-2 lg:mt-4">{t("title")}</h1>
              <p className="mt-1.5 max-w-[27em] text-[0.94rem] leading-[1.52] whitespace-pre-line lg:mt-3.5 lg:text-[1.2rem]">{t("lead")}</p>
              <div className="mt-[11px] lg:mt-7">
                <ExamPicker />
              </div>
              <StartLink className="mt-2 w-full sm:w-auto lg:mt-4 lg:min-h-[62px] lg:px-10 lg:text-[1.3rem]" />
            </div>
            <Mouth className="-mx-5 mt-5 w-[calc(100%+2.5rem)] [clip-path:inset(-100px_-100px_0_-100px)] min-[440px]:mx-auto lg:mt-0 lg:w-full lg:self-end" />
          </div>
          <CloudEdge className="-bottom-px left-[9%] text-[var(--scene-paper)]" />
        </section>

        {samples.length > 0 && (
          <section aria-labelledby="trial-title" className="relative overflow-x-clip bg-[var(--scene-paper)] pt-[52px] pb-[74px] lg:pt-[104px] lg:pb-[116px]">
            <div className="scene-wrap grid gap-[62px] lg:grid-cols-[1fr_1.16fr] lg:items-start lg:gap-11">
              <div className="min-w-0">
                <h2 id="trial-title" className="scene-subtitle lg:pt-9">{t("trialTitle")}</h2>
                <p className="mt-2 max-w-[27em] text-[1.06rem] text-pretty lg:text-balance text-[var(--scene-soft)] lg:text-[1.2rem]">{t("trialBody")}</p>
              </div>
              <HomeQuestion samples={samples} />
            </div>
            <CloudEdge className="-bottom-px left-[min(70%,calc(100%-104px))] text-[var(--scene-blue)]" />
          </section>
        )}

        <section id="exams" aria-labelledby="exams-title" className="relative bg-[var(--scene-blue)] pt-[60px] pb-[82px] lg:pt-[92px] lg:pb-[104px]">
          <div className="scene-wrap">
            <h2 id="exams-title" className="scene-subtitle">{t("examsTitle")}</h2>
            <p className="mt-2 text-[1.06rem] text-[var(--scene-soft-blue)] lg:text-[1.2rem]">{t("examsBody")}</p>
            <ExamHub />
          </div>
          <CloudEdge className="-bottom-px left-[12%] text-[var(--scene-paper)]" />
        </section>

        <section aria-labelledby="retest-title" className="relative overflow-x-clip bg-[var(--scene-paper)] pt-16 pb-[66px] lg:py-[104px]">
          <div className="scene-wrap grid gap-[26px] lg:grid-cols-[1fr_1.16fr] lg:items-start lg:gap-11">
            <div className="min-w-0">
              <h2 id="retest-title" className="scene-subtitle lg:pt-9">{t("retestTitle")}</h2>
              <p className="mt-2 max-w-[27em] text-[1.06rem] text-pretty lg:text-balance text-[var(--scene-soft)] lg:text-[1.2rem]">{t("retestBody")}</p>
            </div>
            <RetestTrack samples={samples} />
          </div>
          <CloudEdge className="-bottom-px left-[min(66%,calc(100%-104px))] text-[var(--scene-teal)]" />
        </section>

        <section aria-labelledby="mock-title" className="relative overflow-hidden bg-[var(--scene-teal)] pt-[62px] lg:pt-24">
          <div className="scene-wrap grid gap-1 lg:grid-cols-[1.25fr_0.75fr] lg:items-end lg:gap-10">
            <div className="min-w-0 lg:pb-[88px]">
              <h2 id="mock-title" className="scene-subtitle">{t("mockTitle")}</h2>
              <p className="mt-2 max-w-[27em] text-[1.06rem] text-pretty lg:text-balance text-[var(--scene-soft-teal)] lg:text-[1.2rem]">{t("mockBody")}</p>
              <ul className="mt-[22px] flex gap-2.5 lg:mt-[30px] lg:gap-[26px]">
                {PLATES.map(({ key, Plate }) => (
                  <li key={key} className="scene-heading max-w-[170px] min-w-0 flex-1 text-center text-base leading-[1.3] lg:max-w-40 lg:text-[1.2rem]">
                    <Plate className="mb-2 w-full" />
                    {t(key)}
                  </li>
                ))}
              </ul>
              <a href="#exams" className="scene-button mt-[22px]">
                {t("mockCta")}
                <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
              </a>
            </div>
            <ForkMonster className="mx-auto mt-3.5 -mb-1.5 h-[226px] lg:mt-0 lg:-mb-2.5 lg:h-[370px]" />
          </div>
          <CloudEdge className="-bottom-px left-[8%] text-[var(--scene-hero)]" />
        </section>

        <section aria-labelledby="end-title" className="bg-[var(--scene-hero)] pt-[60px] pb-20 text-center lg:pt-[86px] lg:pb-24">
          <div className="scene-wrap flex flex-col items-center">
            <FlatMonster className="mb-4 w-[270px] lg:w-[380px]" />
            <h2 id="end-title" className="scene-subtitle">{t("endTitle")}</h2>
            <p className="mt-3 mb-6 text-[1.06rem]">{t("endBody")}</p>
            <StartLink />
          </div>
        </section>
      </div>
    </HomeExamProvider>
  );
}
