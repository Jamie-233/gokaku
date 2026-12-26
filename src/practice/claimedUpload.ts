import { syncSrs } from "@/study/useStudySrs";
import { takeClaimedOwner } from "./localRecords";
import { uploadLocalProgress } from "./progressUpload";
import { syncPlan } from "./usePlanSync";

export async function uploadClaimedRecords(): Promise<void> {
  const owner = takeClaimedOwner();
  if (!owner) return;
  await Promise.all([uploadLocalProgress(owner), syncPlan(owner), syncSrs("vocab", owner), syncSrs("grammar", owner)]);
}
