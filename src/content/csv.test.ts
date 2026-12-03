import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv.ts";

describe("parseCsv", () => {
  it("parses quoted fields with commas, escaped quotes and newlines", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi""\nthere"\n')).toEqual({
      ok: true,
      rows: [
        ["a", "b"],
        ["x, y", 'say "hi"\nthere'],
      ],
    });
  });

  it("accepts CRLF line endings, a BOM and a missing final newline", () => {
    expect(parseCsv("﻿a,b\r\n1,\r\n2,3")).toEqual({
      ok: true,
      rows: [
        ["a", "b"],
        ["1", ""],
        ["2", "3"],
      ],
    });
  });

  it("skips blank lines", () => {
    expect(parseCsv("a\n\n1\n")).toEqual({ ok: true, rows: [["a"], ["1"]] });
  });

  it("reports an unterminated quote with the line it opened on", () => {
    expect(parseCsv('a\n"open\nmore')).toEqual({ ok: false, line: 2, message: "unterminated quoted field" });
  });

  it("rejects text after a closing quote and quotes inside unquoted fields", () => {
    expect(parseCsv('"a"b').ok).toBe(false);
    expect(parseCsv('a"b').ok).toBe(false);
  });
});
