export type WasureMood = "neutral" | "happy" | "hungry" | "sleepy";

const INK = "#222222";
const ORANGE = "#FF7A3D";
const MOUTH = "#2A1E1E";
const BODY =
  "M118 42 C162 40 192 72 195 112 C198 152 186 188 158 201 C138 210 98 211 79 200 C52 186 41 150 46 108 C50 70 78 44 118 42 Z";

function Eyes({ mood }: { mood: WasureMood }) {
  if (mood === "happy") {
    return (
      <path
        d="M80 88 C85 76 98 76 103 88 M137 86 C142 74 155 74 160 86"
        fill="none"
        stroke={INK}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    );
  }
  if (mood === "sleepy") {
    return (
      <path
        d="M80 84 C87 89 96 89 103 84 M137 82 C144 87 153 87 160 82"
        fill="none"
        stroke={INK}
        strokeWidth="4"
        strokeLinecap="round"
      />
    );
  }
  if (mood === "hungry") {
    return (
      <>
        <path d="M78 66 L100 73 M162 64 L140 71" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <g className="wasure-eyes">
          <circle cx="92" cy="86" r="9" fill={INK} />
          <circle cx="149" cy="84" r="9" fill={INK} />
          <circle cx="89" cy="82" r="3.2" fill="#FFFFFF" />
          <circle cx="146" cy="80" r="3.2" fill="#FFFFFF" />
        </g>
      </>
    );
  }
  return (
    <>
      <path d="M80 80 C87 77 96 77 103 80 M137 78 C144 75 153 75 160 78" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
      <path className="wasure-eyes" d="M83 81 C84 89 99 89 100 81 Z M140 79 C141 87 156 87 157 79 Z" fill={INK} />
    </>
  );
}

function Mouth({ mood }: { mood: WasureMood }) {
  if (mood === "sleepy") {
    return <ellipse className="wasure-mouth" cx="121" cy="122" rx="9" ry="11" fill={MOUTH} stroke={INK} strokeWidth="3" />;
  }
  if (mood === "hungry") {
    return (
      <>
        <g className="wasure-mouth">
          <path d="M100 118 C108 109 134 109 142 118 C134 128 108 128 100 118 Z" fill={MOUTH} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M108 113 L117 114 L116 121 L108 120 Z" fill="#FFFFFF" />
        </g>
        <path className="wasure-drool" d="M139 123 C138 132 138 138 142 141" fill="none" stroke="#6FC3EA" strokeWidth="3.6" strokeLinecap="round" />
      </>
    );
  }
  return (
    <g className="wasure-mouth">
      <path
        d="M64 100 C90 109 150 108 177 97 C173 132 149 149 121 149 C92 149 68 135 64 100 Z"
        fill={MOUTH}
        stroke={INK}
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <path d="M98 141 C106 129 136 129 144 140 C136 148 106 148 98 141 Z" fill="#FF48B0" />
      <path d="M103 106 L117 107.5 L116 119 C111 121 106 121 103 118 Z" fill="#FFFFFF" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
    </g>
  );
}

export function WasureFace({
  mood = "neutral",
  body = ORANGE,
  legs = true,
  className = "size-24",
}: {
  mood?: WasureMood;
  body?: string;
  legs?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox={legs ? "30 14 180 214" : "36 18 168 196"}
      fill="none"
      className={`wasure-sticker inline-block overflow-visible ${className}`}
      aria-hidden
    >
      <path d={BODY} fill={body} transform="translate(4 3)" />
      <path className="wasure-curl" d="M114 43 C108 31 118 22 126 28 C131 33 125 39 120 35" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
      <path d={BODY} stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />
      {legs && (
        <>
          <path d="M100 205 L98 216 M140 205 L142 216" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <ellipse cx="95" cy="219" rx="8" ry="4" fill={INK} />
          <ellipse cx="145" cy="219" rx="8" ry="4" fill={INK} />
        </>
      )}
      <Eyes mood={mood} />
      <Mouth mood={mood} />
      {mood === "sleepy" && (
        <g className="wasure-zz" fill={INK}>
          <text x="172" y="56" fontSize="26" fontWeight="800">z</text>
          <text x="190" y="36" fontSize="18" fontWeight="800">z</text>
        </g>
      )}
    </svg>
  );
}
