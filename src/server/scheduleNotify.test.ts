import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScheduledTask } from "@/schedule/model";
import { sendScheduleNotification } from "./scheduleNotify";

const sampleTask: ScheduledTask = {
  id: "task-123",
  kind: "daily_question",
  scheduledDate: "2026-12-08",
  scheduledAt: "2026-12-08T03:00:00.000Z",
  status: "pending_review",
  title: "每日一题 2026-12-08 · JLPT N3 · N3-VOC-0001",
  platforms: ["x", "xiaohongshu"],
  questionId: "N3-VOC-0001",
  payload: {
    level: "n3",
    blocks: [{ platform: "x", label: "Post 1", phase: "post", text: "JLPT N3 question preview" }],
  },
  notes: "",
  publishedUrls: {},
  notifiedAt: null,
  approvedAt: null,
  publishedAt: null,
  createdAt: "2026-12-08T00:00:00.000Z",
  updatedAt: "2026-12-08T00:00:00.000Z",
};

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe("sendScheduleNotification", () => {
  it("returns missing_api_key when RESEND_API_KEY is unset", async () => {
    delete process.env.RESEND_API_KEY;
    const result = await sendScheduleNotification(sampleTask, { notifyEmail: "admin@example.com" });
    expect(result).toEqual({ sent: false, reason: "missing_api_key" });
  });

  it("returns missing_recipient when no email is configured", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    delete process.env.ADMIN_NOTIFY_EMAIL;
    const result = await sendScheduleNotification(sampleTask, { notifyEmail: "" });
    expect(result).toEqual({ sent: false, reason: "missing_recipient" });
  });

  it("sends email via Resend API with JST time and review link", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM = "gokaku.me <noreply@gokaku.me>";
    process.env.NEXT_PUBLIC_SITE_URL = "https://gokaku.me";
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));

    const result = await sendScheduleNotification(sampleTask, { notifyEmail: "owner@gokaku.me" }, "review_reminder", mockFetch);
    expect(result).toEqual({ sent: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(init?.body)) as { to: string[]; subject: string; text: string; html: string };
    expect(body.to).toEqual(["owner@gokaku.me"]);
    expect(body.text).toContain("2026-12-08 12:00 JST");
    expect(body.text).toContain("https://gokaku.me/admin/schedule?task=task-123");
    expect(body.html).toContain("https://gokaku.me/admin/schedule?task=task-123");
  });

  it("uses a check subject for monitoring tasks and a publish subject for daily questions", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    const subjectFor = async (task: ScheduledTask, mode: "review_reminder" | "publish_due") => {
      const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 200 }));
      await sendScheduleNotification(task, { notifyEmail: "owner@gokaku.me" }, mode, mockFetch);
      return (JSON.parse(String(mockFetch.mock.calls[0][1]?.body)) as { subject: string }).subject;
    };
    const seoTask: ScheduledTask = { ...sampleTask, kind: "seo_index_check", title: "每周 SEO 索引巡检 2026-12-07", questionId: null };

    expect(await subjectFor(sampleTask, "publish_due")).toContain("请完成发布");
    expect(await subjectFor(seoTask, "publish_due")).not.toContain("发布");
    expect(await subjectFor(seoTask, "publish_due")).toContain("巡检");
    expect(await subjectFor(seoTask, "review_reminder")).toContain("巡检");
  });
});
