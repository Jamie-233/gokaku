import { useId, type ReactNode } from "react";
import { INK, MONSTER_COLORS, SNACK_COLORS } from "./snacks";

const FIGURE = {
  body: "M118 42 C162 40 192 72 195 112 C198 152 186 188 158 201 C138 210 98 211 79 200 C52 186 41 150 46 108 C50 70 78 44 118 42 Z",
  curl: "M114 43 C108 31 118 22 126 28 C131 33 125 39 120 35",
  legs: "M100 205 L98 216 M140 205 L142 216",
  lids: "M80 80 C87 77 96 77 103 80 M137 78 C144 75 153 75 160 78",
  eyes: "M83 81 C84 89 99 89 100 81 Z M140 79 C141 87 156 87 157 79 Z",
};

const FAT_BODY = "M120 54 C178 52 216 88 218 128 C220 170 198 204 160 212 C136 218 104 218 80 212 C42 204 20 170 22 128 C24 88 62 56 120 54 Z";
const THIN_BODY = "M120 40 C140 40 154 64 156 100 C158 140 154 180 142 200 C134 210 106 210 98 200 C86 180 82 140 84 100 C86 64 100 40 120 40 Z";
const FLAT_BODY = "M40 196 C40 176 80 168 120 168 C160 168 200 176 200 196 C200 210 160 214 120 214 C80 214 40 210 40 196 Z";

const EATEN_LETTERS = [
  "M108.1 184.0Q107.8 183.1 107.3 181.9H102.5L101.8 184.0H98.0L102.2 173.1H107.7L112 184.0ZM106.4 179.5Q105.9 177.9 105.3 176.4L104.9 175.4Q104.4 176.8 103.4 179.5Z",
  "M134 168.8Q133.7 166 133 164Q132.4 162 131.4 160.3L134.7 159.8Q135.8 161.5 136.5 163.4Q137.2 165.2 137.8 168ZM126.9 169.8Q126.3 169.8 125.7 169.5Q125.2 169.2 124.8 168.6Q124.4 167.9 124.4 166.9Q124.4 165.5 124.6 164.4Q124.8 163.2 125.2 161.2L125.5 160.1L129.2 160.3Q128.7 161.9 128.5 163Q128.2 164 128 165.5Q128 165.7 128 165.8Q128 166.1 128.1 166.1Q128.3 166.1 128.9 165.5Q129.4 165 130.4 163.7Q130.6 165 130.9 165.8Q131.1 166.7 131.6 167.4Q130.8 168.4 129.4 169.1Q128.1 169.8 126.9 169.8Z",
  "M152.4 183.8H153.7V186H152.4V186.4H149.9V186H148.4V186.4H145.8V186H144.6V185.7L144 186.1Q144.5 187.6 144.5 189.4L144.4 191.8Q144.4 192.6 144.1 193.1Q143.8 193.6 143 193.8Q142.2 194.0 140.7 194.0Q140.6 193 140.4 192.3Q140.3 191.7 140.1 191L140.5 191.1Q140.7 191.1 140.9 191.1Q141.1 191.1 141.3 191.1Q141.7 191.1 141.8 191Q141.9 190.9 141.9 190.7V190.3Q141.4 190.6 140.8 190.9Q140.4 189.5 140 188.9Q141.1 188.4 141.8 187.9L141.8 187.5Q141.2 187.8 140.8 188L140.7 187.4Q140.4 186.3 140.2 185.8Q140.6 185.6 140.9 185.5Q140.5 184.8 140.0 184.4Q140.6 184.1 141.1 183.9Q141.6 183.6 142.4 183.1Q142.8 183.7 143.1 184.2L144.1 183.4L144.6 184.5V183.8H145.8V183.3H148.4V183.8H149.9V183.3H152.4ZM144.7 186.7H153.5V194.1H151.1V193.9H147.1V194.1H144.7ZM148.1 188.6H147.1V189.1H148.1ZM150.1 189.1H151.1V188.6H150.1ZM148.1 191.1H147.1V191.7H148.1ZM150.1 191.7H151.1V191.1H150.1Z",
];

const PHONE = {
  body: "M-34 300C-44 88 58 12 195 12C332 12 434 88 424 300",
  mouth: "M96 72C152 88 242 87 298 69C306 142 292 218 196 218C100 218 88 142 96 72Z",
};

const DESKTOP = {
  body: "M190 34C326 26 398 118 402 246C405 352 392 440 396 520H-6C-2 440 -15 352 -12 246C-8 118 60 42 190 34Z",
  mouth: "M22 142C110 176 282 174 368 136C376 330 334 424 196 424C56 424 12 330 22 142Z",
};

function Art({ viewBox, className, children }: { viewBox: string; className: string; children: ReactNode }) {
  return (
    <svg viewBox={viewBox} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {children}
    </svg>
  );
}

function Lines({ d, width }: { d: string; width: number }) {
  return <path d={d} stroke={INK} strokeWidth={width} />;
}

function Body({ d, width }: { d: string; width: number }) {
  return (
    <>
      <path d={d} fill={MONSTER_COLORS.body} transform="translate(4 3)" />
      <Lines d={d} width={width} />
    </>
  );
}

function Shadow({ rx, cy = 226 }: { rx: number; cy?: number }) {
  return <ellipse cx="120" cy={cy} rx={rx} ry="5" fill={INK} opacity="0.1" />;
}

function Feet({ x, y, rx, ry }: { x: number; y: number; rx: number; ry: number }) {
  return (
    <g fill={INK}>
      <ellipse cx={120 - x} cy={y} rx={rx} ry={ry} />
      <ellipse cx={120 + x} cy={y} rx={rx} ry={ry} />
    </g>
  );
}

function Cheek({ cx, cy, rx, ry, opacity }: { cx: number; cy: number; rx: number; ry: number; opacity: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={MONSTER_COLORS.tongue} opacity={opacity} />;
}

function Tooth({ d }: { d: string }) {
  return <path d={d} fill={MONSTER_COLORS.white} stroke={INK} strokeWidth="2.4" />;
}

function PhoneMonster({ className }: { className: string }) {
  const mouthId = useId();
  return (
    <Art viewBox="0 0 390 244" className={`wasure-sticker ${className}`}>
      <path d={`${PHONE.body}Z`} fill={MONSTER_COLORS.body} transform="translate(6 5)" />
      <Lines d={PHONE.body} width={4.6} />
      <Lines d="M190 12C179 -5 196 -21 210 -11C219 -3 208 8 199 1" width={4.6} />
      <path d="M122 46C123 61 150 61 151 46ZM238 44C239 59 266 59 267 44Z" fill={INK} />
      <Lines d="M115 45C126 38 148 38 158 45M231 43C242 36 264 36 274 43" width={5} />
      <Cheek cx={70} cy={78} rx={16} ry={9} opacity={0.55} />
      <Cheek cx={322} cy={76} rx={16} ry={9} opacity={0.55} />
      <clipPath id={mouthId}>
        <path d={PHONE.mouth} />
      </clipPath>
      <g clipPath={`url(#${mouthId})`}>
        <path d="M0 50H390V240H0Z" fill={MONSTER_COLORS.mouth} />
        <ellipse cx="196" cy="226" rx="78" ry="40" fill={MONSTER_COLORS.tongue} />
      </g>
      <Lines d={PHONE.mouth} width={4.6} />
      <path d="M113 78L134 82L133 98C126 101 119 100 114 97ZM264 79L280 76L280 89C276 92 269 92 266 90Z" fill={MONSTER_COLORS.white} />
    </Art>
  );
}

function DesktopMonster({ className }: { className: string }) {
  const mouthId = useId();
  return (
    <Art viewBox="0 0 390 452" className={`wasure-sticker ${className}`}>
      <path d={DESKTOP.body} fill={MONSTER_COLORS.body} transform="translate(7 5)" />
      <Lines d="M190 34C326 26 398 118 402 246C405 352 392 440 396 520M-6 520C-2 440 -15 352 -12 246C-8 118 60 42 190 34" width={5} />
      <Lines d="M184 34C172 12 194 -6 210 6C220 15 208 28 198 20" width={5} />
      <path d="M112 86C113 106 147 106 148 86ZM240 82C241 102 275 102 276 82Z" fill={INK} />
      <Lines d="M104 85C116 77 144 77 156 85M232 81C244 73 272 73 284 81" width={6} />
      <Cheek cx={50} cy={130} rx={19} ry={11} opacity={0.55} />
      <Cheek cx={341} cy={125} rx={19} ry={11} opacity={0.55} />
      <g transform="translate(195 284) scale(.93 .95) translate(-195 -284)">
        <clipPath id={mouthId}>
          <path d={DESKTOP.mouth} />
        </clipPath>
        <g clipPath={`url(#${mouthId})`}>
          <path d="M0 100H390V440H0Z" fill={MONSTER_COLORS.mouth} />
          <ellipse cx="196" cy="440" rx="112" ry="66" fill={MONSTER_COLORS.tongue} />
        </g>
        <Lines d={DESKTOP.mouth} width={5} />
        <path d="M62 153L96 161.5L95 191C85 195 73 193 65 188ZM302 160L323 154L323 174C317 178 309 178 303 176Z" fill={MONSTER_COLORS.white} />
      </g>
    </Art>
  );
}

export function HungryMonster({ label, children, className = "mx-auto w-full" }: { label: string; children?: ReactNode; className?: string }) {
  return (
    <div role="img" aria-label={label} className={`relative aspect-[390/244] max-w-[480px] lg:aspect-[390/452] lg:max-w-[500px] ${className}`}>
      <PhoneMonster className="absolute inset-0 size-full overflow-visible lg:hidden" />
      <DesktopMonster className="absolute inset-0 hidden size-full overflow-visible lg:block" />
      <div className="monster-food absolute inset-x-0 top-[36.5%] mx-auto w-[28.5%] lg:top-[45.5%] lg:w-[47%]">{children}</div>
    </div>
  );
}

export function PeekMonster({ chewing = false, className = "h-[117px] lg:h-40" }: { chewing?: boolean; className?: string }) {
  return (
    <Art viewBox="36 14 168 200" className={`wasure-sticker pointer-events-none block ${chewing ? "monster-chewing" : ""} ${className}`}>
      <path d={FIGURE.body} fill={MONSTER_COLORS.body} stroke={INK} strokeWidth="6" />
      <Lines d={FIGURE.curl} width={6} />
      <path d="M83 81 C84 91 99 91 100 81 Z M140 79 C141 89 156 89 157 79 Z" fill={INK} />
      <Lines d="M80 80H103M137 78H160" width={5} />
      <path d="M64 104 C90 113 150 112 177 101 C173 136 149 153 121 153 C92 153 68 139 64 104 Z" fill={MONSTER_COLORS.mouth} />
      <path d="M98 145 C106 131 136 131 144 144 C136 153 106 153 98 145 Z" fill={MONSTER_COLORS.tongue} />
      <path d="M102 110 L118 111 L117 125 C112 127 106 127 102 124 Z" fill={MONSTER_COLORS.white} />
    </Art>
  );
}

function FatFigure() {
  return (
    <>
      <Shadow rx={92} />
      <Body d={FAT_BODY} width={3.6} />
      <Lines d="M116 55 C110 43 120 34 128 40 C133 45 127 51 122 47" width={3.6} />
      <Lines d="M84 98 C90 103 98 103 104 98 M136 98 C142 103 150 103 156 98" width={3.6} />
      <Lines d="M96 122 C108 130 132 130 144 122" width={3.6} />
      <Tooth d="M113 127 L124 127.5 L123 135 C120 137 116 137 113 134 Z" />
      <g fill={MONSTER_COLORS.white} opacity="0.9">
        {EATEN_LETTERS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <Feet x={36} y={216} rx={12} ry={6} />
    </>
  );
}

function NormalFigure() {
  return (
    <>
      <Shadow rx={54} />
      <Body d={FIGURE.body} width={3.6} />
      <Lines d={FIGURE.curl} width={3.6} />
      <Lines d={FIGURE.legs} width={3.6} />
      <Lines d={FIGURE.lids} width={3.6} />
      <path d="M64 100 C90 109 150 108 177 97 C173 132 149 149 121 149 C92 149 68 135 64 100 Z" fill={MONSTER_COLORS.mouth} stroke={INK} strokeWidth="3.6" />
      <path d="M98 141 C106 129 136 129 144 140 C136 148 106 148 98 141 Z" fill={MONSTER_COLORS.tongue} />
      <Tooth d="M103 106 L117 107.5 L116 119 C111 121 106 121 103 118 Z" />
      <path d={FIGURE.eyes} fill={INK} />
      <Feet x={25} y={219} rx={8} ry={4} />
    </>
  );
}

function SlimmerFigure() {
  return (
    <g transform="translate(26.4 0) scale(.78 1)">
      <NormalFigure />
    </g>
  );
}

function ThinFigure() {
  return (
    <>
      <Shadow rx={36} />
      <Body d={THIN_BODY} width={3.6} />
      <Lines d="M118 41 C112 33 104 33 99 39" width={3.6} />
      <Lines d="M108 205 L106 216 M132 205 L134 216" width={3.6} />
      <Lines d="M96 72 L112 77 M144 72 L128 77" width={3.6} />
      <g fill={INK}>
        <circle cx="106" cy="88" r="7" />
        <circle cx="134" cy="88" r="7" />
      </g>
      <g fill={MONSTER_COLORS.white}>
        <circle cx="104" cy="85" r="2.5" />
        <circle cx="132" cy="85" r="2.5" />
      </g>
      <path d="M110 110 C114 105 126 105 130 110 C126 116 114 116 110 110 Z" fill={MONSTER_COLORS.mouth} stroke={INK} strokeWidth="2.4" />
      <Feet x={17} y={219} rx={7} ry={3.5} />
    </>
  );
}

const RETEST_FIGURES = [FatFigure, NormalFigure, SlimmerFigure, ThinFigure] as const;

export type RetestStep = 0 | 1 | 2 | 3;

export function RetestMonster({ step, className = "h-[172px] lg:h-[216px]" }: { step: RetestStep; className?: string }) {
  const Figure = RETEST_FIGURES[step];
  return (
    <Art viewBox="14 12 212 224" className={`wasure-sticker block ${className}`}>
      <Figure />
    </Art>
  );
}

export function ForkMonster({ className = "h-[226px] lg:h-[370px]" }: { className?: string }) {
  return (
    <Art viewBox="0 0 240 240" className={`wasure-sticker block ${className}`}>
      <Shadow rx={54} />
      <Body d={FIGURE.body} width={3.2} />
      <Lines d={FIGURE.curl} width={3.2} />
      <Lines d="M50 150 C40 146 34 138 34 132" width={3.2} />
      <Lines d="M190 150 C200 146 206 138 206 132" width={3.2} />
      <Lines d={FIGURE.legs} width={3.2} />
      <Lines d="M86 150 C74 148 62 142 55 133 M156 150 C168 148 180 141 187 132" width={3.2} />
      <Lines d={FIGURE.lids} width={3.2} />
      <Lines d="M206 126 L206 92 M199 92 L213 92 M199 92 L199 80 M206 92 L206 78 M213 92 L213 80" width={3.2} />
      <Lines d="M80 110 C100 120 140 118 162 106" width={3.2} />
      <path d="M31 124 L31 86 C39 88 43 102 38 124 Z" fill={MONSTER_COLORS.blade} stroke={INK} strokeWidth="3" />
      <path d="M86 150 C102 157 140 157 156 150 L148 184 C136 193 106 193 94 184 Z" fill={MONSTER_COLORS.white} stroke={INK} strokeWidth="3.2" />
      <path
        d="M114 164 L114 178 M110 164 L110 169 M118 164 L118 169 M110 169 C110 172 118 172 118 169 M128 164 C134 166 134 172 130 174 L130 178"
        stroke={MONSTER_COLORS.bibMark}
        strokeWidth="2.2"
        strokeLinejoin="miter"
      />
      <path d="M144 115 C146 128 160 128 161 108" fill={MONSTER_COLORS.tongue} stroke={INK} strokeWidth="2.4" strokeLinecap="butt" />
      <Tooth d="M104 116 L115 117 L114 125 C111 127 107 127 104 124 Z" />
      <path d={FIGURE.eyes} fill={INK} />
      <path d="M84 113 C83 120 83 125 86 127" stroke={MONSTER_COLORS.drool} strokeWidth="2.4" />
      <Cheek cx={58} cy={122} rx={7} ry={4} opacity={0.6} />
      <Cheek cx={184} cy={118} rx={7} ry={4} opacity={0.6} />
      <g fill={MONSTER_COLORS.body} stroke={INK} strokeWidth="3">
        <circle cx="34" cy="128" r="6" />
        <circle cx="206" cy="128" r="6" />
      </g>
      <Feet x={25} y={219} rx={8} ry={4} />
    </Art>
  );
}

export function FlatMonster({ className = "w-[270px] lg:w-[380px]" }: { className?: string }) {
  return (
    <Art viewBox="24 96 212 128" className={`wasure-sticker block ${className}`}>
      <Shadow rx={86} cy={218} />
      <Body d={FLAT_BODY} width={3.2} />
      <Lines d="M118 168 C112 160 104 160 99 166" width={3.2} />
      <Lines d="M92 181 L102 191 M102 181 L92 191 M138 181 L148 191 M148 181 L138 191" width={3.2} />
      <Lines d="M104 202 C108 198 112 206 116 202 C120 198 124 206 128 202 C132 198 136 206 138 202" width={3.2} />
      <Lines d="M186 180 C190 170 194 162 196 156" width={3.2} />
      <Lines d="M196 156 L196 112" width={3.2} />
      <path d="M196 114 C206 110 214 118 224 114 L224 132 C214 136 206 128 196 132 Z" fill={MONSTER_COLORS.white} stroke={INK} strokeWidth="3" />
      <circle cx="196" cy="156" r="6" fill={MONSTER_COLORS.body} stroke={INK} strokeWidth="3" />
    </Art>
  );
}

export function CloudEdge({ className = "" }: { className?: string }) {
  return (
    <Art viewBox="0 0 104 30" className={`absolute z-[3] block h-[30px] w-[104px] ${className}`}>
      <path d="M0 30a17 17 0 0 1 32-9a21 21 0 0 1 40-2a18 18 0 0 1 32 11Z" fill="currentColor" />
    </Art>
  );
}

function Plate({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Art viewBox="0 0 120 116" className={`wasure-sticker block overflow-visible ${className}`}>
      <circle cx="63" cy="61" r="50" fill={MONSTER_COLORS.white} />
      <circle cx="60" cy="58" r="50" stroke={INK} strokeWidth="3.8" />
      <circle cx="60" cy="58" r="38" fill={MONSTER_COLORS.plate} />
      {children}
    </Art>
  );
}

export function PlateSections({ className = "w-full" }: { className?: string }) {
  return (
    <Plate className={className}>
      <path d="M36 42L60 36L66 60L42 66Z" fill={SNACK_COLORS.blue} stroke={INK} strokeWidth="3.4" />
      <path d="M52 46H78V72H52Z" fill={MONSTER_COLORS.white} stroke={INK} strokeWidth="3.4" />
      <path d="M58 54H72M58 63H67" stroke={MONSTER_COLORS.body} strokeWidth="4.4" />
    </Plate>
  );
}

export function PlateTime({ className = "w-full" }: { className?: string }) {
  return (
    <Plate className={className}>
      <Lines d="M60 24V29M60 87V92M26 58H31M89 58H94" width={4} />
      <Lines d="M60 58V44M53 32V40Q53 44 60 44Q67 44 67 40V32M60 32V42" width={3.8} />
      <path d="M60 58L80 70Q86 70 86 64L64 54Z" fill={SNACK_COLORS.blue} stroke={INK} strokeWidth="3.4" />
      <circle cx="60" cy="58" r="4.5" fill={INK} />
    </Plate>
  );
}

export function PlateScore({ className = "w-full" }: { className?: string }) {
  return (
    <Plate className={className}>
      <g stroke={INK} strokeWidth="3.4">
        <path d="M36 60H48V80H36Z" fill={SNACK_COLORS.yellow} />
        <path d="M54 46H66V80H54Z" fill={SNACK_COLORS.mint} />
        <path d="M72 54H84V80H72Z" fill={SNACK_COLORS.pink} />
      </g>
      <path d="M31 52H40M47 52H56M63 52H72M79 52H89" stroke={MONSTER_COLORS.passLine} strokeWidth="4" />
    </Plate>
  );
}
