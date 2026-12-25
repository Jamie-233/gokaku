import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { campaignParams } from "@/analytics/attribution";
import { isEmbeddedBrowser } from "@/auth/embeddedBrowser";
import { safeNextPath } from "@/auth/oauth";
import { createSupabaseServer, fetchEnabledProviders } from "@/auth/server";
import { LoginCard } from "@/components/AccountPanel";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { localizedPath } from "@/seo/site";
import { readAttribution } from "@/server/attribution";

export const metadata = PRIVATE_PAGE;

export default async function LoginPage({
  params,
  searchParams,
}: PageProps<"/[locale]/login">) {
  const locale = await resolveLocale(params);
  const query = await searchParams;
  const destination = safeNextPath(query.next, localizedPath(locale, "/account"));

  const supabase = await createSupabaseServer();
  if (!supabase) {
    return <LoginCard auth={{ kind: "unavailable" }} redirectTo={destination} />;
  }

  const { data } = await supabase.auth.getUser();
  if (data.user) {
    redirect(destination);
  }

  const embeddedBrowser = isEmbeddedBrowser((await headers()).get("user-agent"));
  if (embeddedBrowser && query.utm_source === undefined) {
    const campaign = campaignParams(await readAttribution());
    if (campaign.utm_source) {
      const current = Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string");
      const address = new URLSearchParams({ ...Object.fromEntries(current), ...campaign });
      redirect(`${localizedPath(locale, "/login")}?${address}`);
    }
  }

  const providers = await fetchEnabledProviders();
  return (
    <LoginCard
      auth={{ kind: "signedOut", providers, embeddedBrowser }}
      redirectTo={destination}
      failed={query.login === "failed"}
    />
  );
}
