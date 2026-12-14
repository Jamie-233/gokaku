import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { MistakesBoard } from "@/components/practice/MistakesBoard";
import { getSignedInUser } from "@/server/access";
import { loadCloudMistakes } from "@/server/attempts";
import { parseMistakeType } from "@/practice/mistakeFilter";

export const metadata = PRIVATE_PAGE;

export default async function MistakesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/mistakes">) {
  await resolveLocale(params);
  const { level, section } = await searchParams;
  const type = parseMistakeType(typeof level === "string" ? level : undefined, typeof section === "string" ? section : undefined);
  const user = await getSignedInUser();
  const cloudItems = user ? await loadCloudMistakes(user.id) : null;
  return <MistakesBoard cloudItems={cloudItems} userId={user?.id ?? null} type={type} />;
}
