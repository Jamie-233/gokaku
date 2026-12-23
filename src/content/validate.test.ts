import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parseCsv } from "./csv.ts";
import { readWorkingSnapshot } from "./snapshotFs.ts";
import type { ContentErrorCode, ContentSnapshot } from "./model.ts";
import { FIXTURE_BLUEPRINT } from "../../tests/fixtures/content/blueprint.ts";
import { EXAM_BLUEPRINT } from "./examBlueprint.ts";
import { checkAssets, missingLocalImages, validateContent as validateWithBlueprint } from "./validate.ts";

const fixtureRoot = path.join(import.meta.dirname, "../../tests/fixtures/content/valid");
const n5 = (name: string) => `content/jlpt/n5/${name}.csv`;

let valid: ContentSnapshot;

const fixtureBlueprint = FIXTURE_BLUEPRINT;

function validateContent(snapshot: ContentSnapshot, base: ContentSnapshot | null = null) {
  return validateWithBlueprint(snapshot, base, fixtureBlueprint);
}

beforeAll(async () => {
  valid = await readWorkingSnapshot(fixtureRoot);
});

function edit(file: string, from: string, to: string, snapshot: ContentSnapshot = valid): ContentSnapshot {
  const text = snapshot.get(file);
  if (text === undefined || !text.includes(from)) throw new Error(`${from} not found in ${file}`);
  return new Map(snapshot).set(file, text.replace(from, to));
}

function codes(snapshot: ContentSnapshot, base: ContentSnapshot | null = null): ContentErrorCode[] {
  return validateContent(snapshot, base).errors.map((error) => error.code);
}

describe("validateContent", () => {
  it("accepts the valid fixture and reads every record", () => {
    const { content, errors } = validateContent(valid);
    expect(errors).toEqual([]);
    expect(content.questions.map((question) => question.id)).toEqual([
      "N5-GRA-0001",
      "N5-LIS-0001",
      "N5-LIS-0002",
      "N5-REA-0001",
      "N5-VOC-0001",
      "N5-VOC-0002",
    ]);
    expect(content.questions.find((question) => question.id === "N5-LIS-0002")?.choices).toHaveLength(3);
    expect(content.passages.find((passage) => passage.id === "N5-REA-G001")?.body).toContain("\n");
  });

  it("accepts an empty content tree", () => {
    expect(validateContent(new Map())).toEqual({ content: { questions: [], passages: [], mockEntries: [] }, errors: [] });
  });

  it("reports file, row and column for a field error", () => {
    const { errors } = validateContent(edit(n5("voc"), ",1,\"\"\"山\"\"", ",5,\"\"\"山\"\""));
    expect(errors).toEqual([
      {
        file: n5("voc"),
        row: 2,
        column: "answer",
        code: "answer_out_of_range",
        message: "answer must be 1-4 and point to a filled choice",
      },
    ]);
  });

  it.each<[string, string, string, string, ContentErrorCode]>([
    ["unknown file", "content/jlpt/n5/extra.csv", "", "", "unknown_file"],
    ["header mismatch", n5("gra"), "explanation_en,", "explanation_ja,", "header_mismatch"],
    ["wrong column count", n5("gra"), ",,,false,true", ",,false,true", "column_count"],
    ["missing required field", n5("gra"), "わたしは まいあさ パン（　　）たべます。", "", "required"],
    ["id format", n5("gra"), "N5-GRA-0001", "N5-GRA-1", "id_format"],
    ["id in wrong file", n5("gra"), "N5-GRA-0001", "N5-VOC-0009", "id_location"],
    ["unknown question type", n5("gra"), "grammar_form", "grammar", "unknown_question_type"],
    ["question type for another section", n5("gra"), "grammar_form", "kanji_reading", "question_type_not_allowed"],
    ["question type for another level", n5("voc"), "contextual_definition", "word_formation", "question_type_not_allowed"],
    ["mock breaking the official composition", n5("mocks"), "n5-01,6,N5-LIS-0002", "n5-01,6,N5-VOC-0001", "mock_composition"],
    ["answer pointing to an empty choice", n5("lis"), "ありがとうございます,,1,", "ありがとうございます,,4,", "answer_out_of_range"],
    ["boolean field", n5("gra"), ",,,false,true", ",,,no,true", "invalid_value"],
    ["unbalanced underline", n5("voc"), "[[山]]に", "[[山に", "markup"],
    ["kanji reading without a marked word", n5("voc"), "[[山]]に", "山に", "markup"],
    ["broken furigana", n5("passages"), "{日曜日|にちようび}", "{日曜日}", "markup"],
    ["reading question without group", n5("rea"), "N5-REA-G001,1,", ",,", "required"],
    ["group order without group", n5("gra"), "grammar_form,,,", "grammar_form,,1,", "invalid_value"],
    ["missing passage", n5("rea"), "N5-REA-G001,1", "N5-REA-G009,1", "missing_group"],
    ["passage from another section", n5("lis"), "N5-LIS-G001,1", "N5-REA-G001,1", "group_mismatch"],
    ["listening question without audio", n5("lis"), "N5-LIS-0002,,false", ",,false", "missing_audio"],
    ["listening group without audio", n5("passages"), "N5-LIS-G001,,N5-LIS-G001", "N5-LIS-G001,,", "required"],
    ["mock with unknown question", n5("mocks"), "n5-01,6,N5-LIS-0002", "n5-01,6,N5-LIS-0099", "missing_question"],
    ["mock with a position gap", n5("mocks"), "n5-01,6,", "n5-01,7,", "mock_position"],
    ["mock repeating a question", n5("mocks"), "n5-01,6,N5-LIS-0002", "n5-01,6,N5-LIS-0001", "mock_duplicate_question"],
    ["mock id for another level", n5("mocks"), "n5-01,6", "n4-01,6", "id_location"],
  ])("rejects %s", (_name, file, from, to, code) => {
    const snapshot = from === "" ? new Map(valid).set(file, to) : edit(file, from, to);
    expect(codes(snapshot)).toContain(code);
  });

  it("rejects a listening script the audio generator cannot read", () => {
    const passages = valid
      .get(n5("passages"))!
      .replace("id,body,audio_id,image_id,is_active", "id,body,audio_id,image_id,is_active,transcript")
      .replace(/,true(\r?\n|$)/g, ",true,$1")
      .replace("N5-LIS-G001,,N5-LIS-G001,,true,", "N5-LIS-G001,,N5-LIS-G001,,true,店長：いらっしゃいませ。");
    const { errors } = validateContent(new Map(valid).set(n5("passages"), passages));
    expect(errors).toEqual([
      expect.objectContaining({ code: "audio_script", column: "transcript", message: 'N5-LIS-G001 cannot be turned into audio: line 1: unknown speaker "店長"' }),
    ]);
  });

  it("accepts explanation columns in any order", () => {
    const parsed = parseCsv(valid.get(n5("voc"))!);
    if (!parsed.ok) throw new Error(parsed.message);
    const from = parsed.rows[0].indexOf("explanation_vi");
    const moved = parsed.rows.map((cells) => {
      const copy = [...cells];
      const [cell] = copy.splice(from, 1);
      return [...copy, cell];
    });
    const csv = `${moved.map((cells) => cells.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n")}\n`;
    const { content, errors } = validateContent(new Map(valid).set(n5("voc"), csv));
    expect(errors).toEqual([]);
    expect(content.questions.find((question) => question.id === "N5-VOC-0001")?.explanations.vi).toBeTruthy();
  });

  it.each([
    ["a missing required language column", "explanation_zh,", "", "missing column explanation_zh"],
    ["an unregistered language column", "explanation_en,", "explanation_xx,", "unknown column explanation_xx"],
    ["a duplicated column", "explanation_en,", "explanation_vi,", "duplicate column explanation_vi"],
  ])("names %s in the header error", (_name, from, to, message) => {
    const gra = valid.get(n5("gra"))!;
    const [header, ...rest] = gra.split("\n");
    const edited = [header.replace(from, to), ...rest].join("\n");
    const { errors } = validateContent(new Map(valid).set(n5("gra"), edited));
    expect(errors).toEqual([expect.objectContaining({ code: "header_mismatch", message })]);
  });

  it("reads per-choice notes and evidence copied from the passage", () => {
    const rea = valid.get(n5("rea"))!;
    const [header, row] = rea.split("\n");
    const edited = `${header},option_notes_zh,evidence\n${row},"2: 文中没有看电影。\n3: 没有提到看书。",わたしは こうえんで ともだちと テニスを しました。\n`;
    const { content, errors } = validateContent(new Map(valid).set(n5("rea"), edited));
    expect(errors).toEqual([]);
    const question = content.questions.find((item) => item.id === "N5-REA-0001");
    expect(question?.optionNotes).toEqual({ zh: { 2: "文中没有看电影。", 3: "没有提到看书。" } });
    expect(question?.evidence).toEqual(["わたしは こうえんで ともだちと テニスを しました。"]);
    expect(content.questions.find((item) => item.id === "N5-VOC-0001")).toMatchObject({ optionNotes: {}, evidence: [] });
  });

  it.each([
    ["a note for the answer", "option_notes_zh", '"1: 正确答案"', "option_notes"],
    ["a malformed note", "option_notes_zh", '"第二个不对"', "option_notes"],
    ["a note for an empty choice", "option_notes_zh", '"4: 空"', "option_notes"],
    ["a note without the matching explanation", "option_notes_ja", '"2: 違う"', "option_notes"],
    ["evidence that is not in the passage", "evidence", "こうえんで サッカーを しました。", "evidence"],
  ])("rejects %s", (_name, column, value, code) => {
    const rea = valid.get(n5("rea"))!;
    const [header, row] = rea.split("\n");
    const filled = column === "option_notes_zh" && value.includes("4:") ? row.replace("りょうりを しました", "") : row;
    expect(codes(new Map(valid).set(n5("rea"), `${header},${column}\n${filled},${value}\n`))).toContain(code);
  });

  it("rejects a duplicated question id", () => {
    const voc = valid.get(n5("voc"))!;
    const copied = voc.split("\n")[1];
    expect(codes(new Map(valid).set(n5("voc"), `${voc}${copied}\n`))).toEqual(["duplicate_id"]);
  });

  it("rejects a mock question from another level", () => {
    const n4 = "content/jlpt/n4/gra.csv";
    const gra = valid.get(n5("gra"))!.replaceAll("N5-GRA-0001", "N4-GRA-0001");
    const snapshot = edit(n5("mocks"), "n5-01,6,N5-LIS-0002", "n5-01,6,N4-GRA-0001", new Map(valid).set(n4, gra));
    expect(codes(snapshot)).toContain("mock_level_mismatch");
  });
});

describe("validateContent against a base snapshot", () => {
  it("rejects removing a question that exists at the base", () => {
    const voc = valid.get(n5("voc"))!.split("\n");
    const removed = new Map(valid).set(n5("voc"), [voc[0], voc[2], ""].join("\n"));
    expect(codes(removed, valid)).toEqual(["missing_question", "mock_composition", "removed_id"]);
  });

  it("accepts deactivating a question instead, and asks for it to leave its mock", () => {
    expect(codes(edit(n5("gra"), ",,,false,true", ",,,false,false"), valid)).toEqual(["mock_composition"]);
  });

  it("keeps an inactive question whose type the level no longer tests", () => {
    const retired = edit(n5("voc"), "contextual_definition", "word_formation");
    expect(codes(edit(n5("mocks"), "n5-01,2,N5-VOC-0002\n", "", retired))).toContain("question_type_not_allowed");
    const inactive = edit(n5("voc"), ",,,false,true", ",,,false,false", retired);
    expect(codes(inactive)).not.toContain("question_type_not_allowed");
  });

  it("accepts rebuilding a mock with fewer positions", () => {
    const mocks = valid.get(n5("mocks"))!.replace("n5-01,6,N5-LIS-0002\n", "");
    const shrunk = new Map(valid).set(n5("mocks"), mocks);
    expect(validateWithBlueprint(shrunk, valid, { ...fixtureBlueprint, n5: fixtureBlueprint.n5.slice(0, 5) }).errors).toEqual([]);
  });
});

describe("checkAssets", () => {
  it("reports every audio file missing from the store with its row", async () => {
    const { content } = validateContent(valid);
    const errors = await checkAssets(content, { exists: async (key) => key !== "audio/jlpt/n5/listening/N5-LIS-0002.mp3" });
    expect(errors).toEqual([
      {
        file: n5("lis"),
        row: 3,
        column: "audio_id",
        code: "missing_asset",
        message: "audio/jlpt/n5/listening/N5-LIS-0002.mp3 is not in R2",
      },
    ]);
  });

  it("does not require audio that is generated from a listening transcript", async () => {
    const withTranscript = edit(
      n5("passages"),
      "id,body,audio_id,image_id,is_active\n",
      "id,body,audio_id,image_id,is_active,transcript\n",
    );
    const scripted = edit(
      n5("passages"),
      ",,,true\nN5-LIS-G001,,N5-LIS-G001,,true",
      ",,,true,\nN5-LIS-G001,,N5-LIS-G001,,true,男：おはよう。",
      withTranscript,
    );
    const { content, errors } = validateContent(scripted);
    expect(errors).toEqual([]);
    const checked: string[] = [];
    await checkAssets(content, {
      exists: async (key) => {
        checked.push(key);
        return true;
      },
    });
    expect(checked).not.toContain("audio/jlpt/n5/listening/N5-LIS-G001.mp3");
    expect(checked).toContain("audio/jlpt/n5/listening/N5-LIS-0002.mp3");
  });

  it("passes when every asset exists", async () => {
    const { content } = validateContent(valid);
    expect(await checkAssets(content, { exists: async () => true })).toEqual([]);
  });

  it("parses optional tags column into deduplicated arrays", () => {
    const tagged = new Map(valid);
    const vocLines = tagged.get(n5("voc"))!.trimEnd().split("\n");
    vocLines[0] = `${vocLines[0]},tags`;
    vocLines[1] = `${vocLines[1]},"2023-07, N2真题、ビジネス, N2真题"`;
    vocLines[2] = `${vocLines[2]},`;
    tagged.set(n5("voc"), `${vocLines.join("\n")}\n`);
    const result = validateContent(tagged);
    expect(result.errors).toEqual([]);
    expect(result.content.questions.find((q) => q.id === "N5-VOC-0001")?.tags).toEqual([
      "2023-07",
      "N2真题",
      "ビジネス",
    ]);
    expect(result.content.questions.find((q) => q.id === "N5-VOC-0002")?.tags).toEqual([]);
  });
});

const QUESTION_HEADER =
  "id,question_type,group_id,group_order,stem,choice_1,choice_2,choice_3,choice_4,answer,explanation_vi,explanation_zh,explanation_en,audio_id,image_id,is_free,is_active";

function questionRow(id: string, type: string, group = ""): string {
  const groupOrder = group === "" ? "" : "1";
  return `${id},${type},${group},${groupOrder},Choose the best answer.,alpha,beta,gamma,delta,2,giải thích,解析,explanation,,,true,true`;
}

function questionFile(...rows: string[]): string {
  return [QUESTION_HEADER, ...rows, ""].join("\n");
}

function examCodes(files: Record<string, string>): ContentErrorCode[] {
  return validateContent(new Map(Object.entries(files))).errors.map((error) => error.code);
}

describe("validateContent for exams beyond JLPT", () => {
  it("reads IT Passport and TOEIC questions and keeps their exam and level", () => {
    const { content, errors } = validateContent(
      new Map([
        ["content/itpassport/all/str.csv", questionFile(questionRow("ITPASS-STR-0001", "itpassport_strategy"))],
        ["content/toeic/all/rea.csv", questionFile(questionRow("TOEIC-REA-0001", "toeic_incomplete_sentences"))],
      ]),
    );
    expect(errors).toEqual([]);
    expect(content.questions.map(({ id, exam, level, section }) => ({ id, exam, level, section }))).toEqual([
      { id: "ITPASS-STR-0001", exam: "itpassport", level: "all", section: "STR" },
      { id: "TOEIC-REA-0001", exam: "toeic", level: "all", section: "REA" },
    ]);
  });

  it.each<[string, Record<string, string>, ContentErrorCode]>([
    ["an id filed under another section", { "content/itpassport/all/mgt.csv": questionFile(questionRow("ITPASS-STR-0001", "itpassport_management")) }, "id_location"],
    ["a question type from another section", { "content/itpassport/all/mgt.csv": questionFile(questionRow("ITPASS-MGT-0001", "itpassport_strategy")) }, "question_type_not_allowed"],
    ["a JLPT question type in a TOEIC file", { "content/toeic/all/rea.csv": questionFile(questionRow("TOEIC-REA-0001", "grammar_form")) }, "question_type_not_allowed"],
    ["a grouped TOEIC part without its passage", { "content/toeic/all/rea.csv": questionFile(questionRow("TOEIC-REA-0001", "toeic_text_completion")) }, "required"],
    ["an Eiken question before its types are registered", { "content/eiken/pre2plus/rea.csv": questionFile(questionRow("EIKEN-PRE2PLUS-REA-0001", "toeic_incomplete_sentences")) }, "question_type_not_allowed"],
    ["a level the exam does not have", { "content/toeic/n5/rea.csv": questionFile(questionRow("TOEIC-REA-0001", "toeic_incomplete_sentences")) }, "unknown_file"],
    ["a section the exam does not have", { "content/toeic/all/voc.csv": questionFile(questionRow("TOEIC-VOC-0001", "toeic_incomplete_sentences")) }, "unknown_file"],
    ["a JLPT-style id in a TOEIC file", { "content/toeic/all/rea.csv": questionFile(questionRow("N5-REA-0001", "toeic_incomplete_sentences")) }, "id_location"],
    ["a mock id from another exam", { "content/toeic/all/rea.csv": questionFile(questionRow("TOEIC-REA-0001", "toeic_incomplete_sentences")), "content/toeic/all/mocks.csv": "mock_id,position,question_id\nitpassport-01,1,TOEIC-REA-0001\n" }, "id_location"],
  ])("rejects %s", (_name, files, code) => {
    expect(examCodes(files)).toContain(code);
  });

  it("checks a TOEIC mock against the official TOEIC composition", () => {
    const { errors } = validateWithBlueprint(
      new Map([
        ["content/toeic/all/rea.csv", questionFile(questionRow("TOEIC-REA-0001", "toeic_incomplete_sentences"))],
        ["content/toeic/all/mocks.csv", "mock_id,position,question_id\ntoeic-01,1,TOEIC-REA-0001\n"],
      ]),
      null,
      EXAM_BLUEPRINT,
    );
    expect(errors.every((error) => error.code === "mock_composition")).toBe(true);
    expect(errors.map((error) => error.message)).toContain(
      "toeic-01: toeic_incomplete_sentences has 1 questions; the official composition has 30",
    );
  });

  it("accepts a TOEIC mocks file with no mocks yet", () => {
    expect(
      examCodes({
        "content/toeic/all/rea.csv": questionFile(questionRow("TOEIC-REA-0001", "toeic_incomplete_sentences")),
        "content/toeic/all/mocks.csv": "mock_id,position,question_id\n",
      }),
    ).toEqual([]);
  });
});

function photographRow(id: string, imageId: string, isFree = "true"): string {
  return `${id},toeic_photographs,,,Look at the picture.,alpha,beta,gamma,delta,2,giải thích,解析,explanation,${id},${imageId},${isFree},true`;
}

describe("bundled question pictures", () => {
  it("accepts a free Part 1 question pointing at its own bundled picture and leaves it out of the R2 check", async () => {
    const { content, errors } = validateContent(
      new Map([["content/toeic/all/lis.csv", questionFile(photographRow("TOEIC-LIS-0085", "TOEIC-LIS-0085"))]]),
    );
    expect(errors).toEqual([]);
    const checked: string[] = [];
    await checkAssets(content, {
      exists: async (key) => {
        checked.push(key);
        return true;
      },
    });
    expect(checked.some((key) => key.includes("TOEIC-LIS-0085.png"))).toBe(false);
    expect(missingLocalImages(content, () => true)).toEqual([]);
  });

  it("reports a bundled picture missing from public/", () => {
    const { content } = validateContent(
      new Map([["content/toeic/all/lis.csv", questionFile(photographRow("TOEIC-LIS-0086", "TOEIC-LIS-0086"))]]),
    );
    expect(missingLocalImages(content, (file) => file !== "public/images/toeic/TOEIC-LIS-0086.jpg")).toEqual([
      {
        file: "content/toeic/all/lis.csv",
        row: 2,
        column: "image_id",
        code: "missing_asset",
        message: "public/images/toeic/TOEIC-LIS-0086.jpg is not in the repository",
      },
    ]);
  });

  it.each<[string, Record<string, string>]>([
    ["on another question", { "content/toeic/all/lis.csv": questionFile(photographRow("TOEIC-LIS-0001", "TOEIC-LIS-0085")) }],
    ["on a paid question", { "content/toeic/all/lis.csv": questionFile(photographRow("TOEIC-LIS-0085", "TOEIC-LIS-0085", "false")) }],
    [
      "on a passage",
      {
        "content/toeic/all/passages.csv": "id,body,audio_id,image_id,is_active\nTOEIC-LIS-G049,,TOEIC-LIS-G049,TOEIC-LIS-0085,true\n",
      },
    ],
  ])("rejects a bundled picture %s", (_name, files) => {
    expect(examCodes(files)).toContain("local_image_scope");
  });
});
