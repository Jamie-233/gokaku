import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { routing } from "./routing";

function keyPaths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

function loadKeys(locale: string): string[] {
  const file = join(process.cwd(), "messages", `${locale}.json`);
  return keyPaths(JSON.parse(readFileSync(file, "utf8"))).sort();
}

describe("messages", () => {
  const [reference, ...others] = routing.locales;

  it.each(others)(`%s has the same keys as ${reference}`, (locale) => {
    expect(loadKeys(locale)).toEqual(loadKeys(reference));
  });
});
