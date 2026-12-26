import type { LanguageCode } from "../../i18n/languages.ts";
import { EXAMS } from "../../domain/exams.ts";
import { CLOSING_LINE } from "../copy.ts";
import { cardCopy, profileOf } from "../profile.ts";
import { ROUND_FONT, roundFontLink } from "../roundFont.ts";
import { snackSvg } from "../snacks.ts";
import { VIDEO_SIZE, escapeHtml, keepTitles, markupHtml } from "../templates.ts";
import { MUNCH_COPY, XIAOHONGSHU_ENDING } from "./copy.ts";
import type { MunchEdition } from "./editions.ts";
import { GROUND, crumbsSvg, mascotPose, mascotSvg, type Point } from "./mascot.ts";
import { clamp, easeIn, easeOut, mix, overshoot, progress } from "./motion.ts";
import { BLANK, choiceParts, reasonText, type MunchQuestion } from "./pick.ts";
import { BITE_SECONDS, CHOMP_AT, munchTimeline, type MunchTimeline } from "./timeline.ts";

export type Paint = { id: string; transform?: string; opacity?: number; html?: string };

export type MunchScene = {
  question: MunchQuestion;
  timeline: MunchTimeline;
  answer: number;
  wrong: readonly number[];
  snack: string;
};

const CHOMP_WORDS = ["パクッ", "もぐっ", "ごくん"] as const;

const TILE = { width: 446, height: 146 } as const;

const TILE_CORNERS: readonly Point[] = [
  { x: 76, y: 770 },
  { x: 558, y: 770 },
  { x: 76, y: 948 },
  { x: 558, y: 948 },
];

const ANSWER_CORNER: Point = { x: 317, y: 768 };

const FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=M+PLUS+Rounded+1c:wght@700;800;900&family=Noto+Sans+JP:wght@700;900&family=Noto+Sans+SC:wght@700;900&display=block";

export const MUNCH_FONT_FAMILIES = ["Baloo 2", "M PLUS Rounded 1c"] as const;

const STYLE = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${VIDEO_SIZE.width}px; height: ${VIDEO_SIZE.height}px; overflow: hidden; }
body { background: #ffcbdd; color: #222222; font-family: "M PLUS Rounded 1c", "Noto Sans JP", sans-serif; font-weight: 900; -webkit-font-smoothing: antialiased; }
:lang(zh) { font-family: "Noto Sans SC", sans-serif; }
:lang(ja), :lang(en), :lang(vi) { font-family: "M PLUS Rounded 1c", "Noto Sans JP", sans-serif; }
:is(#hook, .ask, #refuse, #invite, #cta, #note, #address):lang(zh) > div { font-family: ${ROUND_FONT}; }
.layer { position: absolute; left: 0; top: 0; }
#stage { position: relative; width: 100%; height: 100%; overflow: hidden; }
#rays { left: 540px; top: 1300px; width: 3200px; height: 3200px; margin: -1600px 0 0 -1600px; background: repeating-conic-gradient(#ffcbdd 0 10deg, #ffd9e6 10deg 20deg); }
#floor { left: -20px; right: -20px; top: ${GROUND - 24}px; bottom: -20px; background: #fff9f5; border-top: 8px solid #222222; }
.panel { background: #ffffff; border: 7px solid #222222; border-radius: 40px; box-shadow: 10px 12px 0 #222222; }
.fit { display: flex; align-items: center; justify-content: center; text-align: center; }
.fit > div { max-width: none; }
.fit.line > div { white-space: nowrap; }
.fit.wrap > div { width: 100%; text-wrap: balance; }
#top { gap: 24px; left: 90px; right: 90px; top: 138px; display: flex; justify-content: space-between; align-items: center; }
#pill { padding: 12px 32px; border-radius: 999px; background: #222222; color: #ffffff; font-size: 34px; white-space: nowrap; }
.site { font-family: "Baloo 2", sans-serif; font-weight: 800; }
.site b { color: #c2410c; }
#top .site { font-size: 46px; }
#hook { left: 60px; top: 218px; width: 960px; height: 92px; font-size: 76px; line-height: 1.15; }
.ask { left: 60px; top: 308px; width: 960px; height: 112px; font-size: 86px; line-height: 1.15; color: #c2410c; }
#card { left: 76px; top: 444px; width: 928px; height: 284px; padding: 20px 36px; display: flex; flex-direction: column; }
#prompt { flex: none; height: 48px; font-size: 34px; color: #7a6450; }
#stem { flex: 1; min-height: 0; font-size: 56px; line-height: 1.6; font-weight: 800; word-break: auto-phrase; }
#stem:lang(en) { line-height: 1.36; }
#stem ruby rt { font-size: 0.42em; font-weight: 700; color: #7a6450; }
#stem u { text-decoration-color: #ff7a3d; text-decoration-thickness: 0.1em; text-underline-offset: 0.22em; }
#stem u.word { white-space: nowrap; }
.gap { white-space: nowrap; }
.blank { display: inline-grid; min-width: 2.4em; line-height: 1.25; border-bottom: 7px solid #ff7a3d; color: #00757b; font-weight: 900; vertical-align: baseline; }
.blank > span { grid-area: 1 / 1; visibility: hidden; text-align: center; white-space: nowrap; }
.blank > .answer { visibility: visible; opacity: 0; }
.solved .blank > .answer { opacity: 1; }
#count { left: 916px; top: 410px; width: 132px; height: 132px; }
.tile { width: ${TILE.width}px; height: ${TILE.height}px; padding: 0 56px; font-size: 66px; line-height: 1.5; }
.tile .number { position: absolute; left: 24px; top: 6px; font-family: "Baloo 2", sans-serif; font-size: 32px; color: #a08a74; }
.tile.right { background: #fff3c4; }
.chomp { width: 330px; text-align: center; font-size: 92px; line-height: 1.2; color: #ffffff; -webkit-text-stroke: 16px #222222; paint-order: stroke fill; white-space: nowrap; }
#stamp { width: 190px; height: 190px; border-radius: 50%; border: 11px solid #e1312f; color: #e1312f; background: rgba(255, 255, 255, 0.92); display: flex; align-items: center; justify-content: center; font-size: 66px; letter-spacing: -0.04em; }
#stamp:is(:lang(en), :lang(vi)) { font-size: 40px; letter-spacing: -0.02em; }
#reason { left: 70px; top: 940px; width: 940px; height: 158px; font-size: 52px; line-height: 1.34; }
#reason:lang(en), #reason:lang(vi) { word-break: keep-all; overflow-wrap: anywhere; }
#reason:lang(ja) { word-break: auto-phrase; }
#refuse { width: 440px; height: 118px; padding: 0 24px; font-size: 50px; box-shadow: none; border-radius: 36px; transform-origin: 50% 100%; }
#refuse::after { content: ""; position: absolute; left: 200px; bottom: -34px; border: 17px solid transparent; border-top-color: #222222; }
#invite { left: 60px; top: 232px; width: 960px; height: 268px; font-size: 104px; line-height: 1.18; }
#cta { left: 90px; top: 540px; width: 900px; height: 176px; padding: 0 56px; border-radius: 999px; background: #ff7a3d; font-size: 78px; }
#note { left: 60px; top: 748px; width: 960px; height: 76px; font-size: 50px; font-weight: 800; }
#address { left: 60px; top: 836px; width: 960px; height: 140px; text-align: center; font-size: 112px; line-height: 1.2; }
#address.farewell { font-size: 64px; }
svg { overflow: visible; }
`;

const SCRIPT = `
window.paint = (updates, solved) => {
  document.getElementById("stage").classList.toggle("solved", solved);
  for (const { id, transform, opacity, html } of updates) {
    const element = document.getElementById(id);
    if (transform !== undefined) element.style.transform = transform;
    if (opacity !== undefined) element.style.opacity = opacity;
    if (html !== undefined) element.innerHTML = html;
  }
};
document.body.getBoundingClientRect();
document.fonts.ready.then(() => {
  const overflowing = [];
  const top = document.getElementById("top");
  const pill = document.getElementById("pill");
  for (let size = 34; top.scrollWidth > top.clientWidth && size > 24; size -= 1) pill.style.fontSize = size - 1 + "px";
  if (top.scrollWidth > top.clientWidth) overflowing.push("pill");
  for (const box of document.querySelectorAll(".fit")) {
    const inner = box.querySelector(":scope > div");
    const style = getComputedStyle(box);
    const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const tooBig = () => inner.scrollWidth > width + 1 || inner.offsetWidth > width + 1 || inner.offsetHeight > height + 1;
    let size = parseFloat(style.fontSize);
    const smallest = Number(box.dataset.min);
    while (tooBig() && size > smallest) {
      size -= 1;
      box.style.fontSize = size + "px";
    }
    if (tooBig()) overflowing.push(box.id);
  }
  const words = [...document.querySelectorAll(".tile:lang(en)")];
  const shared = Math.min(...words.map((tile) => parseFloat(getComputedStyle(tile).fontSize)));
  for (const tile of words) tile.style.fontSize = shared + "px";
  document.documentElement.dataset.overflow = overflowing.join(" ");
  document.documentElement.dataset.ready = "true";
});
`;

function fitBox(id: string, kind: "line" | "wrap", smallest: number, html: string, options: { lang?: string; className?: string } = {}): string {
  const lang = options.lang ? ` lang="${options.lang}"` : "";
  return `<div id="${id}" class="layer fit ${kind} ${options.className ?? ""}" data-min="${smallest}"${lang}><div>${html}</div></div>`;
}

const SITE_HTML = `gokaku<b>.me</b>`;

const PARENTHESIZED = /^（/;

function stemHtml(question: MunchQuestion): string {
  const parts = question.choices.map((choice) => choiceParts(question, choice) ?? []);
  let blank = -1;
  return markupHtml(question.stem).replace(BLANK, (gap) => {
    blank += 1;
    const index = blank;
    const options = parts.map((part, choice) => {
      const answer = choice === question.answer - 1;
      return `<span${answer ? ` class="answer"` : ""}>${markupHtml(part[index] ?? "")}</span>`;
    });
    const line = `<span class="blank">${options.join("")}</span>`;
    return `<span class="gap">${PARENTHESIZED.test(gap) ? `（${line}）` : line}</span>`;
  });
}

function tileCenter(index: number): Point {
  const corner = TILE_CORNERS[index];
  return { x: corner.x + TILE.width / 2, y: corner.y + TILE.height / 2 };
}

export function munchScene(question: MunchQuestion, language: LanguageCode): MunchScene {
  const answer = question.answer - 1;
  const profile = profileOf(question);
  return {
    question,
    snack: snackSvg(profile.snack, profile.badge(question)),
    timeline: munchTimeline(question, language),
    answer,
    wrong: question.choices.map((_, index) => index).filter((index) => index !== answer),
  };
}

export function munchPage(question: MunchQuestion, { language, showsDomain }: MunchEdition): string {
  const copy = MUNCH_COPY[language];
  const profile = profileOf(question);
  const stamp = profile.munch.stamp[language];
  const { cta, note } = showsDomain ? { cta: profile.munch.cta[language](question), note: copy.note } : XIAOHONGSHU_ENDING;
  const { questionLanguage, choiceMarkers } = EXAMS[question.exam];
  const tiles = question.choices
    .map(
      (choice, index) =>
        `<div id="tile${index}" class="layer panel tile fit line" lang="${questionLanguage}" data-min="28"><span class="number">${choiceMarkers[index]}</span><div>${markupHtml(choice)}</div></div>`,
    )
    .join("");
  const chomps = CHOMP_WORDS.map((word, index) => `<div id="chomp${index}" class="layer chomp" lang="ja">${word}</div>`).join("");
  const headings = [copy.hook, copy.question, copy.reveal, copy.refuse, cta, note, XIAOHONGSHU_ENDING.farewell, ...CLOSING_LINE[language]];
  const roundFont = language === "zh" ? roundFontLink(headings.join("")) : "";
  return `<!DOCTYPE html><html lang="${language}"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONT_STYLESHEET}">${roundFont}<style>${STYLE}</style></head><body><div id="stage">
<div id="rays" class="layer"></div><div id="floor" class="layer"></div>
<div id="play">
<div id="top" class="layer"><span id="pill">${escapeHtml(`${profile.label(question)} · ${profile.typeLabel(question, language)}`)}</span>${showsDomain ? `<span class="site">${SITE_HTML}</span>` : ""}</div>
${fitBox("hook", "line", 44, escapeHtml(copy.hook))}
${fitBox("ask", "line", 44, escapeHtml(copy.question), { className: "ask" })}
${fitBox("reveal", "line", 44, escapeHtml(copy.reveal), { className: "ask" })}
<div id="card" class="layer panel"><div id="prompt" class="fit line" data-min="24"><div>${escapeHtml(cardCopy(question).hook[language])}</div></div><div id="stem" class="fit wrap" lang="${questionLanguage}" data-min="34"><div>${stemHtml(question)}</div></div></div>
<svg id="count" class="layer" viewBox="0 0 132 132"></svg>
${tiles}
${fitBox("reason", "wrap", 32, keepTitles(escapeHtml(reasonText(question, language) ?? "")))}
<div id="stamp" class="layer" lang="${stamp.lang}">${escapeHtml(stamp.text)}</div>
</div>
<div id="finale">
${fitBox("invite", "line", 60, CLOSING_LINE[language].map(escapeHtml).join("<br>"))}
${fitBox("cta", "line", 44, escapeHtml(cta))}
${fitBox("note", "line", 32, escapeHtml(note))}
${showsDomain ? `<div id="address" class="layer site">${SITE_HTML}</div>` : fitBox("address", "line", 44, escapeHtml(XIAOHONGSHU_ENDING.farewell), { className: "farewell" })}
</div>
<svg id="mascot" class="layer" width="${VIDEO_SIZE.width}" height="${VIDEO_SIZE.height}" viewBox="0 0 ${VIDEO_SIZE.width} ${VIDEO_SIZE.height}"></svg>
${chomps}
${fitBox("refuse", "line", 28, escapeHtml(copy.refuse), { className: "panel" })}
</div><script>${SCRIPT}</script></body></html>`;
}

function at(point: Point, extra = ""): string {
  return `translate(${point.x}px, ${point.y}px) ${extra}`;
}

function countPaint(time: number, timeline: MunchTimeline): Paint {
  const left = clamp((timeline.eat - time) / (timeline.eat - timeline.count));
  const around = 2 * Math.PI * 45;
  const seconds = Math.max(1, Math.ceil(left * 3));
  const beat = left > 0 && left < 1 ? 0.16 * Math.max(0, 1 - (seconds - left * 3) * 5) : 0;
  const arc =
    left > 0.01
      ? `<circle cx="66" cy="66" r="45" fill="none" stroke="#ff7a3d" stroke-width="13" stroke-linecap="round" stroke-dasharray="${around * left} ${around}" transform="rotate(-90 66 66)"/>`
      : "";
  return {
    id: "count",
    transform: `scale(${(1 + beat) * (1 - progress(time, timeline.eat, timeline.eat + 0.18))})`,
    html: `<circle cx="66" cy="66" r="58" fill="#ffffff" stroke="#222222" stroke-width="7"/>${arc}<text x="66" y="86" text-anchor="middle" font-family="Baloo 2" font-weight="800" font-size="58" fill="#222222">${seconds}</text>`,
  };
}

function tilePaint(scene: MunchScene, index: number, time: number): Paint {
  const { timeline, wrong } = scene;
  const id = `tile${index}`;
  const corner = TILE_CORNERS[index];
  const sway = Math.sin(time * 3 + index * 1.7) * 1.1;
  const eaten = wrong.indexOf(index);
  if (eaten === -1) {
    const lift = overshoot(progress(time, timeline.stamp - 0.35, timeline.stamp));
    const hit = 1 - 0.09 * Math.sin(progress(time, timeline.stamp, timeline.stamp + 0.2) * Math.PI);
    const place = { x: mix(corner.x, ANSWER_CORNER.x, lift), y: mix(corner.y, ANSWER_CORNER.y, lift) };
    return { id, transform: at(place, `rotate(${sway * (1 - lift)}deg) scale(${mix(1, 1.12, lift) * hit})`), opacity: 1 };
  }
  const elapsed = time - (timeline.eat + eaten * BITE_SECONDS);
  if (elapsed < 0) return { id, transform: at(corner, `rotate(${sway}deg)`), opacity: 1 };
  if (elapsed < CHOMP_AT - 0.06) {
    const shiver = Math.sin(elapsed * 90) * 9 * progress(elapsed, 0, 0.2);
    return { id, transform: at({ x: corner.x + shiver, y: corner.y }, `rotate(${sway + shiver * 0.25}deg)`), opacity: 1 };
  }
  const gone = progress(elapsed, CHOMP_AT - 0.06, CHOMP_AT + 0.04);
  return { id, transform: at(corner, `scale(${1 - 0.94 * gone})`), opacity: gone < 1 ? 1 : 0 };
}

function chompPaint(scene: MunchScene, eaten: number, time: number): Paint {
  const id = `chomp${eaten}`;
  const elapsed = time - (scene.timeline.eat + eaten * BITE_SECONDS + CHOMP_AT);
  if (elapsed < 0 || elapsed > 0.62) return { id, opacity: 0 };
  const side = TILE_CORNERS[scene.wrong[eaten]].x < VIDEO_SIZE.width / 2 ? -1 : 1;
  const place = { x: side < 0 ? 36 : 714, y: 1190 - elapsed * 70 };
  return {
    id,
    transform: at(place, `rotate(${side * 9}deg) scale(${Math.max(0, overshoot(progress(elapsed, 0, 0.16)))})`),
    opacity: 1 - progress(elapsed, 0.46, 0.62),
  };
}

function refusePaint(scene: MunchScene, time: number): Paint {
  const { refuse, stamp } = scene.timeline;
  const shown = progress(time, refuse + 0.32, refuse + 0.5) * (1 - progress(time, stamp - 0.12, stamp));
  const corner = scene.answer === 2 ? TILE_CORNERS[3] : TILE_CORNERS[2];
  return { id: "refuse", transform: at({ x: corner.x, y: corner.y + 6 }, `scale(${Math.max(0, overshoot(shown))})`), opacity: shown > 0 ? 1 : 0 };
}

function finalePaints(time: number, timeline: MunchTimeline): Paint[] {
  const elapsed = time - timeline.end;
  return ["invite", "cta", "note", "address"].map((id, index) => {
    const shown = progress(elapsed, index * 0.13, index * 0.13 + 0.32);
    const beat = id === "cta" && elapsed > 0.8 ? 1 + 0.035 * Math.sin((elapsed - 0.8) * 7.5) : 1;
    return { id, transform: `scale(${Math.max(0, overshoot(shown)) * beat})`, opacity: shown > 0 ? 1 : 0 };
  });
}

export function isSolved(scene: MunchScene, time: number): boolean {
  return time >= scene.timeline.stamp + 0.25;
}

export function munchFrame(scene: MunchScene, time: number): Paint[] {
  const { timeline, question, wrong, answer } = scene;
  const finale = time >= timeline.end;
  const solved = isSolved(scene, time);
  const pop = (from: number) => 1 + 0.06 * Math.sin(progress(time, from, from + 0.35) * Math.PI);
  const pressed = progress(time, timeline.stamp, timeline.stamp + 0.14);
  const reason = progress(time, timeline.stamp + 0.45, timeline.stamp + 0.75);
  const targets = wrong.map(tileCenter);
  return [
    { id: "rays", transform: `rotate(${time * 5}deg)` },
    { id: "play", opacity: finale ? 0 : 1 },
    { id: "finale", opacity: finale ? 1 : 0 },
    { id: "hook", transform: `scale(${pop(0)})` },
    { id: "ask", transform: `scale(${pop(0)})`, opacity: solved ? 0 : 1 },
    { id: "reveal", transform: `scale(${pop(timeline.stamp + 0.25)})`, opacity: solved ? 1 : 0 },
    countPaint(time, timeline),
    ...question.choices.map((_, index) => tilePaint(scene, index, time)),
    ...wrong.map((_, eaten) => chompPaint(scene, eaten, time)),
    refusePaint(scene, time),
    { id: "stamp", transform: at({ x: 742, y: 726 }, `rotate(-14deg) scale(${mix(2.6, 1, easeIn(pressed))})`), opacity: pressed },
    { id: "reason", transform: `translateY(${mix(34, 0, easeOut(reason))}px)`, opacity: reason },
    ...finalePaints(time, timeline),
    { id: "mascot", html: mascotSvg(mascotPose(time, timeline, targets, tileCenter(answer)), scene.snack) + crumbsSvg(time, timeline, targets) },
  ];
}
