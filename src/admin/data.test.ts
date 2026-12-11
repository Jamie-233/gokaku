import { describe, expect, it } from "vitest";
import { detectQualityAlerts, examDistributions } from "./data";

describe("detectQualityAlerts", () => {
  it("flags questions with at least 10 attempts and under 25% accuracy", () => {
    const attempts = [
      ...Array.from({ length: 10 }, (_, i) => ({ question_id: "N2-VOC-0001", is_correct: i < 2 })),
      ...Array.from({ length: 10 }, (_, i) => ({ question_id: "N2-VOC-0002", is_correct: i < 8 })),
      ...Array.from({ length: 5 }, () => ({ question_id: "N2-VOC-0003", is_correct: false })),
    ];
    const stems = new Map([
      ["N2-VOC-0001", "Tricky stem"],
      ["N2-VOC-0002", "Easy stem"],
      ["N2-VOC-0003", "Low sample stem"],
    ]);

    expect(detectQualityAlerts(attempts, stems)).toEqual([
      { questionId: "N2-VOC-0001", attempts: 10, accuracy: 0.2, stem: "Tricky stem" },
    ]);
  });
});

describe("examDistributions", () => {
  it("always lists JLPT and adds other exams only once they have questions", () => {
    const tables = examDistributions((exam, level, section) => (exam === "toeic" && section === "REA" ? 3 : exam === "jlpt" && level === "n3" && section === "VOC" ? 2 : 0));
    expect(tables.map((table) => table.exam)).toEqual(["jlpt", "toeic"]);
    expect(tables[1]).toEqual({ exam: "toeic", sections: ["LIS", "REA"], rows: [{ level: "all", counts: [0, 3] }] });
    expect(tables[0].rows.find((row) => row.level === "n3")?.counts).toEqual([2, 0, 0, 0]);
  });
});
