import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Daruma } from "./Daruma";

const DOJOS = [
  { exam: "jlpt", color: "#e1312f", href: "/jlpt" },
  { exam: "toeic", color: "#2563eb", href: null },
  { exam: "itpassport", color: "#d99a06", href: null },
  { exam: "eiken", color: "#16a34a", href: null },
] as const;

export async function DojoRow({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "play" });
  return (
    <section aria-labelledby="dojo-title" className="flex flex-col gap-4">
      <h2 id="dojo-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">{t("dojo.title")}</h2>
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0">
        {DOJOS.map(({ exam, color, href }) => {
          const body = (
            <>
              <Daruma leftEye rightEye={href !== null} glow={0} color={color} className="size-12 shrink-0" />
              <span className="min-w-0">
                <span className="block font-[family-name:var(--font-heading)] text-base font-extrabold text-[var(--text-primary)]">
                  {t(`exams.${exam}`)}
                </span>
                <span className="block text-xs text-[var(--text-secondary)]">{t(`exams.${exam}Sub`)}</span>
                {href === null && (
                  <span className="mt-1 inline-block rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                    {t("dojo.soon")}
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={exam} className="w-[74%] shrink-0 snap-start sm:w-auto">
              {href ? (
                <Link href={href} className="card pressable flex h-full items-center gap-3 border-brand-500 p-3.5 hover:bg-[var(--surface-subtle)]">
                  {body}
                </Link>
              ) : (
                <div className="card flex h-full items-center gap-3 border-dashed p-3.5 opacity-80 shadow-none">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
