import type { MarkupNode } from "../content/markup.ts";
import type { LanguageCode } from "../i18n/languages.ts";

export type TermKey = { key: string; id: string };

export type LinkedNodes = { id: string | null; nodes: MarkupNode[] };

type Unit = { plain: string; node: MarkupNode };

type Match = { id: string; start: number; end: number };

const POINT_TAG = "point:";
const GAP = "〜";
const MIN_KEY_LENGTH = 2;
const AMBIGUOUS_LENGTH = 3;
const KANA = /[\u3041-\u3096\u30a1-\u30faー]/;
const KANJI = /[\u4e00-\u9fff々]/;
const KANA_ONLY = /^[\u3041-\u3096\u30a1-\u30faー]+$/;
const WORD_CHARACTER = /[\p{L}\p{N}ー々]/u;
const OPENS_TERM = /[「『“"‘'(（＋+〜・／/]/;
const CLOSES_TERM = /[」』”"’')）＋+〜・／/]/;

export function pointTag(entryId: string): string {
  return `${POINT_TAG}${entryId}`;
}

export function pointsOf(tags: readonly string[]): string[] {
  return tags.filter((tag) => tag.startsWith(POINT_TAG)).map((tag) => tag.slice(POINT_TAG.length));
}

export function plainText(nodes: readonly MarkupNode[]): string {
  return nodes
    .map((node) => (node.kind === "text" ? node.text : node.kind === "ruby" ? node.base : plainText(node.children)))
    .join("");
}

function withSameGaps(text: string): string {
  return text.replace(/[～…]/g, GAP);
}

function withOptionalParts(form: string): string[] {
  const part = /（([^（）]*)）/.exec(form);
  if (!part) return [form];
  const without = form.replace(part[0], "");
  const forms = KANA_ONLY.test(part[1]) ? [without, form.replace(part[0], part[1])] : [without];
  return forms.flatMap(withOptionalParts);
}

function isDistinctivePart(part: string): boolean {
  return part.length > AMBIGUOUS_LENGTH || (part.length === AMBIGUOUS_LENGTH && KANJI.test(part));
}

function keysOfForm(form: string): string[] {
  const parts = form
    .split(GAP)
    .map((part) => part.replace(/[、。\s]/g, ""))
    .filter((part) => part !== "" && !/[＋+]/.test(part));
  if (parts.length <= 1) return parts.filter((part) => part.length >= MIN_KEY_LENGTH);
  return [parts.join(GAP), ...parts.filter(isDistinctivePart)];
}

export function patternKeys(pattern: string): string[] {
  const forms = withSameGaps(pattern).split(/[／/]/);
  const complete = forms[0].includes(GAP) ? forms.filter((form) => form.includes(GAP)) : forms;
  return [...new Set(complete.flatMap(withOptionalParts).flatMap(keysOfForm))];
}

function standsAlone(text: string, start: number, key: string, language: LanguageCode): boolean {
  const before = text[start - 1] ?? "";
  const after = text[start + key.length] ?? "";
  const quoted = OPENS_TERM.test(before) && CLOSES_TERM.test(after);
  if (quoted) return true;
  if (language === "ja") return false;
  if (KANA_ONLY.test(key)) {
    if (key.length <= AMBIGUOUS_LENGTH) return !WORD_CHARACTER.test(before) && !WORD_CHARACTER.test(after);
    return !KANA.test(before) && !KANA.test(after);
  }
  if (language === "zh" && !KANA.test(key)) return KANA.test(before) !== KANA.test(after) && !KANJI.test(before) && !KANJI.test(after);
  const joins = (neighbour: string, edge: string) =>
    (KANA.test(neighbour) && KANA.test(edge)) || (KANJI.test(neighbour) && (language !== "zh" || KANJI.test(edge)));
  return !joins(before, key[0]) && !joins(after, key[key.length - 1]);
}

function findTerms(original: string, language: LanguageCode, keys: readonly TermKey[]): Match[] {
  const text = withSameGaps(original);
  const found: Match[] = [];
  for (const { key, id } of keys) {
    for (let start = text.indexOf(key); start !== -1; start = text.indexOf(key, start + 1)) {
      if (standsAlone(text, start, key, language)) found.push({ id, start, end: start + key.length });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Match[] = [];
  const linked = new Set<string>();
  for (const match of found) {
    if (linked.has(match.id) || match.start < (kept.at(-1)?.end ?? 0)) continue;
    kept.push(match);
    linked.add(match.id);
  }
  return kept;
}

export function termIdsIn(text: string, language: LanguageCode, keys: readonly TermKey[]): string[] {
  return findTerms(text, language, keys).map((match) => match.id);
}

function joinText(nodes: MarkupNode[], node: MarkupNode): MarkupNode[] {
  const last = nodes.at(-1);
  if (node.kind !== "text" || last?.kind !== "text") return [...nodes, node];
  return [...nodes.slice(0, -1), { kind: "text", text: last.text + node.text }];
}

export function linkTerms(nodes: readonly MarkupNode[], language: LanguageCode, keys: readonly TermKey[]): LinkedNodes[] {
  const units: Unit[] = nodes.flatMap((node) =>
    node.kind === "text" ? node.text.split("").map((char): Unit => ({ plain: char, node: { kind: "text", text: char } })) : [{ plain: plainText([node]), node }],
  );
  const edges = new Set<number>([0]);
  let length = 0;
  for (const unit of units) edges.add((length += unit.plain.length));
  const matches = findTerms(plainText(nodes), language, keys).filter(({ start, end }) => edges.has(start) && edges.has(end));

  const linked: LinkedNodes[] = [];
  let at = 0;
  let open: Match | null = null;
  for (const unit of units) {
    const match: Match | null = matches.find(({ start, end }) => at >= start && at < end) ?? null;
    if (linked.length === 0 || match !== open) linked.push({ id: match?.id ?? null, nodes: [] });
    const current = linked[linked.length - 1];
    current.nodes = joinText(current.nodes, unit.node);
    open = match;
    at += unit.plain.length;
  }
  return linked;
}
