import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { AccountPanel } from "@/components/AccountPanel";

export const metadata = PRIVATE_PAGE;

export default async function AccountPage({
  params,
}: PageProps<"/[locale]/account">) {
  await resolveLocale(params);
  return <AccountPanel />;
}
