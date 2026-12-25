import { redirect } from "next/navigation";
import { safeNextPath } from "@/auth/oauth";
import { createSupabaseServer, fetchEnabledProviders } from "@/auth/server";
import { LoginCard } from "@/components/AccountPanel";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { localizedPath } from "@/seo/site";

export const metadata = PRIVATE_PAGE;

export default async function LoginPage({
  params,
  searchParams,
}: PageProps<"/[locale]/login">) {
  const locale = await resolveLocale(params);
  const query = await searchParams;
  const destination = safeNextPath(query.next, localizedPath(locale, "/account"));
  const loginFailed = query.login === "failed";

  const supabase = await createSupabaseServer();
  if (!supabase) {
    return <LoginCard auth={{ kind: "unavailable" }} redirectTo={destination} />;
  }

  const { data } = await supabase.auth.getUser();
  if (data.user) {
    redirect(destination);
  }

  const providers = await fetchEnabledProviders();
  return (
    <LoginCard
      auth={{ kind: "signedOut", providers, loginFailed }}
      redirectTo={destination}
    />
  );
}
