export const INK = "#222222";

const LINE = 3.8;

const COLORS = { white: "#FFFFFF", teal: "#00757B", tan: "#EFB072", pink: "#FF8CC8", navy: "#3255A4", yellow: "#FFD978" } as const;

const LABEL_FONT = "'Baloo 2', 'M PLUS Rounded 1c', sans-serif";

export const SNACK_SIZE = { width: 120, height: 112 } as const;

function fill(path: string, color: string): string {
  return `<path d="${path}" fill="${color}" transform="translate(3 3)"/>`;
}

function line(path: string, color: string = INK, width: number = LINE): string {
  return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function text(value: string, y: number, size: number, color: string): string {
  return `<text x="60" y="${y}" text-anchor="middle" font-family="${LABEL_FONT}" font-weight="800" font-size="${size}" fill="${color}">${value}</text>`;
}

const RICE = "M60 6C75 6 84 21 94 39C104 57 116 73 116 88C116 103 103 108 60 108C17 108 4 103 4 88C4 73 16 57 26 39C36 21 45 6 60 6Z";

const SESAME = "M48 24l3-3M67 19l2 4M57 38l4-1M76 37l-2 4M41 44l1 4M82 50l3 1M60 50l2 3";

function onigiri(label: string): string {
  return (
    fill(RICE, COLORS.white) +
    fill("M28 60H92V107Q60 109 28 107Z", COLORS.teal) +
    line(RICE) +
    line("M28 107V60H92V107") +
    line(SESAME, INK, 4) +
    text(label, 96, 38, COLORS.white)
  );
}

const RING = "M60 6A50 50 0 1 1 59.9 6Z";

const ICING =
  "M60 7C90 7 109 27 109 54C109 66 100 64 97 72C94 80 85 74 79 82C72 91 62 82 53 87C43 92 37 80 29 79C19 78 11 67 11 54C11 27 32 7 60 7Z";

const ICING_EDGE = "M11 57C12 69 20 78 29 79C38 80 43 92 53 87C62 82 72 91 79 82C85 74 94 80 97 72C100 64 108 66 109 56";

function donut(label: string): string {
  const words = label.split(" ");
  const center =
    words.length === 1 ? text(label, 62, 23, INK) : text(words[0], 49, 14, INK) + text(words.slice(1).join(" "), 70, 26, INK);
  return (
    fill(RING, COLORS.tan) +
    fill(ICING, COLORS.pink) +
    line(RING) +
    line(ICING_EDGE) +
    line("M28 34l6 4M94 40l-6 4M39 72l5-4", COLORS.white, 5) +
    line("M57 17l8-1M20 55l3 7M88 62l5 4", COLORS.navy, 5) +
    line("M80 22l5 4M33 22l5-2", COLORS.yellow, 5) +
    `<circle cx="60" cy="54" r="24" fill="${COLORS.white}" stroke="${INK}" stroke-width="${LINE}"/>` +
    center
  );
}

const SNACKS = { onigiri, donut } as const;

export type SnackName = keyof typeof SNACKS;

export function snackSvg(name: SnackName, label: string): string {
  return SNACKS[name](label);
}
