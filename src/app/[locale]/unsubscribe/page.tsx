import { getTranslations } from "next-intl/server";
import { WasureArt } from "@/components/wasure/WasureArt";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { PRIVATE_PAGE } from "@/seo/metadata";

export const metadata = PRIVATE_PAGE;

export default async function UnsubscribePage({ params, searchParams }: PageProps<"/[locale]/unsubscribe">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "reminder.unsubscribe" });
  const { token, status } = await searchParams;
  const tokenValue = typeof token === "string" ? token : "";
  const message = status === "done" ? t("done") : status ? t("invalid") : null;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <section className="card flex flex-col items-center gap-4 p-6 text-center">
        <WasureArt scene={status === "done" ? "hero" : "hungry-push"} className="size-28" />
        <h1 className="text-2xl font-extrabold tracking-tight">{t("title")}</h1>
        {message ? (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {message}
          </p>
        ) : tokenValue ? (
          <form method="post" action="/api/reminders/unsubscribe" className="flex flex-col items-center gap-4">
            <p className="text-sm text-[var(--text-secondary)]">{t("confirm")}</p>
            <input type="hidden" name="token" value={tokenValue} />
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="pressable pop h-12 rounded-2xl bg-brand-500 px-6 font-bold text-white">
              {t("button")}
            </button>
          </form>
        ) : (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {t("invalid")}
          </p>
        )}
        <Link href="/account" className="text-sm font-semibold text-[var(--text-muted)] underline">
          {t("account")}
        </Link>
      </section>
    </div>
  );
}
