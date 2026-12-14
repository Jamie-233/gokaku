import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ADMIN_LOCALE } from "@/admin/guard";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { ExcludeFromAnalytics } from "@/components/admin/ExcludeFromAnalytics";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { isAdmin } from "@/server/admin";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/theme/themes";
import { FONT_VARIABLES } from "../fonts";
import "../globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin" });
  return { ...PRIVATE_PAGE, title: { default: t("console"), template: `%s · ${t("console")}` } };
}

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const messages = await getMessages({ locale: ADMIN_LOCALE });
  const admin = await isAdmin();
  return (
    <html lang={ADMIN_LOCALE} data-theme={DEFAULT_THEME} suppressHydrationWarning className={FONT_VARIABLES}>
      <body className="min-h-dvh font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <NextIntlClientProvider locale={ADMIN_LOCALE} messages={messages}>
          {admin && <AdminHeader />}
          {admin && <ExcludeFromAnalytics />}
          <main className="mx-auto max-w-6xl px-4 pt-6 pb-16">{children}</main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
