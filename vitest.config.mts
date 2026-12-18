import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    server: { deps: { inline: ["next-intl"] } },
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
