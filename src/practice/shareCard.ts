export type ShareCardData = {
  eyebrow: string;
  headline: string;
  scoreText: string;
  subline: string;
  passed: boolean;
  details: readonly { label: string; value: string }[];
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function charUnits(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
  ) {
    return 1.0;
  }
  if (" ilI.,:;!'|`".includes(ch)) return 0.36;
  if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) return 0.7;
  return 0.58;
}

function visualWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    units += charUnits(ch);
  }
  return units * fontSize;
}

function truncateToWidth(text: string, fontSize: number, maxWidth: number): string {
  if (visualWidth(text, fontSize) <= maxWidth) return text;
  let out = "";
  const ellipsisWidth = visualWidth("…", fontSize);
  for (const ch of text) {
    if (visualWidth(out + ch, fontSize) + ellipsisWidth > maxWidth) break;
    out += ch;
  }
  return `${out.trimEnd()}…`;
}

function wrapTwoLines(text: string, fontSize: number, maxWidth: number): string[] {
  const trimmed = text.trim();
  if (!trimmed || visualWidth(trimmed, fontSize) <= maxWidth) return [trimmed];
  let cutIndex = 0;
  let current = "";
  for (const ch of trimmed) {
    if (visualWidth(current + ch, fontSize) > maxWidth) break;
    current += ch;
    cutIndex += ch.length;
  }
  if (cutIndex === 0) {
    cutIndex = (Array.from(trimmed)[0] ?? "").length;
  }
  const lastSpace = trimmed.slice(0, cutIndex).lastIndexOf(" ");
  if (lastSpace > Math.floor(cutIndex * 0.4)) {
    const line1 = trimmed.slice(0, lastSpace).trimEnd();
    const rest = trimmed.slice(lastSpace + 1).trimStart();
    return rest ? [line1, truncateToWidth(rest, fontSize, maxWidth)] : [line1];
  }
  const line1 = trimmed.slice(0, cutIndex).trimEnd();
  const rest = trimmed.slice(cutIndex).trimStart();
  return rest ? [line1, truncateToWidth(rest, fontSize, maxWidth)] : [line1];
}

export function buildScoreCardSvg(data: ShareCardData): string {
  const maxLeftWidth = 648;
  const pillRawWidth = visualWidth(data.eyebrow, 22);
  const pillWidth = Math.round(Math.min(560, Math.max(240, pillRawWidth + 52)));
  const pillCenterX = 92 + pillWidth / 2;
  const pillFontSize = pillRawWidth > 508 ? 18 : 22;
  const eyebrowText = truncateToWidth(data.eyebrow, pillFontSize, pillWidth - 40);

  const headlineSizes = [54, 42, 34] as const;
  let headlineFontSize: number = headlineSizes[headlineSizes.length - 1];
  let headlineLines: string[] = [data.headline];
  let fitted = false;
  for (const size of headlineSizes) {
    if (visualWidth(data.headline, size) <= maxLeftWidth) {
      headlineFontSize = size;
      fitted = true;
      break;
    }
  }
  if (!fitted) {
    headlineFontSize = 34;
    headlineLines = wrapTwoLines(data.headline, headlineFontSize, maxLeftWidth);
  }

  const wrapped = headlineLines.length > 1;
  const headlineY = wrapped ? 192 : 216;
  const scoreY = wrapped ? 336 : 324;
  const sublineY = wrapped ? 388 : 378;
  const sublineFontSize = visualWidth(data.subline, 26) > maxLeftWidth ? 22 : 26;
  const sublineText = truncateToWidth(data.subline, sublineFontSize, maxLeftWidth);
  const headlineMarkup =
    headlineLines.length === 1
      ? `<text x="92" y="${headlineY}" font-family="sans-serif" font-size="${headlineFontSize}" font-weight="800" fill="#1C2333">${escapeXml(headlineLines[0])}</text>`
      : `<text x="92" y="${headlineY}" font-family="sans-serif" font-size="${headlineFontSize}" font-weight="800" fill="#1C2333">${escapeXml(headlineLines[0])}<tspan x="92" dy="44">${escapeXml(headlineLines[1])}</tspan></text>`;

  const accent = data.passed ? "#1F8A70" : "#E1312F";
  const badgeBg = data.passed ? "#E7F8F3" : "#FEF2F2";
  const rightEye = data.passed
    ? `<circle cx="984" cy="272" r="22" fill="#1C2333"/><circle cx="991" cy="265" r="6" fill="#FFFFFF"/>`
    : `<circle cx="984" cy="272" r="22" fill="#FFFFFF" stroke="#1C2333" stroke-width="5"/>`;
  const stamp = data.passed
    ? `<g transform="translate(1035 120) rotate(12)">
         <circle cx="0" cy="0" r="56" fill="#FFFFFF" fill-opacity="0.92" stroke="#E1312F" stroke-width="7"/>
         <text x="0" y="18" text-anchor="middle" font-family="serif" font-size="52" font-weight="900" fill="#E1312F">合格</text>
       </g>`
    : "";

  const detailCards = data.details
    .slice(0, 3)
    .map((item, index) => {
      const x = 92 + index * 226;
      const labelText = truncateToWidth(item.label, 20, 168);
      const valueText = truncateToWidth(item.value, 34, 168);
      return `
        <rect x="${x}" y="420" width="208" height="108" rx="22" fill="#FAF8F4" stroke="#1C2333" stroke-width="3"/>
        <text x="${x + 20}" y="460" font-family="sans-serif" font-size="20" font-weight="700" fill="#606D85">${escapeXml(labelText)}</text>
        <text x="${x + 20}" y="505" font-family="sans-serif" font-size="34" font-weight="800" fill="#1C2333">${escapeXml(valueText)}</text>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
    <rect x="0" y="0" width="1200" height="630" fill="#FAF8F4"/>
    <rect x="32" y="32" width="1136" height="566" rx="40" fill="#FFFFFF" stroke="#1C2333" stroke-width="5"/>
    <rect x="92" y="84" width="${pillWidth}" height="48" rx="24" fill="${badgeBg}" stroke="${accent}" stroke-width="3"/>
    <text x="${pillCenterX}" y="116" text-anchor="middle" font-family="sans-serif" font-size="${pillFontSize}" font-weight="800" fill="${accent}">${escapeXml(eyebrowText)}</text>
    ${headlineMarkup}
    <text x="92" y="${scoreY}" font-family="sans-serif" font-size="92" font-weight="900" fill="${accent}">${escapeXml(data.scoreText)}</text>
    <text x="92" y="${sublineY}" font-family="sans-serif" font-size="${sublineFontSize}" font-weight="600" fill="#4E596C">${escapeXml(sublineText)}</text>
    ${detailCards}
    <g>
      <path d="M940 132C855 132 798 205 798 302c0 92 57 138 142 138s142-46 142-138c0-97-57-170-142-170Z" fill="#E1312F" stroke="#1C2333" stroke-width="8"/>
      <path d="M864 388Q940 420 1016 388" fill="none" stroke="#FBBF24" stroke-width="14" stroke-linecap="round"/>
      <path d="M940 194c-64 0-98 34-98 80s34 74 98 74 98-28 98-74-34-80-98-80Z" fill="#FFF8EE" stroke="#1C2333" stroke-width="6"/>
      <path d="M870 236q26-22 52-5M958 231q26-17 52 5" fill="none" stroke="#1C2333" stroke-width="9" stroke-linecap="round"/>
      <circle cx="896" cy="272" r="22" fill="#1C2333"/>
      <circle cx="903" cy="265" r="6" fill="#FFFFFF"/>
      ${rightEye}
      <path d="M916 312q24 18 48 0" fill="none" stroke="#1C2333" stroke-width="7" stroke-linecap="round"/>
    </g>
    ${stamp}
    <text x="1116" y="556" text-anchor="end" font-family="sans-serif" font-size="28" font-weight="800" fill="#1C2333">gokaku<tspan fill="#E1312F">.me</tspan></text>
  </svg>`;
}
