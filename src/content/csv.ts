export type CsvParseResult =
  | { ok: true; rows: string[][] }
  | { ok: false; line: number; message: string };

export function parseCsv(text: string): CsvParseResult {
  const source = text.startsWith("﻿") ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
  let line = 1;
  let quoteOpenedOnLine = 1;

  const endField = () => {
    row.push(field);
    field = "";
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
          const next = source[index + 1];
          if (next !== undefined && next !== "," && next !== "\n" && next !== "\r") {
            return { ok: false, line, message: "unexpected character after closing quote" };
          }
        }
      } else {
        if (char === "\n") line += 1;
        field += char;
      }
      continue;
    }
    if (char === '"') {
      if (fieldStarted || field !== "") {
        return { ok: false, line, message: "quote inside unquoted field" };
      }
      inQuotes = true;
      fieldStarted = true;
      quoteOpenedOnLine = line;
    } else if (char === ",") {
      endField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      endRow();
      line += 1;
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    return { ok: false, line: quoteOpenedOnLine, message: "unterminated quoted field" };
  }
  if (field !== "" || fieldStarted || row.length > 0) endRow();

  return { ok: true, rows: rows.filter((cells) => !(cells.length === 1 && cells[0] === "")) };
}
