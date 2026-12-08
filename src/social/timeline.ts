export const MAX_VIDEO_SECONDS = 20;

export const HOOK_SECONDS = 2;

export const GAP_SECONDS = 0.2;

export const COUNTDOWN = [3, 2, 1] as const;

export const COUNT_SECONDS = 0.8;

export const ANSWER_SECONDS = 3;

export type VideoFrame = { kind: "hook" } | { kind: "listen" } | { kind: "countdown"; count: number } | { kind: "answer" };

export type Segment = { frame: VideoFrame; seconds: number };

function milliseconds(seconds: number): number {
  return Math.round(seconds * 1000);
}

export function timelineSeconds(segments: readonly Segment[]): number {
  return segments.reduce((sum, segment) => sum + milliseconds(segment.seconds), 0) / 1000;
}

export function videoTimeline(audioSeconds: number): Segment[] | null {
  const listenMs = Math.max(milliseconds(audioSeconds) - milliseconds(HOOK_SECONDS), 0) + milliseconds(GAP_SECONDS);
  const segments: Segment[] = [
    { frame: { kind: "hook" }, seconds: HOOK_SECONDS },
    { frame: { kind: "listen" }, seconds: listenMs / 1000 },
    ...COUNTDOWN.map((count): Segment => ({ frame: { kind: "countdown", count }, seconds: COUNT_SECONDS })),
    { frame: { kind: "answer" }, seconds: ANSWER_SECONDS },
  ];
  return timelineSeconds(segments) <= MAX_VIDEO_SECONDS ? segments : null;
}
