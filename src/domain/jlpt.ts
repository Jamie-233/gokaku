export const LEVELS = ["n5", "n4", "n3", "n2", "n1"] as const;
export type Level = (typeof LEVELS)[number];

export const SECTIONS = ["VOC", "GRA", "REA", "LIS"] as const;
export type Section = (typeof SECTIONS)[number];

function parseMember<T extends string>(members: readonly T[], value: string): T | null {
  return members.find((member) => member === value) ?? null;
}

export function parseLevel(value: string): Level | null {
  return parseMember(LEVELS, value);
}

export function parseSection(value: string): Section | null {
  return parseMember(SECTIONS, value);
}
