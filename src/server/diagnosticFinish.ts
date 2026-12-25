import { cookies } from "next/headers";
import { after } from "next/server";
import {
  decodeDiagnosticFinish,
  DIAGNOSTIC_FINISH_COOKIE,
  FINISHES_PER_DAY,
  FINISHES_PER_NETWORK_GROUP,
  networkGroup,
  type DiagnosticFinish,
} from "@/analytics/diagnosticFinish";
import { createServiceClient } from "./admin";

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
  const service = createServiceClient();
  if (!service) return false;
  const [profile, marker] = await Promise.all([
    service.from("profiles").select("role, is_test").eq("user_id", userId).maybeSingle(),
    service.from("account_diagnostics").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);
  const error = profile.error ?? marker.error;
  if (error) console.error(`diagnostic account lookup failed: ${error.code || "unknown"}`);
  return !error && !marker.data && profile.data?.role !== "admin" && !profile.data?.is_test;
}

export async function saveAccountDiagnostic(userId: string, finish: DiagnosticFinish): Promise<void> {
  try {
    const service = createServiceClient();
    if (!service) return;
    const { error } = await service
      .from("account_diagnostics")
      .upsert(
        { user_id: userId, finished_on: finish.finishedOn, campaign: finish.campaign, locale: finish.locale },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    if (error) console.error(`diagnostic account link failed: ${error.code || "unknown"}`);
  } catch {
    console.error("diagnostic account link failed: no response");
  }
}

export async function linkFinishedDiagnostic(userId: string): Promise<void> {
  try {
    const finish = await readDiagnosticFinish();
    if (finish) after(() => saveAccountDiagnostic(userId, finish));
  } catch {
    console.error("diagnostic account link failed: not started");
  }
}
