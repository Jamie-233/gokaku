import { syncLocalProgress } from "@/server/practiceActions";
import { localSetting, settleLocalRecords } from "./localRecords";
import { buildLocalSyncEntries, buildSyncSignature, syncMarkerKey } from "./localSync";
import { readProgress } from "./useLearner";

const uploading = new Map<string, Promise<number>>();

async function uploadProgress(userId: string): Promise<number> {
  const entries = buildLocalSyncEntries(readProgress(userId));
  if (entries.length === 0) return 0;
  const marker = localSetting(syncMarkerKey(userId));
  const signature = buildSyncSignature(entries);
  if (marker.read() === signature) return 0;
  try {
    const { ok, synced } = await syncLocalProgress(entries, userId);
    if (!ok) return 0;
    marker.write(signature);
    return synced;
  } catch {
    return 0;
  }
}

export function uploadLocalProgress(userId: string): Promise<number> {
  settleLocalRecords();
  const running = uploading.get(userId);
  if (running) return running;
  const upload = uploadProgress(userId).finally(() => uploading.delete(userId));
  uploading.set(userId, upload);
  return upload;
}
