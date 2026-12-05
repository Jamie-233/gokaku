import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { MistakesBoard } from "@/components/practice/MistakesBoard";
import { getSignedInUser } from "@/server/access";
import { loadCloudMistakes } from "@/server/attempts";

export const metadata = PRIVATE_PAGE;

export default async function MistakesPage({
  params,
}: PageProps<"/[locale]/mistakes">) {
  await resolveLocale(params);
  const user = await getSignedInUser();
  const cloudItems = user ? await loadCloudMistakes(user.id) : null;
  return <MistakesBoard cloudItems={cloudItems} userId={user?.id ?? null} />;
}
