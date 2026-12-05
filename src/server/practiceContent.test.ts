import { describe, expect, it } from "vitest";
import { countQuestions } from "./practiceContent";

describe("countQuestions", () => {
  it("counts the active sample questions of each section", async () => {
    const counts = await countQuestions("n5");
    expect(counts.VOC).toBeGreaterThan(0);
    expect(counts.GRA).toBeGreaterThan(0);
    expect(counts.LIS).toBe(0);
  });

  it("reports zero for a level without questions", async () => {
    expect(await countQuestions("n3")).toEqual({ VOC: 0, GRA: 0, REA: 0, LIS: 0 });
  });
});
