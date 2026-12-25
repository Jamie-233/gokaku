import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/zh.json";
import type { ActiveEntitlement } from "@/admin/view";
import { AccessConfirmation, AccessNotice, UserAccessList, type AccessNoticeContent } from "./UserAccessList";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/admin/accessActions", () => ({ endEntitlement: vi.fn(), restoreEntitlement: vi.fn() }));

const copy = messages.admin.users.endAccess;

const purchase: ActiveEntitlement = { id: "e1", scope: "exam:jlpt", source: "purchase", expiresAt: "2027-07-31T14:59:59+00:00" };
const subscription: ActiveEntitlement = { id: "e2", scope: "exam:toeic", source: "subscription", expiresAt: "2027-01-05T00:00:00+00:00" };
const manual: ActiveEntitlement = { id: "e3", scope: "all", source: "manual", expiresAt: null };

const access = { account: "buyer@example.com", scope: "exam:jlpt", expiresAt: "2027-07-31T14:59:59+00:00" };

function render(children: ReactElement): string {
  const intl: ComponentProps<typeof NextIntlClientProvider> = { locale: "zh", messages, timeZone: "Asia/Tokyo", children };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

function confirmation(props: Partial<ComponentProps<typeof AccessConfirmation>> = {}): string {
  return render(
    createElement(AccessConfirmation, { action: "end", access, pending: false, refusal: null, onConfirm: () => {}, onCancel: () => {}, ...props }),
  );
}

function notice(content: AccessNoticeContent): string {
  return render(createElement(AccessNotice, { notice: content, pending: false, restoring: false, onRestore: () => {} }));
}

describe("UserAccessList", () => {
  it("shows the scope, end date and kind of every active entitlement", () => {
    const html = render(createElement(UserAccessList, { accounts: [{ id: "u1", label: "buyer@example.com", entitlements: [purchase, subscription, manual] }] }));
    for (const text of ["buyer@example.com", "exam:jlpt", "2027-07-31 23:59", "exam:toeic", "2027-01-05 09:00", copy.permanent]) {
      expect(html).toContain(text);
    }
    for (const source of Object.values(copy.source)) expect(html).toContain(source);
    expect(html).not.toContain(copy.end.title);
  });

  it("says when nobody on the page has access", () => {
    expect(render(createElement(UserAccessList, { accounts: [] }))).toContain(copy.empty);
  });
});

describe("AccessConfirmation", () => {
  it("names the account, scope and current end date before ending", () => {
    const html = confirmation();
    for (const text of ["buyer@example.com", "exam:jlpt", copy.end.date, "2027-07-31 23:59", copy.end.note, copy.end.confirm, copy.cancel]) {
      expect(html).toContain(text);
    }
    expect(confirmation({ access: { ...access, expiresAt: null } })).toContain(copy.permanent);
  });

  it("names the date that restoring puts back", () => {
    const html = confirmation({ action: "restore" });
    for (const text of ["buyer@example.com", "exam:jlpt", copy.restore.date, "2027-07-31 23:59", copy.restore.note, copy.restore.confirm]) {
      expect(html).toContain(text);
    }
  });

  it("asks to cancel a subscription in Stripe first", () => {
    expect(confirmation({ subscription: true })).toContain(copy.end.subscriptionNote);
    expect(confirmation()).not.toContain(copy.end.subscriptionNote);
  });

  it("explains why a change was refused", () => {
    expect(confirmation({ refusal: { ok: false, reason: "subscriptionLive" } })).toContain(copy.failure.subscriptionLive);
  });

  it.each([
    ["2027-12-31T14:59:59+00:00", "2027-12-31 23:59"],
    [null, copy.permanent],
  ])("shows the new end date when it changed to %s", (expiresAt, date) => {
    expect(confirmation({ refusal: { ok: false, reason: "changed", expiresAt } })).toContain(copy.failure.changed.replace("{date}", date));
  });
});

describe("AccessNotice", () => {
  it("shows the previous end date after ending and offers to restore it", () => {
    const html = notice({ action: "end", ...access, restoreToken: "sealed" });
    expect(html).toContain(copy.end.done.replace("{account}", access.account).replace("{scope}", access.scope).replace("{date}", "2027-07-31 23:59"));
    expect(html).toContain(copy.restore.open);
    expect(notice({ action: "end", ...access, expiresAt: null, restoreToken: "sealed" })).toContain(copy.permanent);
  });

  it("shows the end date after restoring and offers nothing more", () => {
    const html = notice({ action: "restore", ...access });
    expect(html).toContain(copy.restore.done.replace("{account}", access.account).replace("{scope}", access.scope).replace("{date}", "2027-07-31 23:59"));
    expect(html).not.toContain("<button");
  });
});
