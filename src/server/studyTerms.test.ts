import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasAccess } from "./access";
import { loadStudyLibrary } from "./studyContent";

vi.mock("./access", () => ({ hasAccess: vi.fn(async () => false) }));
vi.mock("./studyContent", () => ({ loadStudyLibrary: vi.fn() }));

const entry = (id: string, isFree = true, exam = "jlpt") => ({ id, exam, level: "n2", word: id, reading: "", partOfSpeech: "", audioId: null, isFree });
const library = (...vocab: ReturnType<typeof entry>[]) => ({ textbooks: [], vocab, grammar: [] }) as unknown as Awaited<ReturnType<typeof loadStudyLibrary>>;

async function freshLoader() {
  vi.resetModules();
  return (await import("./studyTerms")).loadOpenTerms;
}

describe("loadOpenTerms", () => {
  beforeEach(() => {
    vi.mocked(loadStudyLibrary).mockReset();
    vi.mocked(hasAccess).mockReset().mockResolvedValue(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns only the entries of the exam that the learner may see", async () => {
    vi.mocked(loadStudyLibrary).mockResolvedValue(library(entry("free"), entry("paid", false), entry("other", true, "toeic")));
    const load = await freshLoader();
    expect((await load("jlpt", null)).map((term) => term.entry.id)).toEqual(["free"]);
    vi.mocked(hasAccess).mockResolvedValue(true);
    expect((await load("jlpt", { id: "u" })).map((term) => term.entry.id)).toEqual(["free", "paid"]);
    expect(hasAccess).toHaveBeenLastCalledWith({ id: "u" }, "level:n2");
    expect(loadStudyLibrary).toHaveBeenCalledTimes(1);
  });

  it("tries again after an empty or failed read", async () => {
    vi.mocked(loadStudyLibrary).mockResolvedValueOnce(library()).mockRejectedValueOnce(new Error("refused")).mockResolvedValue(library(entry("free")));
    const load = await freshLoader();
    expect(await load("jlpt", null)).toEqual([]);
    expect(await load("jlpt", null)).toEqual([]);
    expect(await load("jlpt", null)).toHaveLength(1);
  });

  it("does not hold back the explanation when the library is slow", async () => {
    vi.useFakeTimers();
    vi.mocked(loadStudyLibrary).mockReturnValue(new Promise(() => undefined));
    const load = await freshLoader();
    const pending = load("jlpt", null);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await pending).toEqual([]);
  });
});
