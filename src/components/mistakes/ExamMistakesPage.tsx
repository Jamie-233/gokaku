import { getNow } from "next-intl/server";
import { MistakesBoard } from "@/components/practice/MistakesBoard";
import type { ExamId } from "@/domain/exams";
import { parseMistakeFilter } from "@/practice/mistakeFilter";
import { getSignedInUser } from "@/server/access";
import { loadCloudMistakes } from "@/server/attempts";

type SearchParams = Record<string, string | string[] | undefined>;

function readParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export async function ExamMistakesPage({
  exam,
  searchParams,
}: {
  exam: ExamId;
  searchParams: SearchParams;
}) {
  const filter = parseMistakeFilter(exam, {
    level: readParam(searchParams, "level"),
    section: readParam(searchParams, "section"),
    part: readParam(searchParams, "part"),
  });
  const user = await getSignedInUser();
  const book = user ? await loadCloudMistakes(user.id, exam) : null;
  return (
    <MistakesBoard
      exam={exam}
      cloudItems={book?.items ?? null}
      unavailable={book?.unavailable ?? []}
      userId={user?.id ?? null}
      filter={filter}
      loadedAt={(await getNow()).getTime()}
    />
  );
}
