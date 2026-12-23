import type { Content, ContentError, ContentSnapshot } from "./model.ts";
import { loadContent } from "./model.ts";
import { audioObjectKey, parseAudioId } from "../audio/keys.ts";
import { listeningSegments, listeningStyle, readingSegments } from "../audio/script.ts";
import { EXAM_BLUEPRINT } from "./examBlueprint.ts";
import { checkMockComposition, type Blueprint } from "./mockComposition.ts";
import { isLocalImageId, localImagePublicPath } from "./localImages.ts";

export type AssetKey = { key: string; file: string; row: number; column: "audio_id" | "image_id" };

export interface AssetStore {
  exists(key: string): Promise<boolean>;
}

function crossCheck(content: Content): ContentError[] {
  const errors: ContentError[] = [];
  const passages = new Map(content.passages.map((passage) => [passage.id, passage]));
  const questions = new Map(content.questions.map((question) => [question.id, question]));

  const seen = new Map<string, string>();
  for (const record of [...content.passages, ...content.questions]) {
    const first = seen.get(record.id);
    if (first !== undefined) {
      errors.push({
        ...record.source,
        column: "id",
        code: "duplicate_id",
        message: `${record.id} is already defined in ${first}`,
      });
    } else {
      seen.set(record.id, `${record.source.file}:${record.source.row}`);
    }
    if (isLocalImageId(record.imageId)) {
      const ownQuestion = questions.get(record.id);
      if (ownQuestion !== record || record.imageId !== record.id || !ownQuestion.isFree) {
        errors.push({
          ...record.source,
          column: "image_id",
          code: "local_image_scope",
          message: `${record.imageId} is bundled for the free question of the same id only`,
        });
      }
    }
    if (record.audioId !== null && parseAudioId(record.audioId) === null) {
      errors.push({
        ...record.source,
        column: "audio_id",
        code: "invalid_value",
        message: `audio_id ${record.audioId} must look like N3-LIS-0001 or N3-LIS-G001`,
      });
    }
  }

  for (const passage of content.passages) {
    if (!passage.isActive) continue;
    const script = passage.transcript !== null ? listeningSegments(passage.transcript, listeningStyle(passage.exam, passage.level)) : passage.body !== null ? readingSegments(passage.body) : null;
    if (script !== null && !script.ok) {
      errors.push({
        ...passage.source,
        column: passage.transcript !== null ? "transcript" : "body",
        code: "audio_script",
        message: `${passage.id} cannot be turned into audio: ${script.message}`,
      });
    }
  }

  const groupOrders = new Set<string>();
  for (const question of content.questions) {
    if (question.group) {
      const passage = passages.get(question.group.id);
      if (!passage) {
        errors.push({ ...question.source, column: "group_id", code: "missing_group", message: `${question.group.id} is not in passages.csv` });
      } else if (question.evidence.some((quote) => !passage.body?.includes(quote))) {
        errors.push({
          ...question.source,
          column: "evidence",
          code: "evidence",
          message: `every evidence line must be copied exactly from the body of ${question.group.id}`,
        });
      } else if (passage.level !== question.level || passage.section !== question.section) {
        errors.push({
          ...question.source,
          column: "group_id",
          code: "group_mismatch",
          message: `${question.group.id} belongs to ${passage.level.toUpperCase()} ${passage.section}`,
        });
      }
      const orderKey = `${question.group.id}#${question.group.order}`;
      if (groupOrders.has(orderKey)) {
        errors.push({
          ...question.source,
          column: "group_order",
          code: "duplicate_group_order",
          message: `group_order ${question.group.order} is used twice in ${question.group.id}`,
        });
      }
      groupOrders.add(orderKey);
    }
    if (question.section === "LIS" && question.audioId === null) {
      const groupAudio = question.group ? passages.get(question.group.id)?.audioId : null;
      if (!groupAudio) {
        errors.push({ ...question.source, column: "audio_id", code: "missing_audio", message: "listening question needs audio_id or an audio group" });
      }
    }
  }

  const mockPositions = new Map<string, number[]>();
  const mockQuestions = new Set<string>();
  for (const entry of content.mockEntries) {
    const question = questions.get(entry.questionId);
    if (!question) {
      errors.push({ ...entry.source, column: "question_id", code: "missing_question", message: `${entry.questionId} does not exist` });
    } else if (question.level !== entry.level) {
      errors.push({ ...entry.source, column: "question_id", code: "mock_level_mismatch", message: `${entry.questionId} is not a ${entry.level.toUpperCase()} question` });
    }
    const questionKey = `${entry.mockId}#${entry.questionId}`;
    if (mockQuestions.has(questionKey)) {
      errors.push({ ...entry.source, column: "question_id", code: "mock_duplicate_question", message: `${entry.questionId} appears twice in ${entry.mockId}` });
    }
    mockQuestions.add(questionKey);
    mockPositions.set(entry.mockId, [...(mockPositions.get(entry.mockId) ?? []), entry.position]);
  }
  for (const [mockId, positions] of mockPositions) {
    const sorted = [...positions].sort((a, b) => a - b);
    if (sorted.some((position, index) => position !== index + 1)) {
      const entry = content.mockEntries.find((candidate) => candidate.mockId === mockId)!;
      errors.push({
        file: entry.source.file,
        row: null,
        column: "position",
        code: "mock_position",
        message: `${mockId} positions must be 1..${sorted.length} with no gaps or repeats`,
      });
    }
  }

  return errors;
}

function baseCheck(content: Content, base: Content): ContentError[] {
  const errors: ContentError[] = [];
  const currentIds = new Set([...content.questions, ...content.passages].map((record) => record.id));
  for (const record of [...base.questions, ...base.passages]) {
    if (!currentIds.has(record.id)) {
      errors.push({
        file: record.source.file,
        row: null,
        column: "id",
        code: "removed_id",
        message: `${record.id} was removed; set is_active to false instead of deleting the row`,
      });
    }
  }
  return errors;
}

export function collectAssetKeys(content: Content): AssetKey[] {
  const keys: AssetKey[] = [];
  for (const record of [...content.passages, ...content.questions]) {
    const generated = "transcript" in record && record.transcript !== null;
    const audioRef = record.audioId !== null && !generated ? parseAudioId(record.audioId) : null;
    if (audioRef) keys.push({ key: audioObjectKey(audioRef), ...record.source, column: "audio_id" });
    if (record.imageId && !isLocalImageId(record.imageId)) keys.push({ key: `${record.imageId}.png`, ...record.source, column: "image_id" });
  }
  return keys;
}

export function missingLocalImages(content: Content, fileExists: (repoPath: string) => boolean): ContentError[] {
  return [...content.passages, ...content.questions].flatMap((record) => {
    if (!isLocalImageId(record.imageId)) return [];
    const repoPath = `public/${localImagePublicPath(record.imageId)}`;
    if (fileExists(repoPath)) return [];
    return [{ ...record.source, column: "image_id", code: "missing_asset" as const, message: `${repoPath} is not in the repository` }];
  });
}

export async function checkAssets(content: Content, store: AssetStore): Promise<ContentError[]> {
  const keys = collectAssetKeys(content);
  const unique = [...new Set(keys.map((asset) => asset.key))];
  const present = new Map<string, boolean>();
  for (let start = 0; start < unique.length; start += 16) {
    const batch = unique.slice(start, start + 16);
    const results = await Promise.all(batch.map((key) => store.exists(key)));
    batch.forEach((key, index) => present.set(key, results[index]));
  }
  return keys
    .filter((asset) => !present.get(asset.key))
    .map((asset) => ({
      file: asset.file,
      row: asset.row,
      column: asset.column,
      code: "missing_asset" as const,
      message: `${asset.key} is not in R2`,
    }));
}

export function validateContent(
  snapshot: ContentSnapshot,
  baseSnapshot: ContentSnapshot | null = null,
  blueprint: Blueprint | null = EXAM_BLUEPRINT,
): { content: Content; errors: ContentError[] } {
  const { content, errors } = loadContent(snapshot);
  if (errors.length > 0) return { content, errors };
  const allErrors = [...crossCheck(content), ...(blueprint === null ? [] : checkMockComposition(content, blueprint))];
  if (baseSnapshot) {
    allErrors.push(...baseCheck(content, loadContent(baseSnapshot).content));
  }
  return { content, errors: allErrors };
}

export function formatError(error: ContentError): string {
  const location = [error.file, error.row, error.column].filter((part) => part !== null).join(":");
  return `${location} [${error.code}] ${error.message}`;
}
