import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type Locale } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ATTRIBUTION_COOKIE, encodeAttribution, firstTouch } from "@/analytics/attribution";
import en from "../../../../messages/en.json";
import ja from "../../../../messages/ja.json";
import viMessages from "../../../../messages/vi.json";
import zh from "../../../../messages/zh.json";
import LoginPage from "./page";

const request = vi.hoisted(() => ({
  locale: "en",
  userAgent: "",
  cookie: undefined as string | undefined,
  user: null as { id: string } | null,
  providers: ["google", "x"],
}));

vi.mock("@/i18n/locale", () => ({ resolveLocale: async () => request.locale }));
vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/auth/server", () => ({
  createSupabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: request.user } }) } }),
  fetchEnabledProviders: async () => request.providers,
}));
vi.mock("@/auth/actions", () => ({}));
vi.mock("@/billing/actions", () => ({}));
vi.mock("@/server/reminderActions", () => ({}));
vi.mock("@/practice/useActiveExam", () => ({ useActiveExam: () => null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": request.userAgent }),
  cookies: async () => ({
    get: (name: string) => (name === ATTRIBUTION_COOKIE && request.cookie ? { value: request.cookie } : undefined),
  }),
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));

const LOCALES = [
  ["en", en],
  ["ja", ja],
  ["zh", zh],
  ["vi", viMessages],
] as const;

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 390.0.0.28.85 (iPhone17,1; iOS 18_5)";
const NEXT = "/vi/pricing?exam=jlpt&plan=cycle";

async function render(locale: Locale, messages: typeof en, query: Record<string, string> = {}) {
  request.locale = locale;
  const page = await LoginPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) } as never);
  const intl: ComponentProps<typeof NextIntlClientProvider> = { locale, messages, timeZone: "Asia/Tokyo", children: page };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'");
}

beforeEach(() => {
  request.userAgent = SAFARI;
  request.cookie = undefined;
  request.user = null;
  request.providers = ["google", "x"];
});

describe.each(LOCALES)("login page in %s", (locale, messages) => {
  const { account } = messages;

  it("keeps the providers first in a normal browser", async () => {
    const html = await render(locale, messages);
    expect(html.indexOf(account.google)).toBeGreaterThan(-1);
    expect(html.indexOf(account.google)).toBeLessThan(html.indexOf(account.emailPlaceholder));
    expect(html).not.toContain(account.embedded.hint);
    expect(html).not.toContain(account.errors.oauthFailed);
  });

  it("puts email first inside an app and explains Google before its button", async () => {
    request.userAgent = INSTAGRAM;
    const html = await render(locale, messages);
    const order = [account.sendCode, account.embedded.hint, account.embedded.copyLink, account.google, account.x].map((text) =>
      html.indexOf(text),
    );
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toMatch(/<button\b[^>]*\sdisabled(?:=|\s|>)/);
  });

  it("says that the last sign-in did not finish", async () => {
    const html = await render(locale, messages, { login: "failed", next: NEXT });
    expect(html).toContain(account.errors.oauthFailed);
  });
});

describe("login page in an embedded browser", () => {
  it("does not mention Google when Google is not offered", async () => {
    request.userAgent = INSTAGRAM;
    request.providers = ["x"];
    const html = await render("en", en);
    expect(html).not.toContain(en.account.embedded.hint);
    expect(html.indexOf(en.account.sendCode)).toBeLessThan(html.indexOf(en.account.x));
  });

  it("puts the campaign and the destination in the address so another browser keeps both", async () => {
    request.userAgent = INSTAGRAM;
    request.cookie = encodeAttribution(
      firstTouch(new URL("https://gokaku.me/vi/jlpt/n2/diagnostic?utm_source=facebook&utm_campaign=n2_trial_01"), null, null, new Date()),
    );
    const params = new URLSearchParams({ login: "failed", next: NEXT, utm_source: "facebook", utm_campaign: "n2_trial_01" });
    await expect(render("vi", viMessages, { login: "failed", next: NEXT })).rejects.toThrow(`redirect to /vi/login?${params}`);
    await expect(render("vi", viMessages, Object.fromEntries(params))).resolves.toContain(viMessages.account.embedded.hint);
  });

  it("leaves the address alone in a normal browser", async () => {
    request.cookie = encodeAttribution(firstTouch(new URL("https://gokaku.me/?utm_source=facebook"), null, null, new Date()));
    await expect(render("vi", viMessages, { next: NEXT })).resolves.toContain(viMessages.account.google);
  });
});

describe("signed-in visitors", () => {
  it("continue to their destination even when a second attempt failed", async () => {
    request.user = { id: "user-1" };
    await expect(render("vi", viMessages, { login: "failed", next: NEXT })).rejects.toThrow(`redirect to ${NEXT}`);
  });
});
