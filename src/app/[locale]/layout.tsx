import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Analytics } from "@/components/Analytics";
import { BottomNav } from "@/components/BottomNav";
import { EasterEggs } from "@/components/EasterEggs";
import { LocalRecordsWatch } from "@/components/LocalRecordsWatch";
import { SiteHeader } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { shareImage } from "@/seo/shareImages";
import { SITE_URL } from "@/seo/site";
import { resolveLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/theme/themes";
import { FONT_VARIABLES } from "../fonts";
import "../globals.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0f131f" },
  ],
  viewportFit: "cover",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "metadata" });
  const images = [shareImage(locale, null)];
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("title"), template: "%s · gokaku.me" },
    description: t("description"),
    openGraph: { images },
    twitter: { card: "summary_large_image", images },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = await resolveLocale(params);

  return (
    <html
      lang={locale}
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={FONT_VARIABLES}
    >
      <body className="min-h-dvh font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <NextIntlClientProvider>
          <LocalRecordsWatch />
          <SiteHeader />
          <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 md:pb-16">
            {children}
            <SiteFooter />
          </main>
          <BottomNav />
          <EasterEggs />
          <Analytics />
        </NextIntlClientProvider>
        {process.env.VERCEL && (
          <Script
            src="/_vercel/insights/script.js"
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
