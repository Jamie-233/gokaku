import { createHmac, hkdfSync } from "node:crypto";
import { headers } from "next/headers";
import { supabaseServiceConfig } from "@/auth/config";
import { SIGN_IN_LIMITS, SIGN_IN_WINDOW_SECONDS, type SignInAction } from "@/auth/signInLimits";
import { createServiceClient } from "./admin";

const VISITOR_ADDRESS_HEADER = "x-vercel-forwarded-for";
const COUNTER_TIMEOUT_MS = 2000;

export type SignInReservation = { allowed: true } | { allowed: false; retryMinutes: number };

function hashingKey(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "", "gokaku-sign-in-requests", 32));
}

function allowUncounted(reason: string): SignInReservation {
  console.error(`sign-in request count unavailable: ${reason}`);
  return { allowed: true };
}

export async function reserveSignInRequest(action: SignInAction, email: string): Promise<SignInReservation> {
  const address = (await headers()).get(VISITOR_ADDRESS_HEADER)?.trim();
  try {
    const config = supabaseServiceConfig();
    const service = createServiceClient();
    if (!config || !service) return allowUncounted("not configured");

    const key = hashingKey(config.serviceRoleKey);
    const { perEmail, perAddress } = SIGN_IN_LIMITS[action];
    const counters = [{ subject: `email:${email}`, limit: perEmail }];
    if (address) counters.push({ subject: `address:${address}`, limit: perAddress });

    const { data, error } = await service
      .rpc("reserve_sign_in_request", {
        p_keys: counters.map(({ subject }) => createHmac("sha256", key).update(`${action}:${subject}`).digest("hex")),
        p_limits: counters.map(({ limit }) => limit),
        p_window_seconds: SIGN_IN_WINDOW_SECONDS,
      })
      .abortSignal(AbortSignal.timeout(COUNTER_TIMEOUT_MS));
    if (error) return allowUncounted(error.code || "no response");

    const result = data as { status?: string; retry_after?: number } | null;
    if (result?.status === "ok") return { allowed: true };
    if (result?.status === "limited" && typeof result.retry_after === "number") {
      return { allowed: false, retryMinutes: Math.ceil(result.retry_after / 60) };
    }
    return allowUncounted("unexpected answer");
  } catch {
    return allowUncounted("no response");
  }
}
