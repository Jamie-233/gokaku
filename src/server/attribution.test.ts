import { describe, expect, it, vi } from "vitest";
import { isNewUser } from "./attribution";

vi.mock("./admin", () => ({ createServiceClient: () => null }));

const now = new Date("2026-12-26T03:00:00Z");

describe("isNewUser", () => {
  it("counts the first sign-in even when the code is entered long after it was requested", () => {
    const user = { id: "u", created_at: "2026-12-26T01:10:00Z", email_confirmed_at: "2026-12-26T02:59:58Z" };
    expect(isNewUser(user, now)).toBe(true);
  });

  it("does not count later sign-ins", () => {
    const user = { id: "u", created_at: "2026-12-20T01:00:00Z", email_confirmed_at: "2026-12-20T01:02:00Z" };
    expect(isNewUser(user, now)).toBe(false);
  });

  it("falls back to the creation time for accounts without a confirmed email", () => {
    expect(isNewUser({ id: "u", created_at: "2026-12-26T02:59:00Z", email_confirmed_at: null }, now)).toBe(true);
    expect(isNewUser({ id: "u", created_at: "2026-12-26T02:00:00Z" }, now)).toBe(false);
    expect(isNewUser({ id: "u" }, now)).toBe(false);
  });
});
