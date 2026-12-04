import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Noto_Sans_JP } from "next/font/google";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { EasterEggs } from "@/components/EasterEggs";
import { SiteHeader } from "@/components/SiteNav";
import { SiteFooter } from "@/components/SiteFooter";
import { SHARE_IMAGE } from "@/seo/metadata";
import { SITE_URL } from "@/seo/site";
import { resolveLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import "../globals.css";

const vietnameseFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vi",
});

const japaneseFont = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jp",
  preload: false,
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0d14" },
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
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("title"), template: "%s · gokaku.me" },
    description: t("description"),
    openGraph: { images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", images: [SHARE_IMAGE] },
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
      className={`${vietnameseFont.variable} ${japaneseFont.variable}`}
    >
      <body className="min-h-dvh font-sans antialiased">
        <NextIntlClientProvider>
          <SiteHeader />
          <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 md:pb-16">
            {children}
            <SiteFooter />
          </main>
          <BottomNav />
          <EasterEggs />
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
