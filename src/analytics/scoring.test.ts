import { afterEach, describe, expect, it, vi } from "vitest";
import { initialSession, sessionReducer, type AnswerResult } from "@/practice/session";
import { createPracticeTracker } from "./practice";
import { createScoringFunnel, parseScoringEntry } from "./scoring";

const QUESTION_QUERY = "?utm_source=x&utm_medium=organic_social&utm_campaign=jlpt_scoring_01&utm_content=question";
const tagged = {
  entry_page: "jlpt_scoring",
  entry_source: "x",
  entry_medium: "organic_social",
  entry_campaign: "jlpt_scoring_01",
  entry_content: "question",
};
const untagged = {
  entry_page: "jlpt_scoring",
  entry_source: "untagged",
  entry_medium: "untagged",
  entry_campaign: "untagged",
  entry_content: "untagged",
};
const listening = { locale: "zh", level: "n2", section: "LIS" } as const;
const listeningPath = "/zh/jlpt/n2/practice/lis";

const answer: AnswerResult = {
  questionId: "N2-LIS-0001",
  choice: 3,
  correct: false,
  answer: 2,
  explanation: "private feedback",
  explanationLanguage: "zh",
  transcript: null,
};
const revealed = sessionReducer(sessionReducer(initialSession, { type: "choose", choice: 3 }), { type: "resolved", result: answer });
const finished = sessionReducer(revealed, { type: "next", total: 1 });
const observation = { locale: "zh", source: "practice", generation: 0, available: 1, locked: 0, learnerDay: 0 } as const;

function setup() {
  const emit = vi.fn();
  const funnel = createScoringFunnel(emit);
  const practice = () => createPracticeTracker(emit, funnel.takePracticeContext);
  const arrive = () => {
    funnel.observeLocation("/zh/jlpt/scoring", QUESTION_QUERY);
    funnel.recordPracticeClick(listening);
    funnel.observeLocation(listeningPath, "");
  };
  return { emit, funnel, practice, arrive };
}

describe("scoring campaign tags", () => {
  it.each(["question", "comparison"])("accepts the %s version and ignores unrelated parameters", (content) => {
    const search = `${QUESTION_QUERY.replace("question", content)}&score=90`;
    expect(parseScoringEntry(search)).toEqual({ ...tagged, entry_content: content });
  });

  it.each([
    "",
    "?utm_source=x&utm_content=question",
    QUESTION_QUERY.replace("question", "Question"),
    QUESTION_QUERY.replace("utm_source=x", "utm_source=facebook"),
    QUESTION_QUERY.replace("jlpt_scoring_01", "jlpt_scoring_02"),
    `${QUESTION_QUERY}&utm_content=comparison`,
    "?utm_content=%E0%A4%A",
  ])("merges %s into untagged", (search) => {
    expect(parseScoringEntry(search)).toEqual(untagged);
  });
});

describe("scoring funnel", () => {
  it("emits the four events in order with only whitelisted fields", () => {
    const { emit, practice, arrive } = setup();
    arrive();
    const observe = practice();
    observe({ ...observation, state: revealed });
    observe({ ...observation, state: finished });
    const base = { exam: "jlpt", locale: "zh" };
    const entry = { level: "n2", section: "LIS", ...tagged };
    expect(emit.mock.calls).toEqual([
      ["scoring_page_viewed", { ...base, ...tagged }],
      ["scoring_practice_clicked", { ...base, ...entry }],
      ["practice_first_answer", { ...base, practice_source: "practice", ...entry, learner_day: 0 }],
      ["practice_completed", { ...base, practice_source: "practice", ...entry, answered: 1, correct: 0, locked: 0, available: 1, first_full_set: true }],
    ]);
  });

  it("supports the unprefixed default locale", () => {
    const { emit, funnel } = setup();
    funnel.observeLocation("/jlpt/scoring", "");
    funnel.recordPracticeClick({ locale: "en", level: "n4", section: "REA" });
    funnel.observeLocation("/jlpt/n4/practice/rea", "");
    expect(emit).toHaveBeenNthCalledWith(1, "scoring_page_viewed", { exam: "jlpt", locale: "en", ...untagged });
    expect(funnel.takePracticeContext()).toEqual({ level: "n4", section: "REA", ...untagged });
  });

  it("deduplicates repeated renders and clicks but counts a return visit", () => {
    const { emit, funnel, arrive } = setup();
    funnel.observeLocation("/zh/jlpt/scoring", QUESTION_QUERY);
    funnel.recordPracticeClick(listening);
    arrive();
    arrive();
    expect(emit.mock.calls.map(([event]) => event)).toEqual([
      "scoring_page_viewed", "scoring_practice_clicked", "scoring_page_viewed", "scoring_practice_clicked",
    ]);
  });

  it("ignores clicks outside the scoring page and non-target pages", () => {
    const { emit, funnel } = setup();
    funnel.recordPracticeClick(listening);
    for (const path of ["/", "/zh/jlpt/n2", "/zh/toeic/scoring", "/zh/jlpt/scoring/more", listeningPath]) {
      funnel.observeLocation(path, QUESTION_QUERY);
      funnel.recordPracticeClick(listening);
    }
    expect(emit).not.toHaveBeenCalled();
    expect(funnel.takePracticeContext()).toBeNull();
  });

  it.each([
    ["a direct visit", ["/zh/jlpt/scoring", listeningPath], false],
    ["a detour", ["/zh/jlpt/scoring", "/zh/jlpt/n2", listeningPath], true],
    ["another section", ["/zh/jlpt/scoring", "/zh/jlpt/n2/practice/rea"], true],
    ["another locale", ["/zh/jlpt/scoring", "/ja/jlpt/n2/practice/lis"], true],
    ["leaving and returning", ["/zh/jlpt/scoring", listeningPath, "/zh/pricing", listeningPath], true],
  ])("does not attribute %s", (_, [scoringPath, ...paths], click) => {
    const { funnel } = setup();
    funnel.observeLocation(scoringPath, QUESTION_QUERY);
    if (click) funnel.recordPracticeClick(listening);
    for (const path of paths) funnel.observeLocation(path, "");
    expect(funnel.takePracticeContext()).toBeNull();
  });

  it("does not attribute retries, filtered restarts or a second session", () => {
    const { emit, practice, arrive } = setup();
    arrive();
    const observe = practice();
    observe({ ...observation, state: finished });
    observe({ ...observation, state: finished, generation: 1 });
    practice()({ ...observation, state: finished });
    arrive();
    practice()({ ...observation, state: finished, generation: 1 });
    const practiceEvents = emit.mock.calls.filter(([event]) => event.startsWith("practice_"));
    expect(practiceEvents.map(([event, properties]) => [event, "entry_page" in properties])).toEqual([
      ["practice_first_answer", true], ["practice_completed", true],
      ["practice_completed", false],
      ["practice_first_answer", false], ["practice_completed", false],
      ["practice_first_answer", false], ["practice_completed", false],
    ]);
  });

  it.each(["mistakes", "omikuji", "trial"] as const)("never attributes %s", (source) => {
    const { emit, practice, arrive } = setup();
    arrive();
    practice()({ ...observation, source, state: finished });
    expect(emit.mock.lastCall?.[0]).toBe("practice_completed");
    expect(emit.mock.lastCall?.[1]).not.toHaveProperty("entry_page");
  });
});

describe("scoring funnel delivery", () => {
  afterEach(() => {
    vi.doUnmock("posthog-js");
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ["sends when configured", "phc_abc123", null, 2],
    ["skips an excluded admin browser", "phc_abc123", "1", 0],
    ["skips without a key", "", null, 0],
  ])("%s", async (_, key, optOut, sent) => {
    const capture = vi.fn();
    vi.resetModules();
    vi.doMock("posthog-js", () => ({ default: { init: vi.fn(), capture } }));
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", key);
    vi.stubGlobal("window", { localStorage: { getItem: () => optOut } });
    const { startAnalytics } = await import("./client");
    const { observeScoringLocation, recordScoringPracticeClick } = await import("./scoring");
    startAnalytics();
    observeScoringLocation("/zh/jlpt/scoring", QUESTION_QUERY);
    recordScoringPracticeClick(listening);
    await vi.dynamicImportSettled();
    expect(capture).toHaveBeenCalledTimes(sent);
  });
});
