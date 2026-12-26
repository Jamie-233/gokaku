import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import ja from "../../messages/ja.json";
import viMessages from "../../messages/vi.json";
import zh from "../../messages/zh.json";
import type { ExamId } from "@/domain/exams";
import { AccountPanel, LoginCard, type ActiveEntitlementSummary, type AuthState } from "./AccountPanel";

const selection = vi.hoisted(() => ({ exam: null as ExamId | null }));

vi.mock("@/practice/useActiveExam", () => ({ useActiveExam: () => selection.exam }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/auth/actions", () => ({}));
vi.mock("@/billing/actions", () => ({}));
vi.mock("@/server/reminderActions", () => ({}));

const LOCALES = [
  ["en", en],
  ["ja", ja],
  ["zh", zh],
  ["vi", viMessages],
] as const;

function renderAccount(locale: Locale, messages: typeof en, auth: AuthState, exam: ExamId | null = null) {
  selection.exam = exam;
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale,
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(AccountPanel, { auth }),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'");
}

function account(exam: ExamId | null, hasBillingCustomer = false, entitlements: ActiveEntitlementSummary[] = []) {
  return renderAccount(
    "zh",
    zh,
    { kind: "signedIn", name: "A", admin: false, hasBillingCustomer, entitlements, reminder: null },
    exam,
  );
}

describe("account membership", () => {
  it.each([null, "toeic"] as const)("keeps JLPT upsells off account pages for %s", (exam) => {
    const html = account(exam);
    expect(html).not.toContain('href="/pricing');
    expect(html).not.toContain(zh.account.membership.freeBody);
  });

  it("keeps existing entitlements and billing management available across exams", () => {
    const html = account("toeic", true, [{ scope: "exam:jlpt", expiresAt: null }]);
    expect(html).toContain(zh.account.membership.lifetime);
    expect(html).toContain(zh.account.membership.manageBilling);
    expect(html).not.toContain('href="/pricing');
  });

  it("keeps the plan link for paid exams", () => {
    expect(account("jlpt")).toContain('href="/pricing?exam=jlpt"');
  });
});

describe.each(LOCALES)("signed-out account view in %s", (locale, messages) => {
  it("renders only the focused login card without description, exams, or settings", () => {
    const html = renderAccount(locale, messages, {
      kind: "signedOut",
      providers: ["google", "x"],
      embeddedBrowser: false,
    });
    expect(html).toContain(messages.account.loginTitle);
    expect(html).toContain(messages.account.google);
    expect(html).toContain(messages.account.x);
    expect(html).toContain(messages.account.emailPlaceholder);
    expect(html).toContain(messages.account.sendCode);
    expect(html).toContain("<svg");
    expect(html).not.toContain(messages.account.loginBody);
    expect(html).not.toContain(messages.account.examsTitle);
    expect(html).not.toContain(messages.account.settings);
    expect(html).not.toContain(messages.account.theme);
    expect(html).not.toContain(messages.account.furigana);
    expect(html).not.toContain(messages.themeSwitcher.zen.name);
    expect(html).not.toContain(messages.themeSwitcher.pop.name);
    expect(html).not.toContain(messages.themeSwitcher.arcade.name);
    expect(html).not.toContain(messages.account.membership.title);
    expect(html).not.toContain(messages.reminder.account.title);
    expect(html).not.toContain('role="switch"');
    expect(html.match(/<section\b/g)).toHaveLength(1);
    expect(html.indexOf(messages.account.google)).toBeLessThan(html.indexOf(messages.account.emailPlaceholder));
    expect(html).not.toContain("fixed");
  });

  it("keeps embedded browser ordering and hint when signed out", () => {
    const html = renderAccount(locale, messages, {
      kind: "signedOut",
      providers: ["google", "x"],
      embeddedBrowser: true,
    });
    const order = [
      messages.account.sendCode,
      messages.account.embedded.hint,
      messages.account.embedded.copyLink,
      messages.account.google,
      messages.account.x,
    ].map((text) => html.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain(messages.account.loginBody);
    expect(html).not.toContain(messages.account.examsTitle);
    expect(html).not.toContain(messages.account.settings);
  });

  it("renders only the preview login card when auth is unavailable", () => {
    const html = renderAccount(locale, messages, { kind: "unavailable" });
    expect(html).toContain(messages.account.loginTitle);
    expect(html).toContain(messages.account.comingSoon);
    expect(html).toContain(messages.account.google);
    expect(html).toContain(messages.account.sendCode);
    expect(html).not.toContain(messages.account.loginBody);
    expect(html).not.toContain(messages.account.examsTitle);
    expect(html).not.toContain(messages.account.settings);
    expect(html).not.toContain(messages.account.theme);
    expect(html).not.toContain(messages.account.furigana);
    expect(html).not.toContain('role="switch"');
    expect(html.match(/<section\b/g)).toHaveLength(1);
  });

  it("keeps all account features and settings visible when signed in", () => {
    const html = renderAccount(
      locale,
      messages,
      {
        kind: "signedIn",
        name: "learner@example.com",
        admin: true,
        entitlements: [],
        hasBillingCustomer: false,
        reminder: { enabled: true, hour: 20 },
      },
      "jlpt",
    );
    expect(html).toContain(messages.account.signedInTitle);
    expect(html).toContain("learner@example.com");
    expect(html).toContain(messages.account.adminConsole);
    expect(html).toContain(messages.account.signOut);
    expect(html).toContain(messages.account.membership.title);
    expect(html).toContain(messages.account.examsTitle);
    expect(html).toContain(messages.reminder.account.title);
    expect(html).toContain(messages.account.settings);
    expect(html).toContain(messages.account.theme);
    expect(html).toContain(messages.account.furigana);
    expect(html).toContain(messages.themeSwitcher.zen.name);
    expect(html).toContain(messages.themeSwitcher.pop.name);
    expect(html).toContain(messages.themeSwitcher.arcade.name);
    expect(html).toContain('role="switch"');
  });

  it("leaves the dedicated login card unchanged with its subtitle", () => {
    const intl: ComponentProps<typeof NextIntlClientProvider> = {
      locale,
      messages,
      timeZone: "Asia/Tokyo",
      children: createElement(LoginCard, {
        auth: { kind: "signedOut", providers: ["google", "x"], embeddedBrowser: false },
        redirectTo: `/${locale}/account`,
      }),
    };
    const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl)).replaceAll("&#x27;", "'");
    expect(html).toContain(messages.account.loginTitle);
    expect(html).toContain(messages.account.loginBody);
  });
});
