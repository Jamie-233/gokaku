import { SECTIONS, type Level, type Section } from "@/domain/jlpt";
import type { ReviewItem } from "@/practice/progress";
import type { DiagnosticQuestion, DiagnosticResult } from "./diagnostic";

export type DailyTaskBucket = "weak" | "due" | "supplement";

export type DailyTaskQuestion = DiagnosticQuestion;

export type DailyTaskRecord = {
  exam: "jlpt";
  level: Level;
  dateIso: string;
  dailyMinutes: number;
  questionIds: string[];
  buckets: Record<string, DailyTaskBucket>;
  outcomes: Record<string, boolean>;
  currentIndex: number;
  elapsedSeconds: number;
  startedAt: number | null;
  completedAt: number | null;
};

export type DailyTaskSummary = {
  total: number;
  answered: number;
  correct: number;
  missed: number;
  accuracy: number;
  isCompleted: boolean;
  estimatedMinutes: number;
  bucketCounts: Record<DailyTaskBucket, number>;
};

export type BuildDailyTaskInput = {
  level: Level;
  dateIso: string;
  dailyMinutes: number;
  pool: readonly DailyTaskQuestion[];
  dueReviewIds: readonly string[];
  weakSections: readonly Section[];
  solvedIds?: Readonly<Record<string, true>>;
  masteredIds?: readonly string[];
  mockQuestionIds?: readonly string[];
};

export type MockReservableQuestion = {
  id: string;
  groupId?: string | null;
  audioId?: string | null;
};

export function expandMockReservedIds(
  pool: readonly MockReservableQuestion[],
  mockQuestionIds: readonly string[],
): string[] {
  const direct = new Set(mockQuestionIds);
  if (direct.size === 0) return [];
  const mockGroups = new Set<string>();
  const mockAudios = new Set<string>();
  for (const item of pool) {
    if (!direct.has(item.id)) continue;
    if (item.groupId) mockGroups.add(item.groupId);
    if (item.audioId) mockAudios.add(item.audioId);
  }
  const reserved = new Set<string>(direct);
  for (const item of pool) {
    if ((item.groupId && mockGroups.has(item.groupId)) || (item.audioId && mockAudios.has(item.audioId))) {
      reserved.add(item.id);
    }
  }
  return [...reserved];
}

export const SECTION_MINUTES: Readonly<Record<Section, number>> = {
  VOC: 0.6,
  GRA: 0.8,
  REA: 2.0,
  LIS: 1.2,
};

export const MIN_DAILY_QUESTIONS = 5;
export const MAX_DAILY_QUESTIONS = 35;

const DAILY_WEAK_RATIO = 0.5;
const DAILY_DUE_RATIO = 0.3;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function hashKey(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

export function inferWeakSections(
  diagnostic: DiagnosticResult | null,
  reviews: Readonly<Record<string, ReviewItem>>,
  level: Level,
): Section[] {
  if (diagnostic && diagnostic.weakestSections.length > 0) {
    return [...diagnostic.weakestSections];
  }

  const missesBySection = new Map<Section, number>();
  for (const item of Object.values(reviews)) {
    if (item.level !== level) continue;
    const section = item.section as Section;
    if (!(SECTIONS as readonly string[]).includes(section)) continue;
    missesBySection.set(section, (missesBySection.get(section) ?? 0) + Math.max(1, item.misses));
  }
  if (missesBySection.size > 0) {
    return [...missesBySection.entries()]
      .sort((a, b) => b[1] - a[1] || SECTIONS.indexOf(a[0]) - SECTIONS.indexOf(b[0]))
      .slice(0, 2)
      .map(([section]) => section);
  }

  return ["VOC", "GRA"];
}

export function estimateTaskMinutes(questions: readonly Pick<DailyTaskQuestion, "section">[]): number {
  if (questions.length === 0) return 0;
  const total = questions.reduce((sum, question) => sum + (SECTION_MINUTES[question.section] ?? 1), 0);
  return Math.max(1, Math.round(total));
}

function averageMinutes(questions: readonly Pick<DailyTaskQuestion, "section">[], fallback: number): number {
  if (questions.length === 0) return fallback;
  const sum = questions.reduce((acc, item) => acc + (SECTION_MINUTES[item.section] ?? fallback), 0);
  return sum / questions.length;
}

function candidatePriority(
  id: string,
  solvedIds: Readonly<Record<string, true>>,
  reserved: ReadonlySet<string>,
): number {
  const solved = Boolean(solvedIds[id]);
  if (!reserved.has(id)) return solved ? 1 : 0;
  return solved ? 2 : 3;
}

function sortCandidates(
  items: readonly DailyTaskQuestion[],
  seed: string,
  solvedIds: Readonly<Record<string, true>>,
  reserved: ReadonlySet<string>,
): DailyTaskQuestion[] {
  return [...items].sort((a, b) => {
    const priorityDiff = candidatePriority(a.id, solvedIds, reserved) - candidatePriority(b.id, solvedIds, reserved);
    if (priorityDiff !== 0) return priorityDiff;
    const hashDiff = hashKey(`${seed}:${a.id}`) - hashKey(`${seed}:${b.id}`);
    if (hashDiff !== 0) return hashDiff;
    return a.id.localeCompare(b.id);
  });
}

export function buildDailyTaskSet(input: BuildDailyTaskInput): {
  questionIds: string[];
  buckets: Record<string, DailyTaskBucket>;
  estimatedMinutes: number;
} {
  const mastered = new Set(input.masteredIds ?? []);
  const solvedIds = input.solvedIds ?? {};
  const reserved = new Set(input.mockQuestionIds ?? []);
  const available = input.pool.filter((question) => !mastered.has(question.id));
  if (available.length === 0) {
    return { questionIds: [], buckets: {}, estimatedMinutes: 0 };
  }

  const byId = new Map(available.map((question) => [question.id, question]));
  const weakSet = new Set<Section>(input.weakSections.length > 0 ? input.weakSections : ["VOC", "GRA"]);
  const seed = `${input.dateIso}:${input.level}`;
  const isUnseenMock = (question: DailyTaskQuestion) => reserved.has(question.id) && !solvedIds[question.id];

  const duePool: DailyTaskQuestion[] = [];
  const dueIds = new Set<string>();
  for (const id of input.dueReviewIds) {
    if (dueIds.has(id)) continue;
    const match = byId.get(id);
    if (!match) continue;
    dueIds.add(id);
    duePool.push(match);
  }

  const weakAll = sortCandidates(
    available.filter((question) => weakSet.has(question.section)),
    `${seed}:weak`,
    solvedIds,
    reserved,
  );
  const supplementAll = sortCandidates(
    available.filter((question) => !weakSet.has(question.section)),
    `${seed}:supp`,
    solvedIds,
    reserved,
  );
  const weakSafe = weakAll.filter((question) => !isUnseenMock(question));
  const weakReserved = weakAll.filter(isUnseenMock);
  const supplementSafe = supplementAll.filter((question) => !isUnseenMock(question));
  const supplementReserved = supplementAll.filter(isUnseenMock);

  const weakAvg = averageMinutes(weakSafe.length > 0 ? weakSafe : weakAll, 0.9);
  const dueAvg = averageMinutes(duePool, weakAvg);
  const suppAvg = averageMinutes(supplementSafe.length > 0 ? supplementSafe : supplementAll, weakAvg);
  const weightedAvg = Math.max(0.5, weakAvg * DAILY_WEAK_RATIO + dueAvg * DAILY_DUE_RATIO + suppAvg * 0.2);

  const safeMinutes = Math.max(5, Math.min(120, Math.round(input.dailyMinutes)));
  const rawTarget = Math.round(safeMinutes / weightedAvg);
  const minCount = Math.min(MIN_DAILY_QUESTIONS, available.length);
  const maxCount = Math.min(MAX_DAILY_QUESTIONS, available.length);
  const targetCount = Math.max(minCount, Math.min(maxCount, rawTarget));

  const weakQuota = Math.round(targetCount * DAILY_WEAK_RATIO);
  const dueQuota = Math.round(targetCount * DAILY_DUE_RATIO);
  const supplementQuota = Math.max(0, targetCount - weakQuota - dueQuota);

  const picked: DailyTaskQuestion[] = [];
  const buckets: Record<string, DailyTaskBucket> = {};
  const pickedIds = new Set<string>();

  const take = (source: readonly DailyTaskQuestion[], limit: number, bucket: DailyTaskBucket) => {
    let added = 0;
    for (const item of source) {
      if (added >= limit || picked.length >= targetCount) break;
      if (pickedIds.has(item.id)) continue;
      pickedIds.add(item.id);
      picked.push(item);
      buckets[item.id] = bucket;
      added += 1;
    }
  };

  take(duePool, dueQuota, "due");
  take(weakSafe, weakQuota, "weak");
  take(supplementSafe, supplementQuota, "supplement");

  if (picked.length < targetCount) {
    take(weakSafe, targetCount - picked.length, "weak");
  }
  if (picked.length < targetCount) {
    take(duePool, targetCount - picked.length, "due");
  }
  if (picked.length < targetCount) {
    take(supplementSafe, targetCount - picked.length, "supplement");
  }
  if (picked.length < targetCount) {
    take(weakReserved, weakQuota, "weak");
  }
  if (picked.length < targetCount) {
    take(supplementReserved, targetCount - picked.length, "supplement");
  }
  if (picked.length < targetCount) {
    take(weakReserved, targetCount - picked.length, "weak");
  }
  if (picked.length < targetCount) {
    const rest = sortCandidates(available, `${seed}:rest`, solvedIds, reserved);
    for (const item of rest) {
      if (picked.length >= targetCount) break;
      if (pickedIds.has(item.id)) continue;
      pickedIds.add(item.id);
      picked.push(item);
      buckets[item.id] = dueIds.has(item.id) ? "due" : weakSet.has(item.section) ? "weak" : "supplement";
    }
  }

  return {
    questionIds: picked.map((question) => question.id),
    buckets,
    estimatedMinutes: estimateTaskMinutes(picked),
  };
}

export function createDailyTaskRecord(input: BuildDailyTaskInput): DailyTaskRecord | null {
  const built = buildDailyTaskSet(input);
  if (built.questionIds.length === 0) return null;
  return {
    exam: "jlpt",
    level: input.level,
    dateIso: input.dateIso,
    dailyMinutes: Math.max(5, Math.min(120, Math.round(input.dailyMinutes))),
    questionIds: built.questionIds,
    buckets: built.buckets,
    outcomes: {},
    currentIndex: 0,
    elapsedSeconds: 0,
    startedAt: null,
    completedAt: null,
  };
}

export function summarizeDailyTask(
  record: DailyTaskRecord,
  byId: ReadonlyMap<string, Pick<DailyTaskQuestion, "section">>,
): DailyTaskSummary {
  const total = record.questionIds.length;
  let answered = 0;
  let correct = 0;
  const bucketCounts: Record<DailyTaskBucket, number> = { weak: 0, due: 0, supplement: 0 };
  const resolved: Pick<DailyTaskQuestion, "section">[] = [];

  for (const id of record.questionIds) {
    const bucket = record.buckets[id] ?? "supplement";
    bucketCounts[bucket] += 1;
    const outcome = record.outcomes[id];
    if (typeof outcome === "boolean") {
      answered += 1;
      if (outcome) correct += 1;
    }
    const item = byId.get(id);
    if (item) resolved.push(item);
  }

  const missed = answered - correct;
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
  const isCompleted = record.completedAt !== null || (total > 0 && answered >= total);

  return {
    total,
    answered,
    correct,
    missed,
    accuracy,
    isCompleted,
    estimatedMinutes: estimateTaskMinutes(resolved),
    bucketCounts,
  };
}

function sameQuestionIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function isBucket(value: unknown): value is DailyTaskBucket {
  return value === "weak" || value === "due" || value === "supplement";
}

export function sanitizeDailyTaskRecord(
  raw: unknown,
  expectedLevel?: Level,
  expectedDateIso?: string,
): DailyTaskRecord | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Partial<DailyTaskRecord>;
  if (candidate.exam !== "jlpt") return null;
  if (typeof candidate.level !== "string") return null;
  if (expectedLevel && candidate.level !== expectedLevel) return null;
  if (typeof candidate.dateIso !== "string" || !ISO_DATE_PATTERN.test(candidate.dateIso)) return null;
  if (expectedDateIso && candidate.dateIso !== expectedDateIso) return null;
  if (!Array.isArray(candidate.questionIds)) return null;
  const questionIds = [
    ...new Set(candidate.questionIds.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length < 40)),
  ].slice(0, 50);
  if (questionIds.length === 0) return null;

  const dailyMinutes =
    typeof candidate.dailyMinutes === "number" && Number.isFinite(candidate.dailyMinutes)
      ? Math.max(5, Math.min(120, Math.round(candidate.dailyMinutes)))
      : 20;

  const buckets: Record<string, DailyTaskBucket> = {};
  if (typeof candidate.buckets === "object" && candidate.buckets !== null) {
    for (const id of questionIds) {
      const value = (candidate.buckets as Record<string, unknown>)[id];
      buckets[id] = isBucket(value) ? value : "supplement";
    }
  } else {
    for (const id of questionIds) buckets[id] = "supplement";
  }

  const outcomes: Record<string, boolean> = {};
  if (typeof candidate.outcomes === "object" && candidate.outcomes !== null) {
    for (const id of questionIds) {
      const value = (candidate.outcomes as Record<string, unknown>)[id];
      if (typeof value === "boolean") outcomes[id] = value;
    }
  }

  const rawIndex = typeof candidate.currentIndex === "number" && Number.isFinite(candidate.currentIndex) ? Math.floor(candidate.currentIndex) : 0;
  const currentIndex = Math.max(0, Math.min(rawIndex, questionIds.length - 1));
  const elapsedSeconds =
    typeof candidate.elapsedSeconds === "number" && Number.isFinite(candidate.elapsedSeconds) && candidate.elapsedSeconds >= 0
      ? Math.round(candidate.elapsedSeconds)
      : 0;
  const startedAt =
    typeof candidate.startedAt === "number" && Number.isFinite(candidate.startedAt) ? candidate.startedAt : null;
  const completedAt =
    typeof candidate.completedAt === "number" && Number.isFinite(candidate.completedAt) ? candidate.completedAt : null;

  return {
    exam: "jlpt",
    level: candidate.level as Level,
    dateIso: candidate.dateIso,
    dailyMinutes,
    questionIds,
    buckets,
    outcomes,
    currentIndex,
    elapsedSeconds,
    startedAt,
    completedAt,
  };
}

export function dailyTaskToRow(task: DailyTaskRecord, userId: string) {
  return {
    user_id: userId,
    exam: task.exam,
    level: task.level,
    task_date: task.dateIso,
    daily_minutes: task.dailyMinutes,
    question_ids: task.questionIds,
    buckets: task.buckets,
    outcomes: task.outcomes,
    current_index: task.currentIndex,
    elapsed_seconds: task.elapsedSeconds,
    started_at: task.startedAt !== null ? new Date(task.startedAt).toISOString() : null,
    completed_at: task.completedAt !== null ? new Date(task.completedAt).toISOString() : null,
  };
}

function earliest(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return a ?? b;
  return Math.min(a, b);
}

export function mergeDailyTaskRecord(
  local: DailyTaskRecord | null,
  cloud: DailyTaskRecord | null,
): DailyTaskRecord | null {
  if (!local) return cloud;
  if (!cloud) return local;

  const sameQuestions = sameQuestionIds(local.questionIds, cloud.questionIds);
  if (!sameQuestions && Object.keys(cloud.outcomes).length === 0 && cloud.completedAt === null) return local;

  const outcomes: Record<string, boolean> = {};
  for (const id of cloud.questionIds) {
    const outcome = cloud.outcomes[id] ?? local.outcomes[id];
    if (outcome !== undefined) outcomes[id] = outcome;
  }
  const merged = { ...cloud, outcomes, startedAt: earliest(local.startedAt, cloud.startedAt) };
  if (!sameQuestions) return merged;
  return {
    ...merged,
    currentIndex: Math.max(local.currentIndex, cloud.currentIndex),
    elapsedSeconds: Math.max(local.elapsedSeconds, cloud.elapsedSeconds),
    completedAt: earliest(local.completedAt, cloud.completedAt),
  };
}

export function completeDailyTask(
  record: DailyTaskRecord,
  nowMs: number,
  isOffered: (id: string) => boolean = () => true,
): DailyTaskRecord {
  if (record.completedAt !== null || Object.keys(record.outcomes).length === 0) return record;
  const finished = record.questionIds.every((id) => record.outcomes[id] !== undefined || !isOffered(id));
  return finished ? { ...record, completedAt: nowMs } : record;
}
