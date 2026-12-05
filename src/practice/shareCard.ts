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

export function buildScoreCardSvg(data: ShareCardData): string {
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
      return `
        <rect x="${x}" y="420" width="208" height="108" rx="22" fill="#FAF8F4" stroke="#1C2333" stroke-width="3"/>
        <text x="${x + 20}" y="460" font-family="sans-serif" font-size="20" font-weight="700" fill="#606D85">${escapeXml(item.label.slice(0, 18))}</text>
        <text x="${x + 20}" y="505" font-family="sans-serif" font-size="34" font-weight="800" fill="#1C2333">${escapeXml(item.value)}</text>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
    <rect x="0" y="0" width="1200" height="630" fill="#FAF8F4"/>
    <rect x="32" y="32" width="1136" height="566" rx="40" fill="#FFFFFF" stroke="#1C2333" stroke-width="5"/>
    <rect x="92" y="84" width="290" height="48" rx="24" fill="${badgeBg}" stroke="${accent}" stroke-width="3"/>
    <text x="237" y="116" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="800" fill="${accent}">${escapeXml(data.eyebrow)}</text>
    <text x="92" y="216" font-family="sans-serif" font-size="54" font-weight="800" fill="#1C2333">${escapeXml(data.headline)}</text>
    <text x="92" y="324" font-family="sans-serif" font-size="92" font-weight="900" fill="${accent}">${escapeXml(data.scoreText)}</text>
    <text x="92" y="378" font-family="sans-serif" font-size="26" font-weight="600" fill="#4E596C">${escapeXml(data.subline)}</text>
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
