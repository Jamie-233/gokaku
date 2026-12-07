import { describe, expect, it } from "vitest";
import type { ScheduledTask } from "@/schedule/model";
import { publishTaskToPlatforms } from "./publishers";

const task: ScheduledTask = {
  id: "task-1",
  kind: "daily_question",
  scheduledDate: "2026-12-08",
  scheduledAt: "2026-12-08T03:00:00.000Z",
  status: "approved",
  title: "Daily",
  platforms: ["x", "xiaohongshu", "youtube_shorts"],
  questionId: "N3-VOC-0001",
  payload: { blocks: [] },
  notes: "",
  publishedUrls: {},
  notifiedAt: null,
  approvedAt: "2026-12-08T01:00:00.000Z",
  publishedAt: null,
  createdAt: "2026-12-08T00:00:00.000Z",
  updatedAt: "2026-12-08T01:00:00.000Z",
};

describe("publishTaskToPlatforms", () => {
  it("returns manual_required for unconfigured API platforms and manual platforms", async () => {
    delete process.env.X_ACCESS_TOKEN;
    delete process.env.YOUTUBE_ACCESS_TOKEN;
    const results = await publishTaskToPlatforms(task);
    expect(results).toEqual({
      x: { ok: false, mode: "manual_required", reason: "api_not_configured" },
      xiaohongshu: { ok: false, mode: "manual_required", reason: "manual_platform" },
      youtube_shorts: { ok: false, mode: "manual_required", reason: "api_not_configured" },
    });
  });
});
