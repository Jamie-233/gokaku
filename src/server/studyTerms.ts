import { contentScope } from "@/domain/access";
import type { ExamId } from "@/domain/exams";
import { libraryTerms, type LibraryTerm } from "@/study/answerTerms";
import { hasAccess } from "./access";
import { loadStudyLibrary } from "./studyContent";

const KEEP_MS = 10 * 60 * 1000;
const WAIT_MS = 1500;

let kept: { at: number; terms: Promise<LibraryTerm[]> } | null = null;

async function readTerms(): Promise<LibraryTerm[]> {
  const { vocab, grammar } = await loadStudyLibrary();
  return libraryTerms(vocab, grammar);
}

function keptTerms(): Promise<LibraryTerm[]> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.terms;
  const loading = { at: Date.now(), terms: readTerms() };
  kept = loading;
  const forget = () => {
    if (kept === loading) kept = null;
  };
  loading.terms.then((terms) => {
    if (terms.length === 0) forget();
  }, forget);
  return loading.terms;
}

async function openTerms(exam: ExamId, user: { id: string } | null): Promise<LibraryTerm[]> {
  const terms = (await keptTerms()).filter((term) => term.entry.exam === exam);
  const paidLevels = [...new Set(terms.filter((term) => !term.entry.isFree).map((term) => term.entry.level))];
  const unlocked = await Promise.all(paidLevels.map((level) => hasAccess(user, contentScope({ exam, level }))));
  const openLevels = new Set(paidLevels.filter((_, index) => unlocked[index]));
  return terms.filter((term) => term.entry.isFree || openLevels.has(term.entry.level));
}

export async function loadOpenTerms(exam: ExamId, user: { id: string } | null): Promise<LibraryTerm[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<LibraryTerm[]>((resolve) => {
    timer = setTimeout(() => resolve([]), WAIT_MS);
  });
  try {
    return await Promise.race([openTerms(exam, user), late]);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
