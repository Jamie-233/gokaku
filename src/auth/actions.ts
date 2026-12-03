"use server";

import { createSupabaseServer } from "./server";
import { parseCode, parseEmail } from "./input";

export type AuthResult = { ok: true } | { ok: false; error: "unavailable" | "invalidEmail" | "invalidCode" | "failed" };

export async function sendCode(rawEmail: unknown): Promise<AuthResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "invalidEmail" };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, error: "unavailable" };
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  return error ? { ok: false, error: "failed" } : { ok: true };
}

export async function verifyCode(rawEmail: unknown, rawCode: unknown): Promise<AuthResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "invalidEmail" };
  const code = parseCode(rawCode);
  if (!code) return { ok: false, error: "invalidCode" };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, error: "unavailable" };
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  return error ? { ok: false, error: "invalidCode" } : { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServer();
  await supabase?.auth.signOut();
}
