const INK = "#222222";
const ORANGE = "#FF7A3D";
const MOUTH = "#2A1E1E";
const PINK = "#FF48B0";
const TEAL = "#00838A";
const BLUE = "#2F5AA8";
const SPARK = "#FFD23F";
const DROP = "#6FC3EA";
const BODY =
  "M118 42 C162 40 192 72 195 112 C198 152 186 188 158 201 C138 210 98 211 79 200 C52 186 41 150 46 108 C50 70 78 44 118 42 Z";
const NAP_BODY = "M150 88 C202 86 240 106 241 140 C242 172 210 184 150 184 C90 184 58 172 59 140 C60 106 98 90 150 88 Z";
const CURL = "M114 43 C108 31 118 22 126 28 C131 33 125 39 120 35";

export type WasureActionPose = "juggle" | "chase" | "kick" | "nap";

function Body() {
  return (
    <>
      <path d={BODY} fill={ORANGE} transform="translate(4 3)" />
      <path className="wasure-curl" d={CURL} stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
      <path d={BODY} stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />
    </>
  );
}

function Hand({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r="6" fill={ORANGE} stroke={INK} strokeWidth="3" />;
}

function Tile({ x, y, size = 34, label, color }: { x: number; y: number; size?: number; label: string; color: string }) {
  return (
    <>
      <rect x={x} y={y} width={size} height={size} rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="3" />
      <text
        x={x + size / 2}
        y={y + size / 2 + size * 0.03}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={size * 0.62}
        fontWeight="900"
        fill={color}
      >
        {label}
      </text>
    </>
  );
}

function Juggle() {
  return (
    <svg viewBox="0 -64 240 296" fill="none">
      <ellipse cx="120" cy="224" rx="52" ry="5" fill={INK} opacity="0.1" />
      <g className="wasure-hop">
        <Body />
        <path d="M60 116 C44 100 38 82 42 64 M180 114 C196 98 202 80 198 62" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <Hand x={42} y={60} />
        <Hand x={198} y={58} />
        <path d="M100 205 L98 216 M140 205 L142 216" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <ellipse cx="95" cy="219" rx="8" ry="4" fill={INK} />
        <ellipse cx="145" cy="219" rx="8" ry="4" fill={INK} />
        <path d="M80 88 C85 76 98 76 103 88 M137 86 C142 74 155 74 160 86" stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
        <path d="M64 100 C90 109 150 108 177 97 C173 132 149 149 121 149 C92 149 68 135 64 100 Z" fill={MOUTH} stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />
        <path d="M98 141 C106 129 136 129 144 140 C136 148 106 148 98 141 Z" fill={PINK} />
        <path d="M103 106 L117 107.5 L116 119 C111 121 106 121 103 118 Z" fill="#FFFFFF" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <ellipse cx="64" cy="118" rx="7" ry="4" fill={PINK} opacity="0.6" />
        <ellipse cx="178" cy="116" rx="7" ry="4" fill={PINK} opacity="0.6" />
      </g>
      <g className="wasure-juggle">
        <Tile x={22} y={-14} label="あ" color={BLUE} />
      </g>
      <g className="wasure-juggle [animation-delay:-0.45s]">
        <Tile x={103} y={-56} label="A" color={TEAL} />
      </g>
      <g className="wasure-juggle [animation-delay:-0.9s]">
        <Tile x={184} y={-14} label="字" color={BLUE} />
      </g>
    </svg>
  );
}

function Chase() {
  return (
    <svg viewBox="0 20 350 214" fill="none">
      <ellipse cx="128" cy="224" rx="50" ry="5" fill={INK} opacity="0.1" />
      <path d="M8 104 L34 104 M2 126 L28 126 M12 148 L36 148" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity="0.45" />
      <g className="wasure-run">
        <g transform="rotate(10 120 130)">
          <Body />
          <path d="M78 66 L100 73 M162 64 L140 71" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          <circle cx="92" cy="86" r="9" fill={INK} />
          <circle cx="149" cy="84" r="9" fill={INK} />
          <circle cx="89" cy="82" r="3.2" fill="#FFFFFF" />
          <circle cx="146" cy="80" r="3.2" fill="#FFFFFF" />
          <path d="M100 118 C108 109 134 109 142 118 C134 128 108 128 100 118 Z" fill={MOUTH} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M108 113 L117 114 L116 121 L108 120 Z" fill="#FFFFFF" />
          <path className="wasure-drool" d="M139 123 C138 132 138 138 142 141" stroke={DROP} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M56 140 C44 148 36 154 32 164" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <Hand x={30} y={166} />
          <path d="M188 124 C204 120 214 112 220 102" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M222 96 L222 58 M213 58 L231 58 M213 58 L213 44 M222 58 L222 42 M231 58 L231 44" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <Hand x={222} y={100} />
        </g>
        <path d="M108 204 L90 212 M144 202 L162 214" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <ellipse cx="85" cy="215" rx="8" ry="4" fill={INK} />
        <ellipse cx="167" cy="217" rx="8" ry="4" fill={INK} />
      </g>
      <g className="wasure-flee">
        <rect x="256" y="128" width="84" height="44" rx="9" fill="#FFFFFF" stroke={INK} strokeWidth="3" />
        <text x="298" y="152" textAnchor="middle" dominantBaseline="middle" fontSize="20" fontWeight="900" fill={BLUE}>
          ことば
        </text>
        <path d="M278 172 L272 186 M318 172 L324 186" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <path d="M268 187 L276 187 M320 187 L328 187" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
        <path d="M340 116 C336 108 338 102 344 100 C346 106 346 112 340 116 Z" fill={DROP} stroke={INK} strokeWidth="2" />
      </g>
    </svg>
  );
}

function Kick() {
  return (
    <svg viewBox="0 20 330 214" fill="none">
      <ellipse cx="112" cy="224" rx="48" ry="5" fill={INK} opacity="0.1" />
      <g className="wasure-kick">
        <g transform="rotate(-10 120 130)">
          <Body />
          <path d="M78 68 L102 78 M164 66 L140 76" stroke={INK} strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="92" cy="90" r="7" fill={INK} />
          <circle cx="149" cy="88" r="7" fill={INK} />
          <path d="M96 116 C110 132 134 132 148 114 C132 122 112 122 96 116 Z" fill={MOUTH} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M112 119 L122 120 L121 127 L112 126 Z" fill="#FFFFFF" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M52 118 C40 106 34 94 36 82" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <Hand x={36} y={78} />
          <path d="M190 134 C202 130 210 122 212 112" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <Hand x={212} y={108} />
        </g>
        <path d="M96 204 L92 217" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <ellipse cx="88" cy="219" rx="8" ry="4" fill={INK} />
        <path d="M140 204 C160 214 182 214 202 200" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <ellipse cx="208" cy="196" rx="9" ry="4.5" fill={INK} transform="rotate(-30 208 196)" />
      </g>
      <path d="M220 200 L226 190 L230 200 L240 196 L232 204 L240 212 L228 208 L224 218 L222 208 L212 210 Z" fill={SPARK} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <g className="wasure-fly">
        <Tile x={244} y={160} label="A" color={TEAL} />
      </g>
      <path d="M232 156 L222 148 M236 170 L224 168" stroke={INK} strokeWidth="2.6" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

function Nap() {
  return (
    <svg viewBox="0 30 300 172" fill="none">
      <ellipse cx="150" cy="190" rx="96" ry="6" fill={INK} opacity="0.1" />
      <g className="wasure-breathe">
        <path d={NAP_BODY} fill={ORANGE} transform="translate(4 3)" />
        <path d={NAP_BODY} stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />
        <path d="M146 87 C140 75 150 66 158 72 C163 77 157 83 152 79" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        <path d="M104 118 C111 124 121 124 128 118 M172 116 C179 122 189 122 196 116" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M140 140 C146 146 156 146 162 140" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
        <ellipse cx="96" cy="134" rx="8" ry="4" fill={PINK} opacity="0.6" />
        <ellipse cx="206" cy="132" rx="8" ry="4" fill={PINK} opacity="0.6" />
        <ellipse cx="88" cy="184" rx="9" ry="4.5" fill={INK} />
        <ellipse cx="214" cy="184" rx="9" ry="4.5" fill={INK} />
      </g>
      <g fontWeight="900" fontSize="18">
        <text x="40" y="184" fill={TEAL} transform="rotate(-18 40 184)">
          a
        </text>
        <text x="252" y="186" fill={BLUE} transform="rotate(14 252 186)">
          の
        </text>
        <text x="266" y="168" fill={TEAL} fontSize="14" transform="rotate(-8 266 168)">
          e
        </text>
      </g>
      <g className="wasure-zz" fill={INK} fontWeight="800">
        <text x="214" y="82" fontSize="24">
          z
        </text>
        <text x="234" y="60" fontSize="17">
          z
        </text>
      </g>
    </svg>
  );
}

const POSES = { juggle: Juggle, chase: Chase, kick: Kick, nap: Nap } satisfies Record<WasureActionPose, () => React.JSX.Element>;

export function WasureAction({ pose, className = "" }: { pose: WasureActionPose; className?: string }) {
  const Pose = POSES[pose];
  return (
    <span aria-hidden className={`wasure-sticker pointer-events-none inline-block select-none [&>svg]:h-full [&>svg]:w-full [&>svg]:overflow-visible ${className}`}>
      <Pose />
    </span>
  );
}
