import { cookies } from "next/headers";
import {
  claimTokenDigest,
  decodeDiagnosticFinish,
  DIAGNOSTIC_FINISH_COOKIE,
  encodeDiagnosticFinish,
  FINISHES_PER_DAY,
  FINISHES_PER_NETWORK_GROUP,
  networkGroup,
  type DiagnosticFinish,
} from "@/analytics/diagnosticFinish";
import { createServiceClient } from "./admin";

export type ClaimDiagnosticOutcome = "claimed" | "alreadyClaimed" | "retry";

export async function readDiagnosticFinish(): Promise<DiagnosticFinish | null> {
  return decodeDiagnosticFinish((await cookies()).get(DIAGNOSTIC_FINISH_COOKIE)?.value, new Date());
}

export async function countDiagnosticFinish(finish: DiagnosticFinish, address: string | null): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { data, error } = await service.rpc("count_diagnostic_finish", {
    p_finished_on: finish.finishedOn,
    p_campaign: finish.campaign,
    p_locale: finish.locale,
    p_network_group: networkGroup(address, finish.finishedOn),
    p_group_limit: FINISHES_PER_NETWORK_GROUP,
    p_day_limit: FINISHES_PER_DAY,
  });
  if (error) console.error(`diagnostic finish count failed: ${error.code || "unknown"}`);
  return data === true;
}

export async function isCountableAccount(userId: string): Promise<boolean> {
  try {
    const service = createServiceClient();
    if (!service) return false;
    const [profile, marker] = await Promise.all([
      service.from("profiles").select("role, is_test").eq("user_id", userId).maybeSingle(),
      service.from("account_diagnostics").select("user_id").eq("user_id", userId).maybeSingle(),
    ]);
    const error = profile.error ?? marker.error;
    if (error) console.error(`diagnostic account lookup failed: ${error.code || "unknown"}`);
    return !error && !marker.data && profile.data?.role !== "admin" && profile.data?.is_test !== true;
  } catch {
    console.error("diagnostic account lookup failed: no response");
    return false;
  }
}

export async function claimAccountDiagnostic(userId: string, finish: DiagnosticFinish): Promise<ClaimDiagnosticOutcome> {
  if (!finish.claim) return "alreadyClaimed";
  try {
    const service = createServiceClient();
    if (!service) return "retry";
    const { data, error } = await service.rpc("claim_diagnostic_finish", {
      p_user_id: userId,
      p_claim_hash: claimTokenDigest(finish.claim),
      p_finished_on: finish.finishedOn,
      p_campaign: finish.campaign,
      p_locale: finish.locale,
    });
    if (error) {
      console.error(`diagnostic account link failed: ${error.code || "unknown"}`);
      return "retry";
    }
    if (data === true) return "claimed";
    if (data === false) return "alreadyClaimed";
    return "retry";
  } catch {
    console.error("diagnostic account link failed: no response");
    return "retry";
  }
}

export async function writeDiagnosticFinish(finish: DiagnosticFinish, secure = process.env.NODE_ENV === "production"): Promise<void> {
  (await cookies()).set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(finish), {
    expires: new Date(finish.expiresAt * 1000),
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
  });
}

export async function linkFinishedDiagnostic(userId: string, secure?: boolean): Promise<void> {
  try {
    const finish = await readDiagnosticFinish();
    if (!finish || finish.claimed || !finish.claim) return;
    if ((await claimAccountDiagnostic(userId, finish)) !== "retry") {
      await writeDiagnosticFinish({ ...finish, claimed: true, claim: null }, secure);
    }
  } catch {
    console.error("diagnostic account link failed: not started");
  }
}

async function consumeDiagnosticClaim(claim: string, finishedOn: string): Promise<void> {
  try {
    const service = createServiceClient();
    if (!service) return;
    const { error } = await service
      .from("diagnostic_finish_claims")
      .upsert({ claim_hash: claimTokenDigest(claim), finished_on: finishedOn }, { onConflict: "claim_hash", ignoreDuplicates: true });
    if (error) console.error(`diagnostic sign-out cleanup failed: ${error.code || "unknown"}`);
  } catch {
    console.error("diagnostic sign-out cleanup failed: no response");
  }
}

export async function retireDiagnosticFinish(): Promise<void> {
  try {
    const finish = await readDiagnosticFinish();
    if (!finish || finish.claimed) return;
    if (finish.claim) await consumeDiagnosticClaim(finish.claim, finish.finishedOn);
    await writeDiagnosticFinish({ ...finish, claimed: true, claim: null });
  } catch {
    console.error("diagnostic sign-out cleanup failed: not started");
  }
}
