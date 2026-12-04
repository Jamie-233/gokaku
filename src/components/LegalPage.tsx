import type { Locale } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { CONTACT_EMAIL, LEGAL_UPDATED, type LegalDocument } from "@/legal/documents";

export async function LegalPage({ locale, document }: { locale: Locale; document: LegalDocument }) {
  const t = await getTranslations({ locale, namespace: "legal" });
  const messages = await getMessages({ locale });
  const sections = Object.entries(messages.legal[document].sections);
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-8 leading-relaxed">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">{t(`${document}.title`)}</h1>
        <p className="text-sm text-ink-500 dark:text-ink-400">{t("updated", { date: LEGAL_UPDATED })}</p>
        <p className="text-ink-700 dark:text-ink-200">{t(`${document}.intro`)}</p>
      </header>
      {sections.map(([key, section]) => (
        <section key={key} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold tracking-tight">{section.title}</h2>
          {section.body
            .replaceAll("{email}", CONTACT_EMAIL)
            .split("\n\n")
            .map((paragraph) => (
              <p key={paragraph} className="text-ink-700 dark:text-ink-200">
                {paragraph}
              </p>
            ))}
        </section>
      ))}
    </article>
  );
}
