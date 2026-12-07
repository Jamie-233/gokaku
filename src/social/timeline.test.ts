import { describe, expect, it } from "vitest";
import { ANSWER_SECONDS, COUNT_SECONDS, COUNTDOWN, GAP_SECONDS, HOOK_SECONDS, MAX_VIDEO_SECONDS, timelineSeconds, videoTimeline } from "./timeline.ts";

const FIXED_SECONDS = GAP_SECONDS + COUNTDOWN.length * COUNT_SECONDS + ANSWER_SECONDS;

const LONGEST_AUDIO = Math.round((MAX_VIDEO_SECONDS - FIXED_SECONDS) * 1000) / 1000;

describe("videoTimeline", () => {
  it("plays the hook and the listen frame for the whole audio, then the countdown and the answer", () => {
    const segments = videoTimeline(12.5);
    expect(segments?.map((segment) => segment.frame.kind)).toEqual(["hook", "listen", "countdown", "countdown", "countdown", "answer"]);
    expect(segments?.map((segment) => segment.seconds)).toEqual([
      HOOK_SECONDS,
      12.5 - HOOK_SECONDS + GAP_SECONDS,
      COUNT_SECONDS,
      COUNT_SECONDS,
      COUNT_SECONDS,
      ANSWER_SECONDS,
    ]);
    expect(timelineSeconds(segments ?? [])).toBeCloseTo(12.5 + FIXED_SECONDS, 3);
  });

  it("counts down from 3 to 1", () => {
    const counts = videoTimeline(10)?.flatMap((segment) => (segment.frame.kind === "countdown" ? [segment.frame.count] : []));
    expect(counts).toEqual([3, 2, 1]);
  });

  it(`keeps every video within ${MAX_VIDEO_SECONDS} seconds`, () => {
    expect(LONGEST_AUDIO).toBeGreaterThanOrEqual(13);
    expect(timelineSeconds(videoTimeline(LONGEST_AUDIO) ?? [])).toBe(MAX_VIDEO_SECONDS);
    expect(videoTimeline(LONGEST_AUDIO + 0.01)).toBeNull();
    expect(videoTimeline(17.61)).toBeNull();
  });

  it("still shows the hook when the audio is shorter than it", () => {
    const segments = videoTimeline(1.2) ?? [];
    expect(segments[0].seconds).toBe(HOOK_SECONDS);
    expect(segments[1].seconds).toBe(GAP_SECONDS);
  });
});
