import type { routing } from "@/i18n/routing";
import type messages from "../messages/en.json";
import type studyLoop from "../messages/studyLoop/en.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages & { studyLoop: typeof studyLoop };
  }
}
