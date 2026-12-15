import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { AccountPanel, type AuthState } from "@/components/AccountPanel";
import { createSupabaseServer, fetchEnabledProviders } from "@/auth/server";
import { hasAdminRole } from "@/server/admin";
import { listUserEntitlements } from "@/server/access";
import { loadReminderSettings } from "@/server/reminderActions";

export const metadata = PRIVATE_PAGE;

async function readAuthState(loginFailed: boolean): Promise<AuthState> {
  const supabase = await createSupabaseServer();
  if (!supabase) return { kind: "unavailable" };
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (user) {
    const metadata = user.user_metadata as { full_name?: unknown; user_name?: unknown };
    const name = [user.email, metadata.full_name, metadata.user_name].find((value) => typeof value === "string" && value);
    const [admin, entitlements, reminder] = await Promise.all([
      hasAdminRole(supabase, user.id),
      listUserEntitlements(user.id),
      loadReminderSettings(),
    ]);
    const now = Date.now();
    const active = entitlements.filter((row) => row.expiresAt === null || Date.parse(row.expiresAt) > now);
    const hasCustomer = entitlements.some((row) => Boolean(row.stripeCustomerId));
    return {
      kind: "signedIn",
      name: typeof name === "string" ? name : "",
      admin,
      entitlements: active.map((row) => ({ scope: row.scope, expiresAt: row.expiresAt })),
      hasBillingCustomer: hasCustomer,
      reminder,
    };
  }
  return { kind: "signedOut", providers: await fetchEnabledProviders(), loginFailed };
}

export default async function AccountPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account">) {
  await resolveLocale(params);
  const { login } = await searchParams;
  const auth = await readAuthState(login === "failed");
  return <AccountPanel auth={auth} />;
}
