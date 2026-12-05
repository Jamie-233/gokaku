import { describe, expect, it } from "vitest";
import { parseCode, parseEmail } from "./input";

describe("parseEmail", () => {
  it("trims and lowercases a valid address", () => {
    expect(parseEmail("  Lan.Nguyen@Example.com ")).toBe("lan.nguyen@example.com");
  });

  it.each(["", "lan", "lan@", "@example.com", "lan@example", "a b@example.com", 42, null])("rejects %j", (raw) => {
    expect(parseEmail(raw)).toBeNull();
  });

  it("rejects addresses longer than 254 characters", () => {
    expect(parseEmail(`${"a".repeat(250)}@example.com`)).toBeNull();
  });
});

describe("parseCode", () => {
  it("keeps the digits of a code typed with spaces", () => {
    expect(parseCode(" 123 456 ")).toBe("123456");
  });

  it.each(["12345", "12345678901", "12a456", "", undefined])("rejects %j", (raw) => {
    expect(parseCode(raw)).toBeNull();
  });
});
