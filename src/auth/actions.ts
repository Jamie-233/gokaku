"use server";

import type { AuthError } from "@supabase/supabase-js";
import { createSupabaseServer } from "./server";
import { parseCode, parseEmail } from "./input";
import { parseProvider, resolveOAuthCallbackUrl } from "./oauth";
import { headers } from "next/headers";
import { isLanguageCode } from "@/i18n/languages";
import { recordSignIn } from "@/server/attribution";
import { retireDiagnosticFinish } from "@/server/diagnosticFinish";
import { reserveSignInRequest, returnSignInRequest } from "@/server/signInRequests";

export type AuthResult =
  | { ok: true }
  | { ok: false; error: "unavailable" | "invalidEmail" | "invalidCode" | "rateLimited" | "failed" }
  | { ok: false; error: "tooManyRequests"; retryMinutes: number };

function sendFailure(error: AuthError): AuthResult {
  if (error.status === 429) return { ok: false, error: "rateLimited" };
  console.error(`sign-in code request failed: ${error.code ?? "unknown"} (${error.status ?? "no status"})`);
  return { ok: false, error: "failed" };
}

export async function sendCode(rawEmail: unknown): Promise<AuthResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "invalidEmail" };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, error: "unavailable" };
  const reservation = await reserveSignInRequest("send", email);
  if (!reservation.allowed) return { ok: false, error: "tooManyRequests", retryMinutes: reservation.retryMinutes };
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (!error) return { ok: true };
  await returnSignInRequest(reservation.returnable);
  return sendFailure(error);
}

export async function verifyCode(rawEmail: unknown, rawCode: unknown, rawLocale: unknown): Promise<AuthResult> {
  const email = parseEmail(rawEmail);
  if (!email) return { ok: false, error: "invalidEmail" };
  const code = parseCode(rawCode);
  if (!code) return { ok: false, error: "invalidCode" };
  const supabase = await createSupabaseServer();
  if (!supabase) return { ok: false, error: "unavailable" };
  const reservation = await reserveSignInRequest("verify", email);
  if (!reservation.allowed) return { ok: false, error: "tooManyRequests", retryMinutes: reservation.retryMinutes };
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error?.status === 429) return { ok: false, error: "rateLimited" };
  if (error) return { ok: false, error: "invalidCode" };
  if (data.user) await recordSignIn(data.user, "email", typeof rawLocale === "string" && isLanguageCode(rawLocale) ? rawLocale : null);
  return { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServer();
  await retireDiagnosticFinish();
  await supabase?.auth.signOut();
}

export type OAuthStart = { ok: true; url: string } | { ok: false; error: "unavailable" | "failed" };

export async function startOAuth(rawProvider: unknown, rawNext: unknown): Promise<OAuthStart> {
  const provider = parseProvider(rawProvider);
  const supabase = await createSupabaseServer();
  if (!provider || !supabase) return { ok: false, error: "unavailable" };
  const requestHeaders = await headers();
  const callbackUrl = resolveOAuthCallbackUrl(requestHeaders, rawNext);
  if (!callbackUrl) {
    console.error(`oauth start failed: ${provider} invalid callback origin`);
    return { ok: false, error: "failed" };
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    console.error(`oauth start failed: ${provider} ${error?.code ?? "no url"}`);
    return { ok: false, error: "failed" };
  }
  return { ok: true, url: data.url };
}
