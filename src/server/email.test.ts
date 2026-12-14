import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeHtml, sendEmail } from "./email";

const message = { to: "learner@example.com", subject: "s", text: "t", html: "<p>h</p>" };

describe("sendEmail", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it("returns missing_api_key without calling the network", async () => {
    delete process.env.RESEND_API_KEY;
    const mockFetch = vi.fn<typeof fetch>();
    expect(await sendEmail(message, mockFetch)).toEqual({ sent: false, reason: "missing_api_key" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns missing_recipient for a blank address", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    const mockFetch = vi.fn<typeof fetch>();
    expect(await sendEmail({ ...message, to: "  " }, mockFetch)).toEqual({ sent: false, reason: "missing_recipient" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("uses an explicit sender over RESEND_FROM", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM = "gokaku.me <noreply@gokaku.me>";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 200 }));
    const result = await sendEmail({ ...message, from: "gokaku.me <study@gokaku.me>" }, mockFetch);
    expect(result).toEqual({ sent: true });
    const body = JSON.parse(String(mockFetch.mock.calls[0][1]?.body)) as { from: string; to: string[] };
    expect(body.from).toBe("gokaku.me <study@gokaku.me>");
    expect(body.to).toEqual(["learner@example.com"]);
  });

  it("maps http and network failures", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    const httpFail = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 500 }));
    expect(await sendEmail(message, httpFail)).toEqual({ sent: false, reason: "http_error" });
    const netFail = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    expect(await sendEmail(message, netFail)).toEqual({ sent: false, reason: "network_error" });
  });
});

describe("escapeHtml", () => {
  it("escapes markup characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
