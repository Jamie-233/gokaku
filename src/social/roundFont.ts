const ROUND_CHARACTERS = /[\p{Script=Han}A-Za-z0-9]/gu;

export const ROUND_FONT = `"Chiron GoRound TC", "Noto Sans SC", sans-serif`;

export function roundFontLink(text: string): string {
  const characters = [...new Set(text.match(ROUND_CHARACTERS) ?? [])].sort().join("");
  return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@800&display=block&text=${encodeURIComponent(characters)}">`;
}
