import { easeIn, easeOut, clamp, mix, overshoot, progress, spring } from "./motion.ts";
import { FACE_CENTER, faceSvg } from "../monster.ts";
import { INK, SNACK_SIZE } from "../snacks.ts";
import { BITE_SECONDS, CHOMP_AT, type MunchTimeline } from "./timeline.ts";

const ORANGE = "#FF7A3D";
const CHEEK = "#FF9A68";
const MOUTH = "#2A1E1E";
const PINK = "#FF48B0";
const DROP = "#6FC3EA";
const BODY =
  "M118 42 C162 40 192 72 195 112 C198 152 186 188 158 201 C138 210 98 211 79 200 C52 186 41 150 46 108 C50 70 78 44 118 42 Z";
const CURL = "M114 43 C108 31 118 22 126 28 C131 33 125 39 120 35";

export const GROUND = 1572;

const CENTER = 540;

const SCALE = 2;

const HOP_SECONDS = 0.62;

export type Point = { x: number; y: number };

type Mouth = "drool" | "smile" | "chew" | "flat";

export type MascotPose = {
  time: number;
  x: number;
  y: number;
  rotate: number;
  stretchX: number;
  stretchY: number;
  fullness: number;
  look: Point;
  open: number;
  mouth: Mouth;
  eyes: "open" | "keen" | "happy";
  blink: boolean;
  airborne: number;
  leftHand: Point;
  rightHand: Point;
  handsInFront: boolean;
  snackInMouth: boolean;
};

function restingPose(time: number, fullness: number): MascotPose {
  const breath = Math.sin(time * 6.2) * 0.018;
  return {
    time,
    x: CENTER,
    y: GROUND,
    rotate: 0,
    stretchX: 1 - breath,
    stretchY: 1 + breath,
    fullness,
    look: { x: 0, y: -0.8 },
    open: 0,
    mouth: "drool",
    eyes: "open",
    blink: false,
    airborne: 0,
    leftHand: { x: 0, y: -22 },
    rightHand: { x: 0, y: -22 },
    handsInFront: false,
    snackInMouth: false,
  };
}

const GLANCES: readonly Point[] = [
  { x: -1, y: -0.9 },
  { x: 1, y: -0.9 },
  { x: -1, y: -0.5 },
  { x: 1, y: -0.5 },
];

function waitingPose(time: number): MascotPose {
  const hop = Math.abs(Math.sin((time / HOP_SECONDS) * Math.PI)) * 16;
  const sway = Math.sin(time * 10) * 3;
  const lift = Math.cos(time * 10) * 7;
  return {
    ...restingPose(time, 0),
    y: GROUND - hop,
    look: GLANCES[Math.floor(time / HOP_SECONDS) % GLANCES.length],
    blink: time % 2.3 > 2.18,
    leftHand: { x: sway, y: -34 + lift },
    rightHand: { x: -sway, y: -34 - lift },
  };
}

function bitePose(time: number, elapsed: number, eaten: number, target: Point): MascotPose {
  const side = Math.sign(target.x - CENTER);
  const mouthY = target.y + 100 * SCALE - 10;
  const pose: MascotPose = { ...restingPose(time, eaten), eyes: "keen", mouth: "chew", look: { x: side, y: -0.9 } };
  if (elapsed < 0.16) {
    const crouch = easeOut(progress(elapsed, 0, 0.16));
    return {
      ...pose,
      mouth: "drool",
      stretchY: mix(1, 0.74, crouch),
      stretchX: mix(1, 1.2, crouch),
      leftHand: { x: 0, y: 10 },
      rightHand: { x: 0, y: 10 },
    };
  }
  if (elapsed < 0.52) {
    const rise = progress(elapsed, 0.16, CHOMP_AT);
    const reach = easeOut(rise);
    return {
      ...pose,
      x: mix(CENTER, target.x, reach),
      y: mix(GROUND, mouthY, reach),
      rotate: side * mix(0, 9, reach),
      stretchY: mix(1.22, 1.02, rise),
      stretchX: mix(0.86, 1.02, rise),
      airborne: 1,
      open: elapsed < CHOMP_AT ? Math.max(0, overshoot(progress(elapsed, 0.18, 0.36))) : 1 - easeIn(progress(elapsed, CHOMP_AT, 0.52)),
      leftHand: { x: -14, y: -78 },
      rightHand: { x: 14, y: -78 },
    };
  }
  if (elapsed < 0.76) {
    const fall = progress(elapsed, 0.52, 0.76);
    return {
      ...pose,
      x: mix(target.x, CENTER, fall),
      y: mix(mouthY, GROUND, easeIn(fall)),
      rotate: side * mix(9, 0, fall),
      airborne: 1 - fall,
      fullness: eaten + easeOut(fall) * 0.5,
      leftHand: { x: -10, y: -60 },
      rightHand: { x: 10, y: -60 },
    };
  }
  const land = progress(elapsed, 0.76, BITE_SECONDS);
  return {
    ...pose,
    fullness: eaten + mix(0.5, 1, overshoot(land)),
    stretchY: mix(0.76, 1, spring(land)),
    stretchX: mix(1.2, 1, spring(land)),
    leftHand: { x: 0, y: 4 },
    rightHand: { x: 0, y: 4 },
  };
}

function refusingPose(time: number, elapsed: number, fullness: number, answer: Point): MascotPose {
  const pose: MascotPose = { ...restingPose(time, fullness), mouth: "chew", look: { x: Math.sign(answer.x - CENTER), y: -0.9 } };
  if (elapsed <= 0.3) return pose;
  const shake = Math.sin((elapsed - 0.3) * 20);
  const wave = Math.sin(elapsed * 22) * 7;
  return {
    ...pose,
    mouth: "flat",
    look: { x: shake, y: -0.2 },
    rotate: shake * 2.4,
    leftHand: { x: wave - 4, y: -34 },
    rightHand: { x: wave + 4, y: -34 },
  };
}

function fullPose(time: number, elapsed: number, fullness: number): MascotPose {
  const pat = Math.sin(elapsed * 8) * 7;
  return {
    ...restingPose(time, fullness),
    eyes: "happy",
    mouth: "smile",
    look: { x: 0, y: 0.1 },
    y: GROUND - Math.sin(progress(elapsed, 0, 0.5) * Math.PI) * 60,
    handsInFront: true,
    leftHand: { x: 62, y: 16 + pat },
    rightHand: { x: -62, y: 16 - pat },
  };
}

function cheeringPose(time: number, elapsed: number, fullness: number): MascotPose {
  const swing = Math.sin(elapsed * 13) * 9;
  return {
    ...restingPose(time, fullness),
    snackInMouth: true,
    look: { x: 0, y: 0 },
    y: GROUND - Math.abs(Math.sin((elapsed / 0.55) * Math.PI)) * 24,
    leftHand: { x: -6, y: -86 + swing },
    rightHand: { x: 6, y: -86 - swing },
  };
}

export function mascotPose(time: number, timeline: MunchTimeline, wrong: readonly Point[], answer: Point): MascotPose {
  if (time < timeline.eat) return waitingPose(time);
  if (time < timeline.refuse) {
    const eaten = Math.min(wrong.length - 1, Math.floor((time - timeline.eat) / BITE_SECONDS));
    return bitePose(time, time - timeline.eat - eaten * BITE_SECONDS, eaten, wrong[eaten]);
  }
  if (time < timeline.stamp) return refusingPose(time, time - timeline.refuse, wrong.length, answer);
  if (time < timeline.end) return fullPose(time, time - timeline.stamp, wrong.length);
  return cheeringPose(time, time - timeline.end, wrong.length);
}

function stroke(path: string, width: number): string {
  return `<path d="${path}" fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function armSvg(shoulder: Point, hand: Point, bend: number): string {
  const elbow = { x: (shoulder.x + hand.x) / 2 + bend, y: (shoulder.y + hand.y) / 2 + 10 };
  return `${stroke(`M${shoulder.x} ${shoulder.y} Q${elbow.x} ${elbow.y} ${hand.x} ${hand.y}`, 3.8)}<circle cx="${hand.x}" cy="${hand.y}" r="7" fill="${ORANGE}" stroke="${INK}" stroke-width="3.2"/>`;
}

function eyeSvg(pose: MascotPose, x: number, y: number): string {
  if (pose.eyes === "happy" || pose.blink) {
    return stroke(`M${x - 11} ${y + 2} Q${x} ${y + (pose.eyes === "happy" ? -11 : 7)} ${x + 11} ${y + 2}`, 4.4);
  }
  return `<circle cx="${x}" cy="${y}" r="10.5" fill="${INK}"/><circle cx="${x + pose.look.x * 3.4 - 1}" cy="${y + pose.look.y * 3.4 - 1.5}" r="4" fill="#FFFFFF"/>`;
}

function openMouthSvg(open: number): string {
  return `<g transform="translate(0 ${100 - 100 * open}) scale(1 ${open})"><path d="M62 100 C90 109 150 108 179 97 C176 138 151 158 121 158 C90 158 66 141 62 100 Z" fill="${MOUTH}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M95 148 C105 132 137 132 147 147 C137 158 105 158 95 148 Z" fill="${PINK}"/><path d="M100 106 L117 107.5 L116 121 C110 123 104 123 100 120 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/></g>`;
}

function chewingSvg(time: number): string {
  const wobble = Math.sin(time * 34) * 3;
  const cheek = (x: number) => `<ellipse cx="${x}" cy="118" rx="13" ry="10" fill="${CHEEK}" stroke="${INK}" stroke-width="3"/>`;
  return `${stroke(`M100 ${120 + wobble * 0.4} Q111 ${127 + wobble} 121 ${120 - wobble * 0.5} T142 ${120 + wobble * 0.4}`, 4.4)}${cheek(68 - Math.abs(wobble))}${cheek(174 + Math.abs(wobble))}`;
}

function smileSvg(time: number, drools: boolean): string {
  const drip = (time * 1.1) % 1;
  const drop = `<path d="M148 114 C146 ${122 + drip * 8} 146 ${128 + drip * 12} 151 ${130 + drip * 12} C156 ${128 + drip * 12} 154 ${120 + drip * 6} 153 112 Z" fill="${DROP}" stroke="${INK}" stroke-width="2.2"/>`;
  return `${stroke("M88 110 C104 126 138 126 154 109", 4.6)}<path d="M101 117 L114 120 L112 130 C107 131 102 129 100 126 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>${drools ? drop : ""}`;
}

function mouthSvg(pose: MascotPose): string {
  if (pose.open > 0.05) return openMouthSvg(pose.open);
  if (pose.mouth === "chew") return chewingSvg(pose.time);
  if (pose.mouth === "flat") return stroke("M106 122 Q121 113 136 122", 4.6);
  return smileSvg(pose.time, pose.mouth === "drool");
}

const HELD_SNACK = { x: 140, y: 172, width: 78 } as const;

const FACE = { scale: 0.72, top: 44 } as const;

function heldSnackSvg(snack: string): string {
  const scale = HELD_SNACK.width / SNACK_SIZE.width;
  return `<g transform="translate(${HELD_SNACK.x - HELD_SNACK.width / 2} ${HELD_SNACK.y - (SNACK_SIZE.height * scale) / 2}) scale(${scale})">${snack}</g>`;
}

export function mascotSvg(pose: MascotPose, snack: string): string {
  const { fullness, airborne } = pose;
  const wide = 1 + 0.17 * fullness;
  const tall = 1 + 0.05 * fullness;
  const rise = -(tall - 1) * 160;
  const left = 120 - 72 * wide;
  const right = 120 + 74 * wide;
  const leftArm = armSvg({ x: left + 6, y: 146 }, { x: left - 14 + pose.leftHand.x, y: 146 + pose.leftHand.y }, -6);
  const rightArm = pose.snackInMouth
    ? armSvg({ x: right - 6, y: 146 }, { x: right + 14 + pose.rightHand.x, y: 146 + pose.rightHand.y }, 6)
    : armSvg({ x: right - 6, y: 146 }, { x: HELD_SNACK.x + HELD_SNACK.width / 2 - 4, y: HELD_SNACK.y + 8 }, 8);
  const armsBehind = (pose.handsInFront ? "" : leftArm) + (pose.snackInMouth ? rightArm : "");
  const armsInFront = pose.handsInFront ? leftArm : "";
  const held = pose.snackInMouth ? "" : heldSnackSvg(snack) + rightArm;
  const grow = `translate(120 204) scale(${wide} ${tall}) translate(-120 -204)`;
  const legs = [
    { x: 100 - 9 * fullness, side: -1 },
    { x: 140 + 9 * fullness, side: 1 },
  ]
    .map(({ x, side }) => {
      const foot = { x: x + side * (5 + airborne * 8), y: 219 + airborne * 9 };
      return `${stroke(`M${x} 203 L${foot.x - side * 3} ${foot.y - 3}`, 3.8)}<ellipse cx="${foot.x}" cy="${foot.y}" rx="9" ry="4.6" fill="${INK}"/>`;
    })
    .join("");
  const crease =
    fullness > 0.4 && !pose.snackInMouth
      ? `<g opacity="${clamp(fullness - 0.4) * 0.55}">${stroke(`M${120 - 40 * wide} ${176 - fullness} Q120 ${190 + fullness * 1.5} ${120 + 40 * wide} ${176 - fullness}`, 3)}</g>`
      : "";
  const brows = pose.eyes === "keen" ? stroke("M78 66 L102 74 M164 64 L140 72", 4.4) : "";
  const blush = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="4.6" fill="${PINK}" opacity="0.55"/>`;
  const face = pose.snackInMouth
    ? `<g transform="translate(${120 - FACE_CENTER * FACE.scale} ${FACE.top + rise * 0.55}) scale(${FACE.scale})">${faceSvg(snack)}</g>`
    : `<g transform="translate(${pose.look.x * 7} ${pose.look.y * 5 + rise * 0.55})">${brows}${eyeSvg(pose, 92, 88)}${eyeSvg(pose, 149, 86)}${blush(62 - fullness * 4, 112)}${blush(181 + fullness * 4, 110)}${mouthSvg(pose)}</g>`;
  const shade = clamp(1 + (pose.y - GROUND) / 900, 0.35, 1);
  return `<ellipse cx="${pose.x}" cy="${GROUND + 6}" rx="${170 * wide * shade}" ry="${16 * shade}" fill="${INK}" opacity="${0.2 * shade}"/>
<g transform="translate(${pose.x} ${pose.y}) rotate(${pose.rotate}) scale(${SCALE * pose.stretchX} ${SCALE * pose.stretchY}) translate(-120 -222)">
${legs}${armsBehind}
<path d="${BODY}" fill="${ORANGE}" transform="${grow}"/>
<g transform="translate(0 ${rise})">${stroke(CURL, 3.8)}</g>
<path d="${BODY}" fill="none" stroke="${INK}" stroke-width="${4 * SCALE}" vector-effect="non-scaling-stroke" transform="${grow}"/>
${crease}${armsInFront}
${face}${held}
</g>`;
}

const CRUMB_COLORS = ["#FFFFFF", "#FFD23F", "#2F5AA8"] as const;

const CRUMB_SECONDS = 0.7;

export function crumbsSvg(time: number, timeline: MunchTimeline, wrong: readonly Point[]): string {
  return wrong
    .flatMap((center, eaten) => {
      const elapsed = time - (timeline.eat + eaten * BITE_SECONDS + CHOMP_AT);
      if (elapsed < 0 || elapsed > CRUMB_SECONDS) return [];
      return Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2 + eaten;
        const speed = 420 + ((index * 97) % 260);
        const x = center.x + Math.cos(angle) * speed * elapsed;
        const y = center.y + Math.sin(angle) * speed * elapsed + 900 * elapsed * elapsed;
        const radius = (13 - (index % 4) * 2) * (1 - elapsed / CRUMB_SECONDS);
        return `<rect x="${x - radius}" y="${y - radius}" width="${2 * radius}" height="${2 * radius}" rx="${radius * 0.35}" fill="${CRUMB_COLORS[index % 3]}" stroke="${INK}" stroke-width="3" transform="rotate(${index * 31 + elapsed * 400} ${x} ${y})"/>`;
      });
    })
    .join("");
}
