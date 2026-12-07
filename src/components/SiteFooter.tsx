import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function SiteFooter() {
  const t = await getTranslations("legal.footer");
  return (
    <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[var(--border-nav)] pt-6 text-sm text-[var(--text-muted)]">
      <span>© gokaku.me</span>
      <Link href="/jlpt" className="underline-offset-4 hover:text-[var(--text-primary)] hover:underline">
        {t("levels")}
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
