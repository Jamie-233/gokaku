import { LEVELS, SECTIONS, parseLevel, parseSection, type Level, type Section } from "../domain/jlpt.ts";

export type MistakeType = { level: Level; section: Section };

export function parseMistakeType(level: string | undefined, section: string | undefined): MistakeType | null {
  const parsedLevel = level ? parseLevel(level) : null;
  const parsedSection = section ? parseSection(section) : null;
  return parsedLevel && parsedSection ? { level: parsedLevel, section: parsedSection } : null;
}

export function mistakeTypes(items: readonly MistakeType[]): MistakeType[] {
  const seen = new Map<string, MistakeType>();
  for (const { level, section } of items) seen.set(`${level}:${section}`, { level, section });
  return [...seen.values()].sort(
    (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section),
  );
}

export function matchesType(item: MistakeType, type: MistakeType | null): boolean {
  return type === null || (item.level === type.level && item.section === type.section);
}

export function mistakesHref(type: MistakeType | null): string {
  return type ? `/mistakes?level=${type.level}&section=${type.section}` : "/mistakes";
}
