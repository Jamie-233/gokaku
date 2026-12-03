import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { AccountPanel, type AuthState } from "@/components/AccountPanel";
import { createSupabaseServer } from "@/auth/server";

export const metadata = PRIVATE_PAGE;

async function readAuthState(): Promise<AuthState> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { kind: "unavailable" };
  const { data } = await supabase.auth.getUser();
  return data.user?.email ? { kind: "signedIn", email: data.user.email } : { kind: "signedOut" };
}

export default async function AccountPage({
  params,
}: PageProps<"/[locale]/account">) {
  await resolveLocale(params);
  return <AccountPanel auth={await readAuthState()} />;
}
