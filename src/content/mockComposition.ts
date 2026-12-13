import type { ExamLevel } from "../domain/exams.ts";
import { EXAM_BLUEPRINT, blueprintKey, type BlueprintItem, type BlueprintKey } from "./examBlueprint.ts";
import type { Content, ContentError, Question } from "./model.ts";
import type { QuestionType } from "./questionTypes.ts";

export type Blueprint = Record<BlueprintKey, readonly BlueprintItem[]>;

export type MockUnit = { type: QuestionType; questionIds: string[] };

function byId(a: { id: string }, b: { id: string }): number {
  return a.id.localeCompare(b.id);
}

export function mockUnits(content: Content, { exam, level }: ExamLevel): Map<QuestionType, MockUnit[]> {
  const groups = new Map<string, Question[]>();
  const units: { key: string; type: QuestionType; questions: Question[] }[] = [];
  for (const question of [...content.questions].sort(byId)) {
    if (question.exam !== exam || question.level !== level || !question.isActive) continue;
    if (question.group === null) {
      units.push({ key: question.id, type: question.questionType, questions: [question] });
      continue;
    }
    const members = groups.get(question.group.id);
    if (members) {
      members.push(question);
    } else {
      const created = [question];
      groups.set(question.group.id, created);
      units.push({ key: question.group.id, type: question.questionType, questions: created });
    }
  }
  const byType = new Map<QuestionType, MockUnit[]>();
  for (const unit of units.sort((a, b) => a.key.localeCompare(b.key))) {
    const questionIds = [...unit.questions].sort((a, b) => (a.group?.order ?? 0) - (b.group?.order ?? 0)).map((question) => question.id);
    byType.set(unit.type, [...(byType.get(unit.type) ?? []), { type: unit.type, questionIds }]);
  }
  return byType;
}

function pickExactly(units: readonly MockUnit[], target: number): MockUnit[] | null {
  const reachable: Set<number>[] = Array.from({ length: units.length + 1 }, () => new Set<number>());
  reachable[units.length].add(0);
  for (let index = units.length - 1; index >= 0; index -= 1) {
    const size = units[index].questionIds.length;
    for (const sum of reachable[index + 1]) {
      reachable[index].add(sum);
      if (sum + size <= target) reachable[index].add(sum + size);
    }
  }
  if (!reachable[0].has(target)) return null;
  const picked: MockUnit[] = [];
  let remaining = target;
  for (let index = 0; index < units.length && remaining > 0; index += 1) {
    const size = units[index].questionIds.length;
    if (size <= remaining && reachable[index + 1].has(remaining - size)) {
      picked.push(units[index]);
      remaining -= size;
    }
  }
  return picked;
}

export type MockAssembly = {
  mocks: string[][];
  shortfall: Partial<Record<QuestionType, number>>;
  unfit: QuestionType[];
};

export function assembleMocks(content: Content, target: ExamLevel, sets: number, blueprint: Blueprint = EXAM_BLUEPRINT): MockAssembly {
  const key = blueprintKey(target);
  const items = key === null ? [] : blueprint[key];
  const available = mockUnits(content, target);
  const shortfall: Partial<Record<QuestionType, number>> = {};
  for (const { type, count } of items) {
    const total = (available.get(type) ?? []).reduce((sum, unit) => sum + unit.questionIds.length, 0);
    if (total < sets * count) shortfall[type] = sets * count - total;
  }
  const mocks: string[][] = [];
  const unfit = new Set<QuestionType>();
  for (let set = 0; set < sets && items.length > 0; set += 1) {
    const mock: string[] = [];
    for (const { type, count } of items) {
      const units = available.get(type) ?? [];
      const picked = pickExactly(units, count);
      if (picked === null) {
        if (shortfall[type] === undefined) unfit.add(type);
        continue;
      }
      available.set(
        type,
        units.filter((unit) => !picked.includes(unit)),
      );
      mock.push(...picked.flatMap((unit) => unit.questionIds));
    }
    if (mock.length !== items.reduce((sum, item) => sum + item.count, 0)) break;
    mocks.push(mock);
  }
  return { mocks, shortfall, unfit: [...unfit] };
}

export function checkMockComposition(content: Content, blueprint: Blueprint = EXAM_BLUEPRINT): ContentError[] {
  const errors: ContentError[] = [];
  const questions = new Map(content.questions.map((question) => [question.id, question]));
  const groupMembers = new Map<string, string[]>();
  for (const question of [...content.questions].sort((a, b) => (a.group?.order ?? 0) - (b.group?.order ?? 0))) {
    if (question.group && question.isActive) groupMembers.set(question.group.id, [...(groupMembers.get(question.group.id) ?? []), question.id]);
  }
  const mocks = new Map<string, typeof content.mockEntries>();
  for (const entry of content.mockEntries) mocks.set(entry.mockId, [...(mocks.get(entry.mockId) ?? []), entry]);

  const usedBy = new Map<string, string>();
  for (const [mockId, entries] of [...mocks].sort(([a], [b]) => a.localeCompare(b))) {
    const key = blueprintKey(entries[0]);
    const file = entries[0].source.file;
    const fail = (message: string, row: number | null = null) =>
      errors.push({ file, row, column: row === null ? null : "question_id", code: "mock_composition", message: `${mockId}: ${message}` });
    if (key === null) {
      fail(`${entries[0].exam} has no official mock composition yet`);
      continue;
    }
    const examName = key.toUpperCase();
    const ordered = [...entries].sort((a, b) => a.position - b.position);
    const order = blueprint[key].map((item) => item.type);
    const counts = new Map<QuestionType, number>();
    let lastRank = -1;
    for (const entry of ordered) {
      const question = questions.get(entry.questionId);
      if (!question) continue;
      if (!question.isActive) fail(`${question.id} is inactive`, entry.source.row);
      const rank = order.indexOf(question.questionType);
      if (rank < 0) fail(`${question.id} is ${question.questionType}, which ${examName} does not test`, entry.source.row);
      else if (rank < lastRank) fail(`${question.id} (${question.questionType}) is out of the official order`, entry.source.row);
      lastRank = Math.max(lastRank, rank);
      counts.set(question.questionType, (counts.get(question.questionType) ?? 0) + 1);
      const owner = usedBy.get(question.id);
      if (owner && owner !== mockId) fail(`${question.id} is already in ${owner}`, entry.source.row);
      usedBy.set(question.id, mockId);
    }
    for (const { type, count } of blueprint[key]) {
      const actual = counts.get(type) ?? 0;
      if (actual !== count) fail(`${type} has ${actual} questions; the official composition has ${count}`);
    }
    const sequence = ordered.map((entry) => entry.questionId);
    const checkedGroups = new Set<string>();
    for (const questionId of sequence) {
      const group = questions.get(questionId)?.group;
      if (!group || checkedGroups.has(group.id)) continue;
      checkedGroups.add(group.id);
      const members = groupMembers.get(group.id) ?? [];
      const start = sequence.indexOf(members[0]);
      const together = start >= 0 && members.every((member, index) => sequence[start + index] === member);
      if (!together) fail(`${group.id} must appear whole, contiguous and in group_order (${members.join(", ")})`);
    }
  }
  return errors;
}
