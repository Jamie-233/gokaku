import { describe, expect, it } from "vitest";
import { readSupabaseConfig } from "./config";

describe("readSupabaseConfig", () => {
  it("returns the URL and anon key when both are set", () => {
    expect(
      readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" }),
    ).toEqual({ url: "https://ref.supabase.co", anonKey: "anon" });
  });

  it("is null when either value is missing or empty", () => {
    expect(readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co" })).toBeNull();
    expect(readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" })).toBeNull();
  });
});
