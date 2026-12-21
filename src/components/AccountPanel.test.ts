import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../messages/zh.json";
import type { ExamId } from "@/domain/exams";
import { AccountPanel, type ActiveEntitlementSummary } from "./AccountPanel";

const selection = vi.hoisted(() => ({ exam: null as ExamId | null }));

vi.mock("@/practice/useActiveExam", () => ({ useActiveExam: () => selection.exam }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/i18n/navigation", () => ({ Link: (props: Record<string, unknown>) => createElement("a", props) }));
vi.mock("@/auth/actions", () => ({}));
vi.mock("@/billing/actions", () => ({}));
vi.mock("@/server/reminderActions", () => ({}));

function account(exam: ExamId | null, hasBillingCustomer = false, entitlements: ActiveEntitlementSummary[] = []) {
  selection.exam = exam;
  const intl: ComponentProps<typeof NextIntlClientProvider> = {
    locale: "zh",
    messages,
    timeZone: "Asia/Tokyo",
    children: createElement(AccountPanel, {
      auth: { kind: "signedIn", name: "A", admin: false, hasBillingCustomer, entitlements, reminder: null },
    }),
  };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

describe("account membership", () => {
  it.each([null, "toeic"] as const)("keeps JLPT upsells off account pages for %s", (exam) => {
    const html = account(exam);
    expect(html).not.toContain('href="/pricing');
    expect(html).not.toContain(messages.account.membership.freeBody);
  });

  it("keeps existing entitlements and billing management available across exams", () => {
    const html = account("toeic", true, [{ scope: "exam:jlpt", expiresAt: null }]);
    expect(html).toContain(messages.account.membership.lifetime);
    expect(html).toContain(messages.account.membership.manageBilling);
    expect(html).not.toContain('href="/pricing');
  });

  it("keeps the plan link for paid exams", () => {
    expect(account("jlpt")).toContain('href="/pricing?exam=jlpt"');
  });
});
