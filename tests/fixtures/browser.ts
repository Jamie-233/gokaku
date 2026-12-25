import { createChunks, stringToBase64URL } from "@supabase/ssr";
import { vi } from "vitest";

export function sessionCookie(userId: string, name = "Nguyễn Ân"): string {
  const encode = (value: unknown) => stringToBase64URL(JSON.stringify(value));
  const session = {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, role: "authenticated" })}.signature`,
    refresh_token: "refresh",
    user: { id: userId, user_metadata: { name } },
  };
  return createChunks("sb-testproject-auth-token", `base64-${encode(session)}`)
    .map((chunk) => `${chunk.name}=${chunk.value}`)
    .join("; ");
}

class FakeStorageEvent extends Event {
  key: string | null = null;
}

export function fakeBrowser(store = new Map<string, string>()) {
  const document = Object.assign(new EventTarget(), { cookie: "", visibilityState: "visible" });
  const browser = {
    store,
    document,
    blocked: false,
    capacity: Number.POSITIVE_INFINITY,
    refuses: (key: string): boolean => key === "",
    signIn(userId: string | null) {
      document.cookie = userId === null ? "gk_ft=direct" : `gk_ft=direct; ${sessionCookie(userId)}`;
    },
  };
  const usedWithout = (skipped: string) =>
    [...store].reduce((sum, [key, value]) => (key === skipped ? sum : sum + key.length + value.length), 0);
  const localStorage = {
    get length() {
      return store.size;
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem(key: string, value: string) {
      if (browser.refuses(key) || usedWithout(key) + key.length + value.length > browser.capacity) throw new Error("quota");
      store.set(key, value);
    },
    removeItem: (key: string) => void store.delete(key),
  };
  const window = Object.defineProperty(new EventTarget(), "localStorage", {
    get() {
      if (browser.blocked) throw new Error("blocked");
      return localStorage;
    },
  });
  browser.signIn(null);
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", window);
  vi.stubGlobal("StorageEvent", FakeStorageEvent);
  return browser;
}

export type FakeBrowser = ReturnType<typeof fakeBrowser>;
