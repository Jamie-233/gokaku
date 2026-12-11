import { captureServerEvent, type EventProperties } from "@/analytics/posthog";
import { createServiceClient } from "./admin";

export async function captureUserEvent(event: string, userId: string, properties: EventProperties = {}): Promise<boolean> {
  const service = createServiceClient();
  if (service) {
    const { data } = await service.from("profiles").select("role").eq("user_id", userId).maybeSingle();
    if (data?.role === "admin") return false;
  }
  return captureServerEvent(event, userId, properties);
}
