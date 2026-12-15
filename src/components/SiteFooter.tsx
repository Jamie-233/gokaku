import { getTranslations } from "next-intl/server";
import { WasureFace } from "@/components/wasure/WasureFace";
import { Link } from "@/i18n/navigation";

export async function SiteFooter() {
  const t = await getTranslations("legal.footer");
  const wasure = await getTranslations("wasure");
  return (
    <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[var(--border-nav)] pt-6 text-sm text-[var(--text-muted)]">
      <span className="flex w-full items-center justify-center gap-2 font-semibold text-[var(--text-secondary)]">
        <WasureFace mood="happy" className="size-8" />
        {wasure("name")} · {wasure("tagline")}
      </span>
      <span>© gokaku.me</span>
      <Link href="/jlpt" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("levels")}
      </Link>
      <Link href="/toeic" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("toeic")}
      </Link>
      <Link href="/jlpt/textbooks" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("textbooks")}
      </Link>
      <Link href="/jlpt/schedule" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("schedule")}
      </Link>
      <Link href="/pricing" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("pricing")}
      </Link>
      <Link href="/privacy" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("privacy")}
      </Link>
      <Link href="/terms" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("terms")}
      </Link>
    </footer>
  );
}
