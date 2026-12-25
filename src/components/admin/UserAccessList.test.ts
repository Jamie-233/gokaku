import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/zh.json";
import { EndConfirmation, UserAccessList, type AccessEntry } from "./UserAccessList";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/admin/accessActions", () => ({ endEntitlement: vi.fn() }));

const copy = messages.admin.users.endAccess;

const purchase: AccessEntry = { id: "e1", scope: "exam:jlpt", source: "purchase", endsAt: "2027-07-31 23:59" };
const subscription: AccessEntry = { id: "e2", scope: "exam:toeic", source: "subscription", endsAt: "2027-01-05 09:00" };
const manual: AccessEntry = { id: "e3", scope: "all", source: "manual", endsAt: null };

function render(children: ReactElement): string {
  const intl: ComponentProps<typeof NextIntlClientProvider> = { locale: "zh", messages, timeZone: "Asia/Tokyo", children };
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl));
}

function confirmation(entry: AccessEntry, failure: ComponentProps<typeof EndConfirmation>["failure"] = null): string {
  return render(
    createElement(EndConfirmation, { account: "buyer@example.com", entry, pending: false, failure, onConfirm: () => {}, onCancel: () => {} }),
  );
}

describe("UserAccessList", () => {
  it("shows the scope, end date and kind of every active entitlement", () => {
    const html = render(createElement(UserAccessList, { accounts: [{ id: "u1", label: "buyer@example.com", entitlements: [purchase, subscription, manual] }] }));
    for (const text of ["buyer@example.com", "exam:jlpt", "2027-07-31 23:59", "exam:toeic", "2027-01-05 09:00", copy.permanent]) {
      expect(html).toContain(text);
    }
    for (const source of Object.values(copy.source)) expect(html).toContain(source);
    expect(html).not.toContain(copy.confirmTitle);
  });

  it("says when nobody on the page has access", () => {
    expect(render(createElement(UserAccessList, { accounts: [] }))).toContain(copy.empty);
  });
});

describe("EndConfirmation", () => {
  it("names the account, scope and current end date before ending", () => {
    const html = confirmation(purchase);
    for (const text of ["buyer@example.com", "exam:jlpt", "2027-07-31 23:59", copy.confirmNote, copy.confirm, copy.cancel]) {
      expect(html).toContain(text);
    }
    expect(confirmation(manual)).toContain(copy.permanent);
  });

  it("asks to cancel a subscription in Stripe first", () => {
    expect(confirmation(subscription)).toContain(copy.subscriptionNote);
    expect(confirmation(purchase)).not.toContain(copy.subscriptionNote);
  });

  it("explains why ending was refused", () => {
    expect(confirmation(subscription, "subscriptionLive")).toContain(copy.failure.subscriptionLive);
  });
});
