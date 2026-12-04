import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { AccountPanel, type AuthState } from "@/components/AccountPanel";
import { createSupabaseServer, fetchEnabledProviders } from "@/auth/server";
import { hasAdminRole } from "@/server/admin";

export const metadata = PRIVATE_PAGE;

async function readAuthState(loginFailed: boolean): Promise<AuthState> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { kind: "unavailable" };
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (user) {
    const metadata = user.user_metadata as { full_name?: unknown; user_name?: unknown };
    const name = [user.email, metadata.full_name, metadata.user_name].find((value) => typeof value === "string" && value);
    return { kind: "signedIn", name: typeof name === "string" ? name : "", admin: await hasAdminRole(supabase, user.id) };
  }
  return { kind: "signedOut", providers: await fetchEnabledProviders(), loginFailed };
}

export default async function AccountPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account">) {
  await resolveLocale(params);
  const { login } = await searchParams;
  return <AccountPanel auth={await readAuthState(login === "failed")} />;
}
