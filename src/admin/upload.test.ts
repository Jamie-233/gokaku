import { describe, expect, it } from "vitest";
import { uploadSnapshot } from "./upload";

describe("uploadSnapshot", () => {
  it("places each file under the chosen level", () => {
    const result = uploadSnapshot("n2", [
      { name: "voc.csv", text: "a" },
      { name: "passages.csv", text: "b" },
    ]);
    expect(result).toEqual({
      ok: true,
      snapshot: new Map([
        ["content/jlpt/n2/voc.csv", "a"],
        ["content/jlpt/n2/passages.csv", "b"],
      ]),
    });
  });

  it("accepts upper-case names from Excel exports", () => {
    const result = uploadSnapshot("n3", [{ name: "VOC.CSV", text: "a" }]);
    expect(result.ok && [...result.snapshot.keys()]).toEqual(["content/jlpt/n3/voc.csv"]);
  });

  it("rejects an empty upload", () => {
    expect(uploadSnapshot("n2", [])).toEqual({ ok: false, error: "noFiles" });
  });

  it("rejects a file name outside the format", () => {
    expect(uploadSnapshot("n2", [{ name: "N2真题.csv", text: "a" }])).toEqual({
      ok: false,
      error: "unknownFile",
      file: "N2真题.csv",
    });
  });

  it("rejects the same file twice", () => {
    expect(uploadSnapshot("n2", [{ name: "voc.csv", text: "a" }, { name: "VOC.csv", text: "b" }])).toEqual({
      ok: false,
      error: "duplicateFile",
      file: "VOC.csv",
    });
  });
});
