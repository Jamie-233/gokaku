const EMBEDDED_BROWSER_MARKS = [
  /\bFBA[NV]\/|\bFB_IAB\/|\bMessenger/i,
  /\bInstagram\b|\bBarcelona \d/i,
  /\bLine\/\d/i,
  /\bMicroMessenger\/|\bWeChat\//i,
  /__weibo__|\bWeibo\b/i,
  /xiaohongshu|xhs|rednote/i,
  /musical_ly|\btrill_|\baweme|Bytedance|ByteLocale|\bTikTok/i,
  /\bZalo/i,
  /\bTwitter for |\bTwitterAndroid/i,
  /; wv\)/,
] as const;

export function isEmbeddedBrowser(userAgent: string | null): boolean {
  return userAgent !== null && EMBEDDED_BROWSER_MARKS.some((mark) => mark.test(userAgent));
}
