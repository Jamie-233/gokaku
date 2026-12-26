import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser, type FakeBrowser } from "../../tests/fixtures/browser";

vi.mock("@/practice/claimedUpload", () => ({ uploadClaimedRecords: async () => undefined }));

vi.mock("react", () => ({
  useEffect: (run: () => void) => run(),
  useLayoutEffect: (run: () => void) => run(),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

let browser: FakeBrowser;
const reload = vi.fn();

beforeEach(async () => {
  browser = fakeBrowser();
  reload.mockReset();
  Object.assign(window, { location: { reload } });
  vi.resetModules();
  browser.signIn("user-a");
  (await import("./LocalRecordsWatch")).LocalRecordsWatch();
});

afterEach(() => vi.unstubAllGlobals());

describe("an account changed in another tab", () => {
  it("leaves the page alone while the account stays the same", () => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new StorageEvent("storage"));
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(["user-b", null])("reloads the page once it is visible when the account becomes %s", (userId) => {
    browser.document.visibilityState = "hidden";
    browser.signIn(userId);
    window.dispatchEvent(new StorageEvent("storage"));
    expect(reload).not.toHaveBeenCalled();
    browser.document.visibilityState = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("tells other open tabs by saving which account is in use", () => {
    expect(browser.store.get("gokaku:records-owner:v1")).toBe("user:user-a");
  });
});
