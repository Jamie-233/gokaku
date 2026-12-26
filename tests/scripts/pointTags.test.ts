import { expect, it } from "vitest";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { validateContent } from "@/content/validate";
import { loadStudyLibrary } from "@/server/studyContent";
import { pointsOf } from "@/study/terms";

it("points every tagged question to an entry of the library", async () => {
  const { content } = validateContent(await readWorkingSnapshot(process.cwd()), null, null);
  const { vocab, grammar } = await loadStudyLibrary();
  const known = new Set([...vocab, ...grammar].map((entry) => entry.id));
  const missing = content.questions.flatMap((question) => pointsOf(question.tags).filter((id) => !known.has(id)).map((id) => `${question.id} → ${id}`));
  expect(content.questions.length).toBeGreaterThan(0);
  expect(missing).toEqual([]);
});
