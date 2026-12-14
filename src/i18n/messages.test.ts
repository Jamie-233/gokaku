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

function loadKeys(segments: string[]): string[] {
  const file = join(process.cwd(), ...segments);
  return keyPaths(JSON.parse(readFileSync(file, "utf8"))).sort();
}

describe("messages", () => {
  const [reference, ...others] = routing.locales;

  it.each(others)(`%s has the same keys as ${reference}`, (locale) => {
    expect(loadKeys(["messages", `${locale}.json`])).toEqual(loadKeys(["messages", `${reference}.json`]));
  });

  it.each(others)(`studyLoop/%s has the same keys as studyLoop/${reference}`, (locale) => {
    expect(loadKeys(["messages", "studyLoop", `${locale}.json`])).toEqual(
      loadKeys(["messages", "studyLoop", `${reference}.json`]),
    );
  });
});
