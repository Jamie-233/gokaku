const BLANK = /（[\s\u3000]+）|\(\s+\)|_{3,}|-{4,}/;

export type SplitStem = { before: string; after: string };

export function splitAtBlank(stem: string): SplitStem | null {
  const match = BLANK.exec(stem);
  if (!match) return null;
  return { before: stem.slice(0, match.index), after: stem.slice(match.index + match[0].length) };
}
