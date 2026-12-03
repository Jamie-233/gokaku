import { PRIVATE_PAGE } from "@/seo/metadata";
import { resolveLocale } from "@/i18n/locale";
import { ReviewRunner } from "@/components/practice/ReviewRunner";

export const metadata = PRIVATE_PAGE;

export default async function ReviewPage({
  params,
}: PageProps<"/[locale]/mistakes/review">) {
  await resolveLocale(params);
  return <ReviewRunner />;
}
