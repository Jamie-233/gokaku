import { resolveLocale } from "@/i18n/locale";
import { MistakesBoard } from "@/components/practice/MistakesBoard";

export default async function MistakesPage({ params }: PageProps<"/[locale]/mistakes">) {
  await resolveLocale(params);
  return <MistakesBoard />;
}
