import { syncLocalProgress } from "@/server/practiceActions";
import { localOwner, localSetting, settleLocalRecords } from "./localRecords";
import { buildLocalSyncEntries, buildSyncSignature, syncMarkerKey } from "./localSync";
import { readProgress } from "./useLearner";

const uploading = new Set<string>();

export async function uploadLocalProgress(userId: string): Promise<number> {
  settleLocalRecords();
  if (localOwner() !== userId || uploading.has(userId)) return 0;
  const entries = buildLocalSyncEntries(readProgress(userId));
  if (entries.length === 0) return 0;
  const marker = localSetting(syncMarkerKey(userId));
  const signature = buildSyncSignature(entries);
  if (marker.read() === signature) return 0;
  uploading.add(userId);
  try {
    const { ok, synced } = await syncLocalProgress(entries, userId);
    if (!ok) return 0;
    marker.write(signature);
    return synced;
  } catch {
    return 0;
  } finally {
    uploading.delete(userId);
  }
}
