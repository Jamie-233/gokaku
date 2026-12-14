import { isLanguageCode } from "@/i18n/languages";

export const ADMIN_PATH = "/admin";

export const ADMIN_SECTIONS = [
  { key: "overview", href: ADMIN_PATH },
  { key: "questions", href: `${ADMIN_PATH}/questions` },
  { key: "study", href: `${ADMIN_PATH}/study` },
  { key: "import", href: `${ADMIN_PATH}/import` },
  { key: "tts", href: `${ADMIN_PATH}/tts` },
  { key: "growth", href: `${ADMIN_PATH}/growth` },
  { key: "ai", href: `${ADMIN_PATH}/ai` },
  { key: "users", href: `${ADMIN_PATH}/users` },
  { key: "social", href: `${ADMIN_PATH}/social` },
  { key: "schedule", href: `${ADMIN_PATH}/schedule` },
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number]["key"];

export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_PATH || pathname.startsWith(`${ADMIN_PATH}/`);
}

export function legacyAdminTarget(pathname: string): string | null {
  const [, locale, ...rest] = pathname.split("/");
  if (!locale || !isLanguageCode(locale)) return null;
  const remainder = `/${rest.join("/")}`;
  return isAdminPath(remainder) ? remainder : null;
}
