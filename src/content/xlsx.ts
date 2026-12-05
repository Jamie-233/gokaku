import { inflateRawSync } from "node:zlib";

export type WorkbookSheet = {
  name: string;
  rows: string[][];
};

const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;

function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("invalid xlsx archive");

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let cursor = buffer.readUInt32LE(eocdOffset + 16);

  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== CD_SIGNATURE) {
      throw new Error("corrupt zip central directory");
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith("/")) continue;
    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== LFH_SIGNATURE) {
      throw new Error("corrupt zip local header");
    }
    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    const normalizedName = name.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
    if (method === 0) {
      entries.set(normalizedName, raw);
    } else if (method === 8) {
      entries.set(normalizedName, inflateRawSync(raw));
    } else {
      throw new Error(`unsupported zip compression method ${method}`);
    }
  }
  return entries;
}

function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_, token: string) => {
    if (token === "amp") return "&";
    if (token === "lt") return "<";
    if (token === "gt") return ">";
    if (token === "quot") return '"';
    if (token === "apos") return "'";
    if (token.startsWith("#x")) return String.fromCodePoint(Number.parseInt(token.slice(2), 16));
    if (token.startsWith("#")) return String.fromCodePoint(Number.parseInt(token.slice(1), 10));
    return _;
  });
}

function readAttr(tag: string, name: string): string | null {
  const escaped = name.replace(":", "\\:");
  const match = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
  if (!match) return null;
  return decodeXmlEntities(match[1] ?? match[2] ?? "");
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function extractTextNodes(xml: string): string {
  const parts: string[] = [];
  const pattern = /<(?:[a-zA-Z0-9_]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?t>/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    parts.push(decodeXmlEntities(match[1]));
  }
  return parts.join("");
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const pattern = /<(?:[a-zA-Z0-9_]+:)?si\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?si>/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    strings.push(extractTextNodes(match[1]));
  }
  return strings;
}

function parseSheetRows(xml: string, sharedStrings: readonly string[]): string[][] {
  const rows: string[][] = [];
  const rowPattern = /<(?:[a-zA-Z0-9_]+:)?row\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowPattern.exec(xml)) !== null) {
    const cells: string[] = [];
    const cellPattern = /<(?:[a-zA-Z0-9_]+:)?c\b([^>]*)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?c>)/g;
    let cellMatch: RegExpExecArray | null;
    let fallbackIndex = 0;

    while ((cellMatch = cellPattern.exec(rowMatch[1])) !== null) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2] ?? "";
      const ref = readAttr(attrs, "r");
      const letters = ref ? /^([A-Z]+)/i.exec(ref)?.[1]?.toUpperCase() : null;
      const colIndex = letters ? columnLettersToIndex(letters) : fallbackIndex;
      fallbackIndex = colIndex + 1;

      const cellType = readAttr(attrs, "t");
      let value = "";
      if (cellType === "inlineStr") {
        value = extractTextNodes(inner);
      } else {
        const vMatch = /<(?:[a-zA-Z0-9_]+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?v>/.exec(inner);
        const raw = vMatch ? decodeXmlEntities(vMatch[1]) : "";
        if (cellType === "s") {
          const idx = Number.parseInt(raw, 10);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : "";
        } else if (cellType === "b") {
          value = raw === "1" ? "true" : "false";
        } else {
          value = raw;
        }
      }

      while (cells.length < colIndex) cells.push("");
      cells[colIndex] = value;
    }

    if (cells.some((cell) => cell.trim() !== "")) {
      rows.push(cells);
    }
  }
  return rows;
}

function resolveSheetPath(target: string): string {
  const clean = target.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = (clean.startsWith("xl/") ? clean : `xl/${clean}`).split("/");
  const resolved: string[] = [];
  for (const segment of segments) {
    if (!segment || segment === ".") continue;
    if (segment === "..") resolved.pop();
    else resolved.push(segment);
  }
  return resolved.join("/").toLowerCase();
}

export function parseXlsx(input: ArrayBuffer | Uint8Array): WorkbookSheet[] {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input instanceof ArrayBuffer ? new Uint8Array(input) : input);
  const entries = readZipEntries(buffer);

  const workbookXml = entries.get("xl/workbook.xml")?.toString("utf8");
  const relsXml = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (!workbookXml || !relsXml) throw new Error("missing workbook metadata");

  const sharedStringsXml = entries.get("xl/sharedstrings.xml")?.toString("utf8");
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];

  const relMap = new Map<string, string>();
  const relPattern = /<(?:[a-zA-Z0-9_]+:)?Relationship\b([^>]*)\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relPattern.exec(relsXml)) !== null) {
    const id = readAttr(relMatch[1], "Id");
    const target = readAttr(relMatch[1], "Target");
    if (id && target) relMap.set(id, resolveSheetPath(target));
  }

  const sheets: WorkbookSheet[] = [];
  const sheetPattern = /<(?:[a-zA-Z0-9_]+:)?sheet\b([^>]*)\/?>/g;
  let sheetMatch: RegExpExecArray | null;
  while ((sheetMatch = sheetPattern.exec(workbookXml)) !== null) {
    const name = readAttr(sheetMatch[1], "name");
    const relId = readAttr(sheetMatch[1], "r:id");
    if (!name || !relId) continue;
    const targetPath = relMap.get(relId);
    const sheetXml = targetPath ? entries.get(targetPath)?.toString("utf8") : undefined;
    if (!sheetXml) continue;
    sheets.push({ name, rows: parseSheetRows(sheetXml, sharedStrings) });
  }
  return sheets;
}
