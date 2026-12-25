import { INK, SNACK_SIZE } from "./snacks.ts";

const ORANGE = "#FF7A3D";
const MOUTH = "#2A1E1E";
const PINK = "#FF48B0";

const LINE = 4.6;

const HEAD = "M-34 300C-44 88 58 12 195 12C332 12 434 88 424 300";
const CURL = "M190 12C179 -5 196 -21 210 -11C219 -3 208 8 199 1";
const JAW = "M96 72C152 88 242 87 298 69C306 142 292 218 196 218C100 218 88 142 96 72Z";

export const FACE_CENTER = 195;

const SNACK_WIDTH = 111;

const SNACK_TOP = 89;

export function faceSvg(snack: string): string {
  const scale = SNACK_WIDTH / SNACK_SIZE.width;
  return `<path d="M122 46C123 61 150 61 151 46ZM238 44C239 59 266 59 267 44Z" fill="${INK}"/>
<path d="M115 45C126 38 148 38 158 45M231 43C242 36 264 36 274 43" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="70" cy="78" rx="16" ry="9" fill="${PINK}" opacity="0.55"/><ellipse cx="322" cy="76" rx="16" ry="9" fill="${PINK}" opacity="0.55"/>
<clipPath id="jaw"><path d="${JAW}"/></clipPath>
<g clip-path="url(#jaw)"><path d="M0 50H390V240H0Z" fill="${MOUTH}"/><ellipse cx="196" cy="226" rx="78" ry="40" fill="${PINK}"/></g>
<path d="${JAW}" fill="none" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round"/>
<path d="M113 78L134 82L133 98C126 101 119 100 114 97ZM264 79L280 76L280 89C276 92 269 92 266 90Z" fill="#FFFFFF"/>
<g transform="translate(${FACE_CENTER - SNACK_WIDTH / 2} ${SNACK_TOP}) scale(${scale})">${snack}</g>`;
}

export function hungryMonsterSvg(snack: string): string {
  return `<svg viewBox="-44 -24 478 268" aria-hidden="true"><path d="${HEAD}Z" fill="${ORANGE}" transform="translate(6 5)"/>
<g fill="none" stroke="${INK}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round"><path d="${HEAD}"/><path d="${CURL}"/></g>
${faceSvg(snack)}</svg>`;
}
