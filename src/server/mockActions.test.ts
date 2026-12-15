import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMS } from "@/domain/exams";
import { startMockSession } from "./mockActions";
import { gradeAndSaveMockExam, loadMockExam } from "./mockContent";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null };
type Write = { kind: "insert"; rows: Row[]; ignoreDuplicates: boolean } | { kind: "update"; patch: Row };

const PRIMARY_KEYS: Record<string, string[]> = { free_exam_runs: ["user_id", "exam", "level"] };
const DEFAULTS: Record<string, () => Row> = {
  mock_sessions: () => ({ id: randomUUID(), started_at: new Date().toISOString(), status: "in_progress" }),
  free_exam_runs: () => ({ started_at: new Date().toISOString() }),
};

class FakeQuery implements PromiseLike<Result> {
  private readonly filters: ((row: Row) => boolean)[] = [];
  private write: Write | null = null;
  private shape: "many" | "single" | "maybeSingle" = "many";

  constructor(
    private readonly rows: Row[],
    private readonly table: string,
    private readonly failing: boolean,
  ) {}

  select() {
    return this;
  }
  order() {
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }
  in(column: string, values: readonly unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }
  insert(rows: Row | Row[]) {
    this.write = { kind: "insert", rows: [rows].flat(), ignoreDuplicates: false };
    return this;
  }
  upsert(rows: Row | Row[], options: { ignoreDuplicates?: boolean }) {
    this.write = { kind: "insert", rows: [rows].flat(), ignoreDuplicates: options.ignoreDuplicates === true };
    return this;
  }
  update(patch: Row) {
    this.write = { kind: "update", patch };
    return this;
  }
  single() {
    this.shape = "single";
    return this;
  }
  maybeSingle() {
    this.shape = "maybeSingle";
    return this;
  }

  then<A = Result, B = never>(onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null, onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.run()).then(onFulfilled, onRejected);
  }

  private run(): Result {
    if (this.failing) return { data: null, error: { message: "unavailable" } };
    const matching = () => this.rows.filter((row) => this.filters.every((filter) => filter(row)));
    let affected: Row[];
    if (this.write?.kind === "update") {
      affected = matching();
      for (const row of affected) Object.assign(row, this.write.patch);
    } else if (this.write?.kind === "insert") {
      affected = [];
      const key = PRIMARY_KEYS[this.table];
      for (const input of this.write.rows) {
        const row = { ...DEFAULTS[this.table]?.(), ...input };
        if (key && this.rows.some((existing) => key.every((column) => existing[column] === row[column]))) {
          if (this.write.ignoreDuplicates) continue;
          return { data: null, error: { message: "duplicate key value" } };
        }
        this.rows.push(row);
        affected.push(row);
      }
    } else {
      affected = matching();
    }
    if (this.shape === "many") return { data: affected, error: null };
    if (this.shape === "single" && affected.length !== 1) return { data: null, error: { message: "not one row" } };
    return { data: affected[0] ?? null, error: null };
  }
}

function fakeService(tables: Record<string, Row[]>, failing: readonly string[] = []) {
  return {
    from: (table: string) => new FakeQuery((tables[table] ??= []), table, failing.includes(table)),
  };
}

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string | null } | null,
  service: null as unknown,
}));

vi.mock("./admin", () => ({ createServiceClient: () => state.service }));
vi.mock("./access", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./access")>()),
  getSignedInUser: async () => state.user,
}));

const freeUser = { id: "00000000-0000-4000-8000-00000000000a", email: null };

function question(id: string, section: string, questionType: string): Row {
  return { id, section, question_type: questionType, group_id: null, stem: "もんだい", choices: ["あ", "い", "う", "え"], answer: 2, audio_id: null, is_active: true };
}

let tables: Record<string, Row[]>;

function seed(entitlements: string[] = []) {
  tables = {
    mocks: [
      { id: "n5-01", level: "n5", is_active: true },
      { id: "n5-02", level: "n5", is_active: true },
    ],
    mock_questions: [
      { mock_id: "n5-01", position: 1, question_id: "N5-VOC-0001" },
      { mock_id: "n5-01", position: 2, question_id: "N5-GRA-0001" },
      { mock_id: "n5-02", position: 1, question_id: "N5-VOC-0002" },
      { mock_id: "n5-02", position: 2, question_id: "N5-GRA-0002" },
    ],
    questions: [
      question("N5-VOC-0001", "VOC", "kanji_reading"),
      question("N5-GRA-0001", "GRA", "grammar_form"),
      question("N5-VOC-0002", "VOC", "kanji_reading"),
      question("N5-GRA-0002", "GRA", "grammar_form"),
    ],
    entitlements: entitlements.map((scope) => ({
      user_id: freeUser.id,
      scope,
      expires_at: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
    })),
  };
  state.service = fakeService(tables);
}

function examSessions() {
  return (tables.mock_sessions ?? []).filter((row) => row.mode === "exam");
}

beforeEach(() => {
  state.user = freeUser;
  seed();
});

describe("startMockSession", () => {
  it("denies a free user every mode on set 02", async () => {
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
    expect(await startMockSession("n5-02", "exam")).toEqual({ kind: "denied" });
    expect(tables.mock_sessions ?? []).toEqual([]);
  });

  it("gives a signed-in free user one exam run on set 01 and keeps study mode open", async () => {
    const first = await startMockSession("n5-01", "exam");
    expect(first.kind).toBe("started");
    expect(first.kind === "started" && first.clock.sessionId).toBeTruthy();
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "study")).kind).toBe("started");
    expect(examSessions()).toHaveLength(1);
  });

  it("starts exactly one exam session from five parallel starts", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => startMockSession("n5-01", "exam")));
    expect(results.filter((result) => result.kind === "started")).toHaveLength(1);
    expect(results.filter((result) => result.kind === "denied")).toHaveLength(4);
    expect(examSessions()).toHaveLength(1);
  });

  it("does not spend the free run on a paid set the user bought", async () => {
    seed(["mock:n5-02"]);
    expect((await startMockSession("n5-02", "exam")).kind).toBe("started");
    expect((await startMockSession("n5-02", "exam")).kind).toBe("started");
    expect((await startMockSession("n5-01", "exam")).kind).toBe("started");
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
  });

  it("gives an all-access pass holder unlimited exam runs", async () => {
    seed(["all"]);
    for (const mockId of ["n5-01", "n5-01", "n5-02"]) {
      expect((await startMockSession(mockId, "exam")).kind).toBe("started");
    }
    expect(tables.free_exam_runs ?? []).toEqual([]);
  });

  it("denies the free exam run when the run table errors", async () => {
    state.service = fakeService(tables, ["free_exam_runs"]);
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "study")).kind).toBe("started");
    expect(examSessions()).toEqual([]);
  });

  it("denies the free exam run without a service client", async () => {
    state.service = null;
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "study")).kind).toBe("started");
  });

  it("asks an anonymous user to sign in for exam mode and lets them study set 01", async () => {
    state.user = null;
    const loaded = await loadMockExam("n5-01");
    expect(loaded.kind === "ready" && loaded.access.exam).toEqual({ kind: "signIn", total: 1 });
    expect(await startMockSession("n5-01", "exam")).toEqual({ kind: "denied" });
    const study = await startMockSession("n5-01", "study");
    expect(study.kind === "started" && study.clock.sessionId).toBeNull();
    expect(tables.free_exam_runs ?? []).toEqual([]);
    expect((await loadMockExam("n5-02")).kind).toBe("locked");
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
  });
});

describe("startMockSession for TOEIC", () => {
  const initialToeicPricing = EXAMS.toeic.pricing;

  function addToeicMock() {
    tables.mocks.push({ id: "toeic-01", exam: "toeic", level: "all", is_active: true });
    tables.mock_questions.push({ mock_id: "toeic-01", position: 1, question_id: "TOEIC-REA-0001" });
    tables.questions.push(question("TOEIC-REA-0001", "REA", "toeic_incomplete_sentences"));
  }

  beforeEach(addToeicMock);
  afterEach(() => {
    EXAMS.toeic.pricing = initialToeicPricing;
  });

  it("shows guests the signed-in TOEIC allowance without granting anonymous timed access", async () => {
    state.user = null;
    for (const pricing of ["free", "paid"] as const) {
      EXAMS.toeic.pricing = pricing;
      const loaded = await loadMockExam("toeic-01");
      expect(loaded.kind === "ready" && loaded.access.exam).toEqual({
        kind: "signIn",
        total: pricing === "free" ? null : 1,
      });
      expect(await startMockSession("toeic-01", "exam")).toEqual({ kind: "denied" });
    }
  });

  it("gives signed-in users unlimited TOEIC exam runs while TOEIC is free", async () => {
    EXAMS.toeic.pricing = "free";
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(tables.free_exam_runs ?? []).toEqual([]);
  });

  it("gives a free user one TOEIC exam run that does not use up the JLPT one when TOEIC is paid", async () => {
    EXAMS.toeic.pricing = "paid";
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(await startMockSession("toeic-01", "exam")).toEqual({ kind: "denied" });
    expect((await startMockSession("n5-01", "exam")).kind).toBe("started");
    expect(tables.free_exam_runs.map(({ exam, level }) => ({ exam, level }))).toEqual([
      { exam: "toeic", level: "all" },
      { exam: "jlpt", level: "n5" },
    ]);
  });

  it("gives an exam:toeic pass holder unlimited TOEIC exam runs but not JLPT ones", async () => {
    EXAMS.toeic.pricing = "paid";
    seed(["exam:toeic"]);
    addToeicMock();
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect((await startMockSession("toeic-01", "exam")).kind).toBe("started");
    expect(await startMockSession("n5-02", "study")).toEqual({ kind: "denied" });
  });
});

describe("gradeAndSaveMockExam", () => {
  const grade = (mockId: string) =>
    gradeAndSaveMockExam({
      mockId,
      answers: { [`N5-VOC-000${mockId.slice(-1)}`]: 2, [`N5-GRA-000${mockId.slice(-1)}`]: 1 },
      mode: "study",
      locale: "en",
      sessionId: null,
    });

  it("gives a signed-in free user the breakdown teaser", async () => {
    const graded = await grade("n5-01");
    expect(graded?.grade.breakdown).toEqual({ kind: "teaser", typeCount: 2 });
    expect(graded?.review.map((item) => item.correct)).toEqual([true, false]);
  });

  it("gives a pass holder the breakdown by question type", async () => {
    seed(["level:n5"]);
    const graded = await grade("n5-02");
    expect(graded?.grade.breakdown).toEqual({
      kind: "full",
      rows: [
        { type: "grammar_form", name: "文法形式の判断", section: "GRA", correct: 0, total: 1 },
        { type: "kanji_reading", name: "漢字読み", section: "VOC", correct: 1, total: 1 },
      ],
    });
  });

  it("refuses to grade set 02 for a free user", async () => {
    expect(await grade("n5-02")).toBeNull();
  });
});
