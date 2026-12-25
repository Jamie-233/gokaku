import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { BRAND_MARK_FILE } from "./files.ts";

it("points to a brand mark that is in the repository", () => {
  expect(existsSync(BRAND_MARK_FILE)).toBe(true);
});
