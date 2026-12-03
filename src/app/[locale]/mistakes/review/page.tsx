import { resolveLocale } from "@/i18n/locale";
import { ReviewRunner } from "@/components/practice/ReviewRunner";

export default async function ReviewPage({ params }: PageProps<"/[locale]/mistakes/review">) {
  await resolveLocale(params);
  return <ReviewRunner />;
}
