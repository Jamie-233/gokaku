export const THEMES = ["zen", "pop", "arcade"] as const;

export type ThemeId = (typeof THEMES)[number];

export const DEFAULT_THEME: ThemeId = "zen";

export const THEME_STORAGE_KEY = "gokaku:theme:v1";

export function parseTheme(value: unknown): ThemeId {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value)
    ? (value as ThemeId)
    : DEFAULT_THEME;
}

export const THEME_SWATCHES: Record<ThemeId, { bg: string; card: string; accent: string; border: string }> = {
  zen: { bg: "#faf8f4", card: "#ffffff", accent: "#ff7a3d", border: "#d8d4cc" },
  pop: { bg: "#fffdf7", card: "#ffb703", accent: "#ff7a3d", border: "#1c2333" },
  arcade: { bg: "#0f131f", card: "#171d2e", accent: "#ff8a4c", border: "#3d4c70" },
};

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="zen"&&t!=="pop"&&t!=="arcade")t="${DEFAULT_THEME}";document.documentElement.dataset.theme=t;document.documentElement.classList.toggle("dark",t==="arcade");}catch(e){document.documentElement.dataset.theme="${DEFAULT_THEME}";}})();`;
