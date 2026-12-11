import { describe, expect, it } from "vitest";
import { uploadSnapshot } from "./upload";

describe("uploadSnapshot", () => {
  it("places each file under the chosen level", () => {
    const result = uploadSnapshot({ exam: "jlpt", level: "n2" }, [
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
    const result = uploadSnapshot({ exam: "jlpt", level: "n3" }, [{ name: "VOC.CSV", text: "a" }]);
    expect(result.ok && [...result.snapshot.keys()]).toEqual(["content/jlpt/n3/voc.csv"]);
  });

  it("rejects an empty upload", () => {
    expect(uploadSnapshot({ exam: "jlpt", level: "n2" }, [])).toEqual({ ok: false, error: "noFiles" });
  });

  it("rejects a file name outside the format", () => {
    expect(uploadSnapshot({ exam: "jlpt", level: "n2" }, [{ name: "N2真题.csv", text: "a" }])).toEqual({
      ok: false,
      error: "unknownFile",
      file: "N2真题.csv",
    });
  });

  it("rejects the same file twice", () => {
    expect(uploadSnapshot({ exam: "jlpt", level: "n2" }, [{ name: "voc.csv", text: "a" }, { name: "VOC.csv", text: "b" }])).toEqual({
      ok: false,
      error: "duplicateFile",
      file: "VOC.csv",
    });
  });

  it("maps another exam's section files under its own folder", () => {
    const result = uploadSnapshot({ exam: "itpassport", level: "all" }, [{ name: "STR.csv", text: "a" }]);
    expect(result).toEqual({ ok: true, snapshot: new Map([["content/itpassport/all/str.csv", "a"]]) });
  });

  it("rejects a section file the exam does not have", () => {
    expect(uploadSnapshot({ exam: "toeic", level: "all" }, [{ name: "voc.csv", text: "a" }])).toEqual({ ok: false, error: "unknownFile", file: "voc.csv" });
  });
});
