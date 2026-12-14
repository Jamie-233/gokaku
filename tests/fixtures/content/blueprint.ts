import { EXAM_BLUEPRINT } from "../../../src/content/examBlueprint.ts";
import type { Blueprint } from "../../../src/content/mockComposition.ts";

export const FIXTURE_BLUEPRINT: Blueprint = {
  ...EXAM_BLUEPRINT,
  n5: [
    { type: "kanji_reading", count: 1 },
    { type: "contextual_definition", count: 1 },
    { type: "grammar_form", count: 1 },
    { type: "short_passage", count: 1 },
    { type: "task_listening", count: 1 },
    { type: "quick_response", count: 1 },
  ],
  toeic: [{ type: "toeic_incomplete_sentences", count: 1 }],
};
