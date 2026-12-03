import { resolveLocale } from "@/i18n/locale";
import { AccountPanel } from "@/components/AccountPanel";

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  await resolveLocale(params);
  return <AccountPanel />;
}
