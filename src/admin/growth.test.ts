import { describe, expect, it } from "vitest";
import { buildGrowthFunnel, buildRetention, buildSegmentFunnel, channelLabel, buildOmikujiMetrics, cohortStart, cohortWeeks, formedHabit, jstWeekStart, mainLevel, withLandingLocale, type GrowthInput } from "./growth";

const NOW = new Date("2026-12-07T03:00:00Z");

function input(partial: Partial<GrowthInput>): GrowthInput {
  return { signups: [], attempts: [], mockSubmissions: [], purchases: [], ...partial };
}

describe("jstWeekStart", () => {
  it("starts weeks on Monday 00:00 in Japan time", () => {
    expect(jstWeekStart("2026-11-29T14:59:59Z")).toBe("2026-11-23");
    expect(jstWeekStart("2026-11-29T15:00:00Z")).toBe("2026-11-30");
    expect(jstWeekStart("2026-12-06T14:59:59Z")).toBe("2026-11-30");
  });
});

describe("cohortWeeks", () => {
  it("lists the last eight weeks ending with the current one", () => {
    expect(cohortWeeks(NOW)).toEqual([
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
    ]);
  });

  it("starts the query window at the first cohort Monday in Japan time", () => {
    expect(cohortStart(NOW)).toBe("2026-10-18T15:00:00.000Z");
  });
});

describe("formedHabit", () => {
  const at = (iso: string) => Date.parse(iso);

  it("needs answers on three Japan dates within seven days of the first answer", () => {
    expect(formedHabit([at("2026-12-01T01:00:00Z"), at("2026-12-03T01:00:00Z"), at("2026-12-07T23:00:00Z")])).toBe(true);
  });

  it("ignores answers seven days or more after the first", () => {
    expect(formedHabit([at("2026-12-01T01:00:00Z"), at("2026-12-03T01:00:00Z"), at("2026-12-08T01:00:00Z")])).toBe(false);
  });

  it("counts Japan dates, not UTC dates", () => {
    expect(formedHabit([at("2026-12-01T14:00:00Z"), at("2026-12-01T16:00:00Z"), at("2026-12-02T16:00:00Z")])).toBe(true);
    expect(formedHabit([at("2026-12-01T15:30:00Z"), at("2026-12-01T20:00:00Z"), at("2026-12-02T14:00:00Z")])).toBe(false);
  });

  it("is false for users who never answered", () => {
    expect(formedHabit([])).toBe(false);
  });
});

describe("buildGrowthFunnel", () => {
  it("counts each stage per signup week and in total", () => {
    const funnel = buildGrowthFunnel(
      input({
        signups: [
          { user_id: "a", created_at: "2026-11-30T00:00:00Z" },
          { user_id: "b", created_at: "2026-12-01T00:00:00Z" },
          { user_id: "c", created_at: "2026-12-06T16:00:00Z" },
          { user_id: "old", created_at: "2026-10-01T00:00:00Z" },
        ],
        attempts: [
          { user_id: "a", answered_at: "2026-11-30T01:00:00Z" },
          { user_id: "a", answered_at: "2026-12-01T01:00:00Z" },
          { user_id: "a", answered_at: "2026-12-02T01:00:00Z" },
          { user_id: "b", answered_at: "2026-12-01T01:00:00Z" },
          { user_id: "c", answered_at: "2026-12-06T17:00:00Z" },
          { user_id: "old", answered_at: "2026-11-30T01:00:00Z" },
        ],
        mockSubmissions: [
          { user_id: "a", mode: "study" },
          { user_id: "a", mode: "exam" },
          { user_id: "b", mode: "exam" },
          { user_id: "c", mode: null },
        ],
        purchases: [{ user_id: "a" }, { user_id: "a" }, { user_id: "old" }],
      }),
      NOW,
    );

    const lastWeek = funnel.weeks.find((week) => week.weekStart === "2026-11-30");
    const thisWeek = funnel.weeks.find((week) => week.weekStart === "2026-12-07");
    expect(lastWeek?.counts).toEqual({
      signups: 2,
      activated: 2,
      habit: 1,
      measured: 2,
      measuredStudy: 1,
      measuredExam: 2,
      converted: 1,
    });
    expect(thisWeek?.counts).toEqual({
      signups: 1,
      activated: 1,
      habit: 0,
      measured: 1,
      measuredStudy: 0,
      measuredExam: 0,
      converted: 0,
    });
    expect(funnel.total).toEqual({
      signups: 3,
      activated: 3,
      habit: 1,
      measured: 3,
      measuredStudy: 1,
      measuredExam: 2,
      converted: 1,
    });
  });

  it("returns all eight weeks with zeros when nobody signed up", () => {
    const funnel = buildGrowthFunnel(input({}), NOW);
    expect(funnel.weeks).toHaveLength(8);
    expect(funnel.weeks.every((week) => week.counts.signups === 0)).toBe(true);
    expect(funnel.total.signups).toBe(0);
  });

  it("counts answers given before sign-up from the day they were given", () => {
    const data = input({
      signups: [{ user_id: "guest", created_at: "2026-12-05T00:00:00Z" }],
      attempts: ["03", "04", "05"].map((day) => ({ user_id: "guest", answered_at: `2026-12-${day}T01:00:00Z`, question_id: "N2-VOC-0001" })),
    });
    expect(buildGrowthFunnel(data, NOW).total).toMatchObject({ signups: 1, activated: 1, habit: 1 });
    expect(buildSegmentFunnel(data, [], "level").map((row) => row.segment)).toEqual(["JLPT N2"]);
  });
});

describe("buildSegmentFunnel", () => {
  it("splits signups by first-touch channel and sorts by paying users", () => {
    const rows = buildSegmentFunnel(
      input({
        signups: [
          { user_id: "a", created_at: "2026-12-01T00:00:00Z" },
          { user_id: "b", created_at: "2026-12-01T00:00:00Z" },
          { user_id: "c", created_at: "2026-12-02T00:00:00Z" },
          { user_id: "d", created_at: "2026-12-03T00:00:00Z" },
        ],
        attempts: [{ user_id: "b", answered_at: "2026-12-01T01:00:00Z" }],
        purchases: [{ user_id: "c" }],
      }),
      [
        { user_id: "a", source: "x", medium: "social", country: "US" },
        { user_id: "b", source: "x", medium: "social", country: "VN" },
        { user_id: "c", source: "reddit.com", medium: "referral", country: "US" },
      ],
      "channel",
    );
    expect(rows.map((row) => [row.segment, row.counts.signups, row.counts.activated, row.counts.converted])).toEqual([
      ["reddit.com / referral", 1, 0, 1],
      ["x / social", 2, 1, 0],
      ["unknown", 1, 0, 0],
    ]);
  });

  it("splits signups by country", () => {
    const rows = buildSegmentFunnel(
      input({
        signups: [
          { user_id: "a", created_at: "2026-12-01T00:00:00Z" },
          { user_id: "b", created_at: "2026-12-01T00:00:00Z" },
          { user_id: "c", created_at: "2026-12-02T00:00:00Z" },
        ],
        purchases: [{ user_id: "b" }],
      }),
      [
        { user_id: "a", source: "direct", medium: null, country: "JP" },
        { user_id: "b", source: "direct", medium: null, country: "US" },
        { user_id: "c", source: "direct", medium: null, country: null },
      ],
      "country",
    );
    expect(rows.map((row) => [row.segment, row.counts.signups, row.counts.converted])).toEqual([
      ["US", 1, 1],
      ["JP", 1, 0],
      ["unknown", 1, 0],
    ]);
  });

  it("labels channels without a medium by source alone", () => {
    expect(channelLabel({ source: "direct", medium: null })).toBe("direct");
    expect(channelLabel(undefined)).toBe("unknown");
  });
});

describe("buildOmikujiMetrics", () => {
  it("returns zeroes when there are no attempts", () => {
    expect(buildOmikujiMetrics([])).toEqual({
      startedUserDays: 0,
      completedUserDays: 0,
      completionRatePercent: 0,
      sourceCounts: {
        practice: 0,
        omikuji: 0,
        mistakes: 0,
        mock: 0,
        trial: 0,
      },
    });
  });

  it("counts started vs completed user-days across JST dates and breaks down attempt sources", () => {
    const metrics = buildOmikujiMetrics([
      { user_id: "u1", answered_at: "2026-12-01T14:50:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T14:51:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T14:52:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T14:53:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T14:54:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T15:05:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-01T15:06:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:00:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:01:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:02:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:03:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:04:00Z", source: "omikuji" },
      { user_id: "u2", answered_at: "2026-12-02T01:05:00Z", source: "omikuji" },
      { user_id: "u3", answered_at: "2026-12-02T02:00:00Z", source: "practice" },
      { user_id: "u3", answered_at: "2026-12-02T02:01:00Z", source: null },
      { user_id: "u3", answered_at: "2026-12-02T02:02:00Z", source: "mistakes" },
      { user_id: "u3", answered_at: "2026-12-02T02:03:00Z", source: "mock" },
      { user_id: "u3", answered_at: "2026-12-02T02:04:00Z", source: "trial" },
    ]);

    expect(metrics).toEqual({
      startedUserDays: 3,
      completedUserDays: 2,
      completionRatePercent: 67,
      sourceCounts: {
        practice: 2,
        omikuji: 13,
        mistakes: 1,
        mock: 1,
        trial: 1,
      },
    });
  });

  it("handles partial omikuji sessions below the threshold", () => {
    const metrics = buildOmikujiMetrics([
      { user_id: "u1", answered_at: "2026-12-03T01:00:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-03T01:01:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-03T01:02:00Z", source: "omikuji" },
      { user_id: "u1", answered_at: "2026-12-03T01:03:00Z", source: "omikuji" },
    ]);

    expect(metrics.startedUserDays).toBe(1);
    expect(metrics.completedUserDays).toBe(0);
    expect(metrics.completionRatePercent).toBe(0);
    expect(metrics.sourceCounts.omikuji).toBe(4);
  });
});

describe("withLandingLocale", () => {
  it("keeps the recorded language and falls back to the first page", () => {
    const signup = (user_id: string, locale: string | null) => ({ user_id, created_at: "2026-12-01T00:00:00Z", locale });
    const attribution = (user_id: string, landing_path: string | null) => ({ user_id, source: "direct", medium: null, country: null, landing_path });
    const rows = withLandingLocale(
      [signup("a", "ja"), signup("b", null), signup("c", null), signup("d", null), signup("e", null)],
      [attribution("a", "/zh/jlpt"), attribution("b", "/vi/jlpt/n2"), attribution("c", "/jlpt/n2"), attribution("d", null)],
    );
    expect(rows.map((row) => row.locale)).toEqual(["ja", "vi", "en", null, null]);
  });
});

describe("mainLevel", () => {
  const answer = (question_id: string) => ({ user_id: "a", answered_at: "2026-12-01T00:00:00Z", question_id });

  it("picks the exam and level answered most", () => {
    expect(mainLevel([answer("N3-VOC-0001"), answer("N2-VOC-0001"), answer("N2-GRA-0001")])).toBe("JLPT N2");
    expect(mainLevel([answer("TOEIC-REA-0001")])).toBe("TOEIC");
  });

  it("is null without recognisable answers", () => {
    expect(mainLevel([])).toBeNull();
    expect(mainLevel([answer("broken")])).toBeNull();
  });
});

describe("language and level segments", () => {
  it("counts each user once per split", () => {
    const data = input({
      signups: [
        { user_id: "a", created_at: "2026-12-01T00:00:00Z", locale: "zh" },
        { user_id: "b", created_at: "2026-12-01T00:00:00Z", locale: null },
      ],
      attempts: [
        { user_id: "a", answered_at: "2026-12-01T01:00:00Z", question_id: "N2-VOC-0001" },
        { user_id: "a", answered_at: "2026-12-01T02:00:00Z", question_id: "N2-VOC-0002" },
        { user_id: "a", answered_at: "2026-12-01T03:00:00Z", question_id: "N3-VOC-0001" },
      ],
    });
    expect(buildSegmentFunnel(data, [], "locale").map((row) => [row.segment, row.counts.signups])).toEqual([["unknown", 1], ["zh", 1]]);
    expect(buildSegmentFunnel(data, [], "level").map((row) => [row.segment, row.counts.activated])).toEqual([["JLPT N2", 1], ["none", 0]]);
  });
});

describe("buildRetention", () => {
  const signup = (user_id: string, locale = "zh") => ({ user_id, created_at: "2026-11-01T00:00:00Z", locale });
  const answer = (user_id: string, answered_at: string, question_id = "N2-VOC-0001") => ({ user_id, answered_at, question_id });
  const cells = (data: Pick<GrowthInput, "signups" | "attempts">, group: string) =>
    buildRetention(data, NOW).find((row) => row.group === group)?.cells.map((cell) => [cell.day, cell.returned, cell.eligible]);

  it("counts returns on the exact Japan date after the first answer", () => {
    const data = {
      signups: [signup("a"), signup("b"), signup("silent")],
      attempts: [
        answer("a", "2026-11-01T14:59:00Z"),
        answer("a", "2026-11-01T15:01:00Z"),
        answer("a", "2026-11-08T03:00:00Z"),
        answer("b", "2026-11-01T03:00:00Z"),
        answer("b", "2026-11-03T03:00:00Z"),
      ],
    };
    expect(cells(data, "all")).toEqual([[1, 1, 2], [7, 1, 2], [30, 0, 2]]);
  });

  it("leaves out users whose observation day has not fully ended", () => {
    const data = {
      signups: [signup("yesterday"), signup("twoDaysAgo")],
      attempts: [
        answer("yesterday", "2026-12-06T03:00:00Z"),
        answer("yesterday", "2026-12-07T01:00:00Z"),
        answer("twoDaysAgo", "2026-12-05T03:00:00Z"),
      ],
    };
    expect(cells(data, "all")).toEqual([[1, 0, 1], [7, 0, 0], [30, 0, 0]]);
  });

  it("narrows to N2 and to Chinese or Vietnamese interfaces", () => {
    const data = {
      signups: [signup("zh"), signup("vi", "vi"), signup("ja", "ja"), signup("n3")],
      attempts: [
        answer("zh", "2026-12-01T03:00:00Z"),
        answer("vi", "2026-12-01T03:00:00Z"),
        answer("ja", "2026-12-01T03:00:00Z"),
        answer("n3", "2026-12-01T03:00:00Z", "N3-VOC-0001"),
      ],
    };
    expect([cells(data, "all"), cells(data, "n2"), cells(data, "n2ZhVi")].map((row) => row?.[0][2])).toEqual([4, 3, 2]);
  });
});
