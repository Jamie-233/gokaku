import { describe, expect, it } from "vitest";
import {
  availableActions,
  canTransition,
  isEmailAddress,
  isOverdueUnconfirmed,
  isPlatformForKind,
  isTimeFormat,
  jstDateAndTimeToUtcIso,
  jstWeekday,
  utcIsoToJstParts,
  validateTaskCompliance,
} from "./model";

describe("JST time helpers", () => {
  it("validates HH:MM time format", () => {
    expect(isTimeFormat("00:00")).toBe(true);
    expect(isTimeFormat("09:30")).toBe(true);
    expect(isTimeFormat("23:59")).toBe(true);
    expect(isTimeFormat("24:00")).toBe(false);
    expect(isTimeFormat("9:30")).toBe(false);
    expect(isTimeFormat("12:60")).toBe(false);
  });

  it("converts JST date and time to UTC ISO and back", () => {
    const utc = jstDateAndTimeToUtcIso("2026-12-08", "12:00");
    expect(utc).toBe("2026-12-08T03:00:00.000Z");
    expect(utcIsoToJstParts(utc)).toEqual({ date: "2026-12-08", time: "12:00" });

    const earlyMorning = jstDateAndTimeToUtcIso("2026-12-08", "00:15");
    expect(earlyMorning).toBe("2026-12-07T15:15:00.000Z");
    expect(utcIsoToJstParts(earlyMorning)).toEqual({ date: "2026-12-08", time: "00:15" });
  });

  it("computes JST weekday (0=Sunday..6=Saturday)", () => {
    expect(jstWeekday("2026-12-06")).toBe(0);
    expect(jstWeekday("2026-12-07")).toBe(1);
    expect(jstWeekday("2026-12-09")).toBe(3);
    expect(jstWeekday("2026-12-12")).toBe(6);
  });
});

describe("validateTaskCompliance", () => {
  it("passes clean daily_question blocks", () => {
    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["x", "xiaohongshu"],
      payload: {
        blocks: [
          { platform: "x", label: "Post 1", phase: "post", text: "JLPT N3 question. Reply A-D." },
          { platform: "x", label: "Reply", phase: "answer", text: "Answer: A) 読む https://gokaku.me/jlpt/n3/practice/voc" },
          { platform: "xiaohongshu", label: "标题", phase: "post", text: "N3 这道题90%的人选错" },
          { platform: "xiaohongshu", label: "正文", phase: "post", text: "每天一题，主页简介有网址" },
        ],
      },
    });
    expect(issues).toEqual([]);
  });

  it("flags X posts over 280 weighted chars", () => {
    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["x"],
      payload: {
        blocks: [{ platform: "x", label: "Post 1", phase: "post", text: "あ".repeat(141) }],
      },
    });
    expect(issues).toEqual([
      {
        platform: "x",
        severity: "error",
        messageKey: "xTooLong",
        params: { count: 282, limit: 280, label: "Post 1" },
      },
    ]);
  });

  it("flags Xiaohongshu title over 20 chars and external links", () => {
    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["xiaohongshu"],
      payload: {
        blocks: [
          { platform: "xiaohongshu", label: "标题", phase: "post", text: "这是一条明显超过二十个字符限制的小红书标题内容" },
          { platform: "xiaohongshu", label: "正文", phase: "post", text: "访问 https://gokaku.me 刷题" },
        ],
      },
    });
    expect(issues).toEqual([
      {
        platform: "xiaohongshu",
        severity: "error",
        messageKey: "xhsTitleTooLong",
        params: { count: 23, limit: 20 },
      },
      {
        platform: "xiaohongshu",
        severity: "error",
        messageKey: "xhsExternalLink",
        params: { label: "正文" },
      },
    ]);
  });

  it("warns when post-phase block leaks an answer", () => {
    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["x", "instagram"],
      payload: {
        blocks: [
          { platform: "x", label: "Post 1", phase: "post", text: "Question... Answer: B" },
          { platform: "instagram", label: "Caption", phase: "post", text: "正解：A" },
          { platform: "x", label: "Reply", phase: "answer", text: "Answer: B" },
        ],
      },
    });
    expect(issues).toEqual([
      { platform: "x", severity: "warning", messageKey: "postAnswerLeak", params: { label: "Post 1" } },
      { platform: "instagram", severity: "warning", messageKey: "postAnswerLeak", params: { label: "Caption" } },
    ]);
  });

  it("ignores blocks for disabled platforms", () => {
    const issues = validateTaskCompliance({
      kind: "daily_question",
      platforms: ["instagram"],
      payload: {
        blocks: [{ platform: "xiaohongshu", label: "正文", phase: "post", text: "gokaku.me" }],
      },
    });
    expect(issues).toEqual([]);
  });
});

describe("isOverdueUnconfirmed", () => {
  it("returns true only for pending_review tasks past scheduledAt", () => {
    const now = new Date("2026-12-08T03:00:00.000Z");
    expect(isOverdueUnconfirmed({ status: "pending_review", scheduledAt: "2026-12-08T03:00:00.000Z" }, now)).toBe(true);
    expect(isOverdueUnconfirmed({ status: "pending_review", scheduledAt: "2026-12-08T02:59:59.000Z" }, now)).toBe(true);
    expect(isOverdueUnconfirmed({ status: "pending_review", scheduledAt: "2026-12-08T03:00:01.000Z" }, now)).toBe(false);
    expect(isOverdueUnconfirmed({ status: "approved", scheduledAt: "2026-12-08T02:00:00.000Z" }, now)).toBe(false);
    expect(isOverdueUnconfirmed({ status: "published", scheduledAt: "2026-12-08T02:00:00.000Z" }, now)).toBe(false);
  });
});

describe("status transitions", () => {
  it("allows only the transitions in the table", () => {
    expect(availableActions("pending_review")).toEqual(["approve", "mark_published", "skip"]);
    expect(availableActions("approved")).toEqual(["mark_published", "skip", "reopen"]);
    expect(availableActions("published")).toEqual(["reopen"]);
    expect(availableActions("skipped")).toEqual(["reopen"]);
  });

  it("rejects approving a task that is not pending review", () => {
    expect(canTransition("pending_review", "approve")).toBe(true);
    expect(canTransition("approved", "approve")).toBe(false);
    expect(canTransition("published", "approve")).toBe(false);
    expect(canTransition("skipped", "mark_published")).toBe(false);
    expect(canTransition("pending_review", "reopen")).toBe(false);
  });
});

describe("input validation", () => {
  it("accepts plain email addresses only", () => {
    expect(isEmailAddress("owner@gokaku.me")).toBe(true);
    expect(isEmailAddress("owner@gokaku")).toBe(false);
    expect(isEmailAddress("owner gokaku.me")).toBe(false);
    expect(isEmailAddress("a@b.c, d@e.f")).toBe(false);
  });

  it("accepts only the platforms registered for the task kind", () => {
    expect(isPlatformForKind("daily_question", "xiaohongshu")).toBe(true);
    expect(isPlatformForKind("daily_question", "gsc")).toBe(false);
    expect(isPlatformForKind("seo_index_check", "bing")).toBe(true);
    expect(isPlatformForKind("ai_mention_check", "facebook")).toBe(false);
  });
});
