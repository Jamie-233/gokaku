import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function SiteFooter() {
  const t = await getTranslations("legal.footer");
  return (
    <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-ink-500 dark:text-ink-400">
      <span>© gokaku.me</span>
      <Link href="/privacy" className="underline-offset-4 hover:underline">
        {t("privacy")}
      </Link>
      <Link href="/terms" className="underline-offset-4 hover:underline">
        {t("terms")}
      </Link>
    </footer>
  );
}
