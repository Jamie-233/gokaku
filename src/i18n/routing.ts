import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["vi", "zh", "en"],
  defaultLocale: "vi",
  localePrefix: "as-needed",
});
