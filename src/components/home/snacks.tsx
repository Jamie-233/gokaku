import type { ReactNode } from "react";
import type { ExamId } from "@/domain/exams";

export const INK = "#222222";

export const SNACK_COLORS = {
  white: "#FFFFFF",
  cream: "#FFE9C9",
  yellow: "#FFD978",
  tan: "#EFB072",
  brown: "#93492A",
  red: "#FF5B4A",
  pink: "#FF8CC8",
  orange: "#FF9A62",
  mint: "#A6DDD3",
  teal: "#00757B",
  blue: "#A9BEF2",
  navy: "#3255A4",
  leaf: "#86C67C",
} as const;

export const MONSTER_COLORS = {
  body: "#FF7A3D",
  mouth: "#2A1E1E",
  tongue: "#FF48B0",
  white: "#FFFFFF",
  blade: "#E6E9EE",
  bibMark: "#00838A",
  drool: "#6FC3EA",
  plate: "#FFF4EC",
  passLine: "#E2503F",
} as const;

const LEVEL_RICE = "#FFF1E8";
const LEVEL_RINGS = [SNACK_COLORS.pink, "#FFB08A", SNACK_COLORS.mint, SNACK_COLORS.blue, SNACK_COLORS.yellow];

const VIEW_BOX = "0 0 120 112";
const OUTLINE_WIDTH = 3.8;
const SPECK_WIDTH = 4;
const DASH_WIDTH = 5;
const LEVEL_OUTLINE_WIDTH = 4.4;

const SHAPES = {
  rice: "M60 10C73 10 80 22 90 40C100 58 112 74 112 86C112 99 101 104 60 104C19 104 8 99 8 86C8 74 20 58 30 40C40 22 47 10 60 10Z",
  donutRing: "M60 8A48 48 0 1 1 59.9 8Z",
  bentoBox: "M22 22H98Q110 22 110 34V84Q110 96 98 96H22Q10 96 10 84V34Q10 22 22 22Z",
  cream: "M45 28C42 19 53 18 54 12C55 6 63 5 65 10C68 17 78 19 75 28C66 32 54 32 45 28Z",
  fish: "M8 58C10 34 34 22 60 26C76 28 86 40 90 49L110 32C115 48 115 70 110 86L90 69C86 80 74 91 56 92C30 94 8 80 8 58Z",
  bottomBun: "M12 80H108V84Q108 100 90 100H30Q12 100 12 84Z",
  patty: "M16 64H104Q112 64 112 71Q112 79 104 79H16Q8 79 8 71Q8 64 16 64Z",
  lettuce: "M8 52H112C114 62 104 66 98 60C92 70 82 70 76 61C70 71 60 71 54 61C48 71 38 70 32 60C26 68 8 66 8 52Z",
  topBun: "M12 46C12 24 34 12 60 12C86 12 108 24 108 46Q108 50 104 50H16Q12 50 12 46Z",
  blueScoop: "M20 52C14 34 26 18 42 20C58 20 66 34 62 50C64 60 54 62 50 58C44 66 34 66 30 58C24 62 18 60 20 52Z",
  pinkScoop: "M56 50C50 30 62 12 80 14C98 16 106 32 100 50C102 60 92 62 88 58C82 66 72 66 68 58C62 62 56 60 56 50Z",
  house: "M60 8Q64 8 67 11L106 44Q111 49 107 54Q104 57 98 56V94Q98 102 90 102H30Q22 102 22 94V56Q16 57 13 54Q9 49 14 44L53 11Q56 8 60 8Z",
  leafBall: "M29 64A22 22 0 1 1 28.9 64Z",
  whiteBall: "M60 34A22 22 0 1 1 59.9 34Z",
  pinkBall: "M91 4A22 22 0 1 1 90.9 4Z",
  icePop: "M34 38C34 4 86 4 86 38V78Q86 82 82 82H38Q34 82 34 78Z",
  cookie: "M60 10C76 10 74 26 86 24C88 38 104 34 106 50C110 78 88 102 60 102C34 102 14 82 14 56C14 30 34 10 60 10Z",
  croissant: "M8 84C2 52 26 20 60 20C94 20 118 52 112 84C110 94 98 94 94 84C88 68 76 62 60 62C44 62 32 68 26 84C22 94 10 94 8 84Z",
  bigRice: "M60 6C75 6 84 21 94 39C104 57 116 73 116 88C116 103 103 108 60 108C17 108 4 103 4 88C4 73 16 57 26 39C36 21 45 6 60 6Z",
  bigRing: "M60 6A50 50 0 1 1 59.9 6Z",
};

const LEVEL_SHAPES = {
  rice: "M60 8C74 8 82 22 92 40C102 58 114 74 114 87C114 101 102 106 60 106C18 106 6 101 6 87C6 74 18 58 28 40C38 22 46 8 60 8Z",
  nori: "M26 58H94V105Q60 108 26 105Z",
};

function Fill({ d, color, shift = 3 }: { d: string; color: string; shift?: number }) {
  return <path d={d} fill={color} transform={shift ? `translate(${shift} ${shift})` : undefined} />;
}

function Stroke({ d, color, width }: { d: string; color: string; width: number }) {
  return <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />;
}

function Outline({ d }: { d: string }) {
  return <Stroke d={d} color={INK} width={OUTLINE_WIDTH} />;
}

function Speck({ d }: { d: string }) {
  return <Stroke d={d} color={INK} width={SPECK_WIDTH} />;
}

function Dash({ d, color }: { d: string; color: string }) {
  return <Stroke d={d} color={color} width={DASH_WIDTH} />;
}

function Dot({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return <circle cx={x} cy={y} r={r} fill={color} stroke={INK} strokeWidth={OUTLINE_WIDTH} strokeLinejoin="round" />;
}

type LabelSpot = { y: number; size: number; color: string };

function Label({ spot, children }: { spot: LabelSpot; children: string }) {
  return (
    <text
      x="60"
      y={spot.y}
      textAnchor="middle"
      fontSize={spot.size}
      fill={spot.color}
      className="pointer-events-none select-none font-[family-name:var(--font-heading)] font-extrabold [-webkit-touch-callout:none] [-webkit-user-select:none]"
    >
      {children}
    </text>
  );
}

export const SNACKS = {
  onigiri: (
    <>
      <Fill d={SHAPES.rice} color={SNACK_COLORS.white} />
      <Fill d="M38 64H82V103Q60 105 38 103Z" color={SNACK_COLORS.teal} />
      <Outline d={SHAPES.rice} />
      <Outline d="M38 103V64H82V103" />
      <Speck d="M50 30l3-3M66 24l2 4M59 41l4-1M76 43l-2 4M43 48l1 4" />
    </>
  ),
  donut: (
    <>
      <Fill d={SHAPES.donutRing} color={SNACK_COLORS.tan} />
      <Fill d="M60 9C88 9 107 28 107 54C107 65 99 63 96 71C93 79 84 73 78 81C71 90 62 81 53 86C43 91 38 79 30 78C20 77 13 66 13 54C13 28 34 9 60 9Z" color={SNACK_COLORS.pink} />
      <Outline d={SHAPES.donutRing} />
      <Outline d="M13 56C14 68 21 77 30 78C38 79 43 91 53 86C62 81 71 90 78 81C84 73 93 79 96 71C99 63 106 65 107 55" />
      <Dot x={60} y={54} r={15} color={INK} />
      <Dash d="M34 34l6 5M88 42l-7 3" color={SNACK_COLORS.white} />
      <Dash d="M60 23l8-1M30 57l3 8" color={SNACK_COLORS.navy} />
      <Dash d="M84 61l5 5" color={SNACK_COLORS.yellow} />
    </>
  ),
  bento: (
    <>
      <Fill d={SHAPES.bentoBox} color={SNACK_COLORS.blue} />
      <Fill d="M22 34H56V84H22Z" color={SNACK_COLORS.white} />
      <Fill d="M66 34H98V54H66Z" color={SNACK_COLORS.yellow} />
      <Fill d="M66 64H98V84H66Z" color={SNACK_COLORS.leaf} />
      <Outline d={SHAPES.bentoBox} />
      <Outline d="M22 34H56V84H22ZM66 34H98V54H66ZM66 64H98V84H66Z" />
      <Speck d="M32 45l3 2M46 42l-1 4M39 57l4-1M31 67l2 3M46 72l-3 2" />
      <Dash d="M76 44H88" color={SNACK_COLORS.orange} />
    </>
  ),
  pudding: (
    <>
      <Fill d="M34 32H86L102 92H18Z" color={SNACK_COLORS.yellow} />
      <Fill d="M34 32C40 24 80 24 86 32L91 50C84 58 78 48 70 54C62 60 56 48 48 54C40 60 34 54 29 50Z" color={SNACK_COLORS.brown} />
      <Outline d="M34 32C40 24 80 24 86 32L102 92C96 100 24 100 18 92ZM29 50C34 54 40 60 48 54C56 48 62 60 70 54C78 48 84 58 91 50M5 99C30 107 90 107 115 99" />
      <Fill d={SHAPES.cream} color={SNACK_COLORS.white} shift={0} />
      <Outline d={SHAPES.cream} />
    </>
  ),
  taiyaki: (
    <>
      <Fill d={SHAPES.fish} color={SNACK_COLORS.tan} />
      <Outline d={SHAPES.fish} />
      <Outline d="M42 36C50 48 50 70 40 82" />
      <Outline d="M60 46C66 48 66 56 60 58M60 62C66 64 66 72 60 74M74 54C80 56 80 64 74 66" />
      <Dot x={26} y={51} r={3.4} color={INK} />
    </>
  ),
  burger: (
    <>
      <Fill d={SHAPES.bottomBun} color={SNACK_COLORS.tan} />
      <Fill d={SHAPES.patty} color={SNACK_COLORS.brown} />
      <Fill d={SHAPES.lettuce} color={SNACK_COLORS.leaf} />
      <Fill d={SHAPES.topBun} color={SNACK_COLORS.tan} />
      <Outline d={SHAPES.bottomBun} />
      <Outline d={SHAPES.patty} />
      <Fill d={SHAPES.lettuce} color={SNACK_COLORS.leaf} shift={0} />
      <Outline d={SHAPES.lettuce} />
      <Outline d={SHAPES.topBun} />
      <Dash d="M40 28l5 -2M62 23l5 1M82 32l4 3" color={SNACK_COLORS.cream} />
    </>
  ),
  cone: (
    <>
      <Fill d="M36 58L60 107L84 58Z" color={SNACK_COLORS.yellow} />
      <Outline d="M37 58L60 107L83 58M47 78L74 62M55 95L80 70" />
      <Fill d={SHAPES.blueScoop} color={SNACK_COLORS.blue} />
      <Outline d={SHAPES.blueScoop} />
      <Fill d={SHAPES.pinkScoop} color={SNACK_COLORS.pink} shift={0} />
      <Outline d={SHAPES.pinkScoop} />
      <Dash d="M30 34Q33 29 38 29M70 28Q73 23 78 23" color={SNACK_COLORS.white} />
    </>
  ),
  house: (
    <>
      <Fill d={SHAPES.house} color={SNACK_COLORS.brown} />
      <path d="M60 24L86 47V90H34V47Z" fill={SNACK_COLORS.cream} stroke={SNACK_COLORS.cream} strokeWidth="6" strokeLinejoin="round" />
      <Outline d={SHAPES.house} />
      <Fill d="M48 54H72V76H48Z" color={SNACK_COLORS.yellow} />
      <Outline d="M48 54H72V76H48ZM60 54V76M48 65H72" />
    </>
  ),
  dango: (
    <>
      <Outline d="M6 109L114 4" />
      <Fill d={SHAPES.leafBall} color={SNACK_COLORS.leaf} shift={0} />
      <Outline d={SHAPES.leafBall} />
      <Fill d={SHAPES.whiteBall} color={SNACK_COLORS.white} shift={0} />
      <Outline d={SHAPES.whiteBall} />
      <Fill d={SHAPES.pinkBall} color={SNACK_COLORS.pink} shift={0} />
      <Outline d={SHAPES.pinkBall} />
      <Dash d="M81 21Q83 15 89 14" color={SNACK_COLORS.white} />
      <Dash d="M19 81Q21 75 27 74" color={SNACK_COLORS.white} />
    </>
  ),
  ice: (
    <>
      <Fill d="M53 82H67V102Q60 109 53 102Z" color={SNACK_COLORS.tan} />
      <Fill d={SHAPES.icePop} color={SNACK_COLORS.red} />
      <Fill d="M34 60H86V78Q86 82 82 82H38Q34 82 34 78Z" color={SNACK_COLORS.leaf} shift={0} />
      <Fill d="M34 54H86V63H34Z" color={SNACK_COLORS.cream} shift={0} />
      <Outline d={SHAPES.icePop} />
      <Outline d="M53 82V102Q60 109 67 102V82" />
      <Dash d="M50 32v3M69 28v3M60 43v3" color={INK} />
    </>
  ),
  cookie: (
    <>
      <Fill d={SHAPES.cookie} color={SNACK_COLORS.brown} />
      <Outline d={SHAPES.cookie} />
      <Dot x={42} y={38} r={6} color={SNACK_COLORS.cream} />
      <Dot x={66} y={52} r={7} color={SNACK_COLORS.yellow} />
      <Dot x={38} y={68} r={7} color={SNACK_COLORS.yellow} />
      <Dot x={72} y={80} r={6} color={SNACK_COLORS.cream} />
    </>
  ),
  croissant: (
    <>
      <Fill d={SHAPES.croissant} color={SNACK_COLORS.orange} />
      <Outline d={SHAPES.croissant} />
      <Outline d="M42 24Q38 44 44 65M78 24Q82 44 76 65M18 48Q28 56 34 72M102 48Q92 56 86 72" />
      <Dash d="M54 31Q60 29 67 31" color={SNACK_COLORS.cream} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type SnackName = keyof typeof SNACKS;

const LETTERED_SNACKS: Partial<Record<SnackName, { art: ReactNode; label: LabelSpot }>> = {
  onigiri: {
    art: (
      <>
        <Fill d={SHAPES.bigRice} color={SNACK_COLORS.white} />
        <Fill d="M28 60H92V107Q60 109 28 107Z" color={SNACK_COLORS.teal} />
        <Outline d={SHAPES.bigRice} />
        <Outline d="M28 107V60H92V107" />
        <Speck d="M48 24l3-3M67 19l2 4M57 38l4-1M76 37l-2 4M41 44l1 4M82 50l3 1M60 50l2 3" />
      </>
    ),
    label: { y: 95, size: 33, color: SNACK_COLORS.white },
  },
  donut: {
    art: (
      <>
        <Fill d={SHAPES.bigRing} color={SNACK_COLORS.tan} />
        <Fill d="M60 7C90 7 109 27 109 54C109 66 100 64 97 72C94 80 85 74 79 82C72 91 62 82 53 87C43 92 37 80 29 79C19 78 11 67 11 54C11 27 32 7 60 7Z" color={SNACK_COLORS.pink} />
        <Outline d={SHAPES.bigRing} />
        <Outline d="M11 57C12 69 20 78 29 79C38 80 43 92 53 87C62 82 72 91 79 82C85 74 94 80 97 72C100 64 108 66 109 56" />
        <Dash d="M28 34l6 4M94 40l-6 4M39 72l5-4" color={SNACK_COLORS.white} />
        <Dash d="M57 17l8-1M20 55l3 7M88 62l5 4" color={SNACK_COLORS.navy} />
        <Dash d="M80 22l5 4M33 22l5-2" color={SNACK_COLORS.yellow} />
        <Dot x={60} y={54} r={24} color={SNACK_COLORS.white} />
      </>
    ),
    label: { y: 61.5, size: 20.5, color: INK },
  },
};

export const EXAM_SNACKS: Record<ExamId, { snack: SnackName; tile: string }> = {
  jlpt: { snack: "onigiri", tile: "#FFCBDD" },
  toeic: { snack: "donut", tile: "#FFF3C4" },
  itpassport: { snack: "bento", tile: "#FFE49A" },
  eiken: { snack: "pudding", tile: "#BFE6E0" },
};

export function Snack({ name, className = "w-full" }: { name: SnackName; className?: string }) {
  return (
    <svg viewBox={VIEW_BOX} aria-hidden className={`wasure-sticker block overflow-visible ${className}`}>
      {SNACKS[name]}
    </svg>
  );
}

export function SnackTile({ exam, className = "size-[68px]" }: { exam: ExamId; className?: string }) {
  const { snack, tile } = EXAM_SNACKS[exam];
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-[22px] ${className}`} style={{ backgroundColor: tile }}>
      <Snack name={snack} className="w-[78%]" />
    </span>
  );
}

function LevelTag({ label }: { label: string }) {
  const width = 24 + label.length * 15;
  return (
    <>
      <rect x={60 - width / 2} y="70" width={width} height="36" rx="18" fill={SNACK_COLORS.white} stroke={INK} strokeWidth={OUTLINE_WIDTH} strokeLinejoin="round" />
      <Label spot={{ y: 97, size: 25, color: INK }}>{label}</Label>
    </>
  );
}

export function ExamSnack({ exam, label, className = "w-full" }: { exam: ExamId; label: string; className?: string }) {
  const { snack } = EXAM_SNACKS[exam];
  const lettered = LETTERED_SNACKS[snack];
  return (
    <svg viewBox={VIEW_BOX} aria-hidden className={`wasure-sticker block overflow-visible ${className}`}>
      {lettered?.art ?? SNACKS[snack]}
      {label && (lettered ? <Label spot={lettered.label}>{label}</Label> : <LevelTag label={label} />)}
    </svg>
  );
}

function LevelRice({ label }: { label: string }) {
  return (
    <>
      <Fill d={LEVEL_SHAPES.rice} color={LEVEL_RICE} shift={4} />
      <path d={LEVEL_SHAPES.nori} fill={SNACK_COLORS.teal} transform="translate(2 1)" />
      <path d={`${LEVEL_SHAPES.rice} M26 105V58H94V105`} fill="none" stroke={INK} strokeWidth={LEVEL_OUTLINE_WIDTH} strokeLinejoin="round" />
      <Label spot={{ y: 94, size: 33, color: SNACK_COLORS.white }}>{label}</Label>
    </>
  );
}

function LevelRing({ label, index }: { label: string; index: number }) {
  return (
    <>
      <circle cx="64" cy="60" r="50" fill={LEVEL_RINGS[index % LEVEL_RINGS.length]} />
      <circle cx="60" cy="56" r="50" fill="none" stroke={INK} strokeWidth={LEVEL_OUTLINE_WIDTH} />
      <circle cx="60" cy="56" r="34" fill={SNACK_COLORS.white} stroke={INK} strokeWidth="4" />
      <Label spot={{ y: 66, size: 28, color: INK }}>{label}</Label>
    </>
  );
}

export function LevelSnack({ exam, label, index, className = "w-full" }: { exam: ExamId; label: string; index: number; className?: string }) {
  return (
    <svg viewBox={VIEW_BOX} aria-hidden className={`wasure-sticker block overflow-visible ${className}`}>
      {EXAM_SNACKS[exam].snack === "onigiri" ? <LevelRice label={label} /> : <LevelRing label={label} index={index} />}
    </svg>
  );
}
