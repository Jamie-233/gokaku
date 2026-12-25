export const X_LIMIT = 280;

const URL_PATTERN = /https?:\/\/\S+/g;

const X_URL_WEIGHT = 23;

function xCharWeight(codePoint: number): number {
  const light =
    codePoint <= 0x10ff ||
    (codePoint >= 0x2000 && codePoint <= 0x200d) ||
    (codePoint >= 0x2010 && codePoint <= 0x201f) ||
    (codePoint >= 0x2032 && codePoint <= 0x2037);
  return light ? 1 : 2;
}

export function xLength(text: string): number {
  const urls = text.match(URL_PATTERN) ?? [];
  const rest = text.replace(URL_PATTERN, "");
  return urls.length * X_URL_WEIGHT + [...rest].reduce((sum, char) => sum + xCharWeight(char.codePointAt(0) ?? 0), 0);
}
