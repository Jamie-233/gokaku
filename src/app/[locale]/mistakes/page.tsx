import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { MistakesBoard } from "@/components/practice/MistakesBoard";

export const metadata = PRIVATE_PAGE;

export default async function MistakesPage({
  params,
}: PageProps<"/[locale]/mistakes">) {
  await resolveLocale(params);
  return <MistakesBoard />;
}
