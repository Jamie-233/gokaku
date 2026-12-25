import { createHmac, hkdfSync } from "node:crypto";
import { headers } from "next/headers";
import { supabaseServiceConfig } from "@/auth/config";
import { SIGN_IN_LIMITS, SIGN_IN_WINDOW_SECONDS, type SignInAction } from "@/auth/signInLimits";
import { createServiceClient } from "./admin";
import { visitorNetwork } from "./visitorAddress";

const VISITOR_ADDRESS_HEADER = "x-vercel-forwarded-for";
const COUNTER_TIMEOUT_MS = 2000;

export type ReturnableCounts = Record<string, string>;
export type SignInReservation = { allowed: true; returnable: ReturnableCounts } | { allowed: false; retryMinutes: number };

type Counter = { subject: string; limit: number; returnable: boolean };

function countersFor(action: SignInAction, email: string, network: string | null): Counter[] {
  const { perEmailAndAddress, perEmail, perAddress } = SIGN_IN_LIMITS[action];
  const returnable = network !== null;
  const counters = [
    { subject: `${action} email-address ${email} ${network ?? "unknown"}`, limit: perEmailAndAddress, returnable },
    { subject: `${action} email ${email}`, limit: perEmail, returnable },
  ];
  if (network) counters.push({ subject: `${action} address ${network}`, limit: perAddress, returnable: false });
  return counters;
}

function hashSubject(subject: string, secret: string): string {
  const key = Buffer.from(hkdfSync("sha256", secret, "", "gokaku-sign-in-requests", 32));
  return createHmac("sha256", key).update(subject).digest("hex");
}

function allowUncounted(reason: string): SignInReservation {
  console.error(`sign-in request count unavailable: ${reason}`);
  return { allowed: true, returnable: {} };
}

export async function reserveSignInRequest(action: SignInAction, email: string): Promise<SignInReservation> {
  const network = visitorNetwork((await headers()).get(VISITOR_ADDRESS_HEADER));
  try {
    const config = supabaseServiceConfig();
    const service = createServiceClient();
    if (!config || !service) return allowUncounted("not configured");

    const counters = countersFor(action, email, network).map(({ subject, ...counter }) => ({
      ...counter,
      key: hashSubject(subject, config.serviceRoleKey),
    }));
    const { data, error } = await service
      .rpc("reserve_sign_in_request", {
        p_keys: counters.map(({ key }) => key),
        p_limits: counters.map(({ limit }) => limit),
        p_window_seconds: SIGN_IN_WINDOW_SECONDS,
      })
      .abortSignal(AbortSignal.timeout(COUNTER_TIMEOUT_MS));
    if (error) return allowUncounted(error.code || "no response");

    const result = data as { status?: string; retry_after?: number; windows?: Record<string, string> } | null;
    if (result?.status === "limited" && typeof result.retry_after === "number") {
      return { allowed: false, retryMinutes: Math.ceil(result.retry_after / 60) };
    }
    if (result?.status !== "ok" || !result.windows) return allowUncounted("unexpected answer");
    const windows = result.windows;
    return {
      allowed: true,
      returnable: Object.fromEntries(counters.filter(({ returnable }) => returnable).map(({ key }) => [key, windows[key]])),
    };
  } catch {
    return allowUncounted("no response");
  }
}

export async function returnSignInRequest(counts: ReturnableCounts): Promise<void> {
  if (Object.keys(counts).length === 0) return;
  try {
    const service = createServiceClient();
    if (!service) return;
    const { error } = await service
      .rpc("return_sign_in_request", { p_windows: counts })
      .abortSignal(AbortSignal.timeout(COUNTER_TIMEOUT_MS));
    if (error) console.error(`sign-in request count not returned: ${error.code || "no response"}`);
  } catch {
    console.error("sign-in request count not returned: no response");
  }
}
