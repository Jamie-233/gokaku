import {
  DEFAULT_PRACTICE_MIX_CONFIG,
  normalizePracticeMixConfig,
  type PracticeMixConfig,
} from "@/practice/mixMode";
import { createServiceClient } from "./admin";

const PRACTICE_MIX_KEY = "practice_mix";

export async function loadPracticeMixConfig(): Promise<PracticeMixConfig> {
  const service = createServiceClient();
  if (!service) return DEFAULT_PRACTICE_MIX_CONFIG;
  const { data, error } = await service
    .from("app_settings")
    .select("value")
    .eq("key", PRACTICE_MIX_KEY)
    .maybeSingle();
  if (error || !data) return DEFAULT_PRACTICE_MIX_CONFIG;
  return normalizePracticeMixConfig(data.value);
}

export async function savePracticeMixConfig(
  raw: PracticeMixConfig,
): Promise<{ ok: true; config: PracticeMixConfig } | { ok: false; reason: "unavailable" | "failed" }> {
  const service = createServiceClient();
  if (!service) return { ok: false, reason: "unavailable" };
  const config = normalizePracticeMixConfig(raw);
  const { error } = await service
    .from("app_settings")
    .upsert({ key: PRACTICE_MIX_KEY, value: config }, { onConflict: "key" });
  if (error) return { ok: false, reason: "failed" };
  return { ok: true, config };
}
