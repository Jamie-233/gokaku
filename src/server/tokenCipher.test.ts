import { describe, expect, it } from "vitest";
import { openToken, sealToken } from "./tokenCipher";

describe("sealToken", () => {
  it("opens with the same secret only", () => {
    const sealed = sealToken("refresh-token", "secret");
    expect(openToken(sealed, "secret")).toBe("refresh-token");
    expect(openToken(sealed, "other")).toBeNull();
  });

  it("does not contain the token and differs each time", () => {
    const sealed = sealToken("refresh-token", "secret");
    expect(Buffer.from(sealed, "base64url").toString("latin1")).not.toContain("refresh-token");
    expect(sealToken("refresh-token", "secret")).not.toBe(sealed);
  });

  it("rejects changed or broken values", () => {
    const bytes = Buffer.from(sealToken("refresh-token", "secret"), "base64url");
    bytes[bytes.length - 1] ^= 1;
    expect(openToken(bytes.toString("base64url"), "secret")).toBeNull();
    expect(openToken("", "secret")).toBeNull();
    expect(openToken("not-a-token", "secret")).toBeNull();
  });
});
