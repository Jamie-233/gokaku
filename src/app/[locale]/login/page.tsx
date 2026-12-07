import { redirect } from "next/navigation";
import { createSupabaseServer, fetchEnabledProviders } from "@/auth/server";
import { LoginCard } from "@/components/AccountPanel";
import { resolveLocale } from "@/i18n/locale";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { localizedPath } from "@/seo/site";

export const metadata = PRIVATE_PAGE;

function sanitizeNextPath(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export default async function LoginPage({
  params,
  searchParams,
}: PageProps<"/[locale]/login">) {
  const locale = await resolveLocale(params);
  const query = await searchParams;
  const destination = sanitizeNextPath(query.next, localizedPath(locale, "/account"));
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
