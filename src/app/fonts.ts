import { Be_Vietnam_Pro, Noto_Sans_JP } from "next/font/google";

const vietnameseFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vi",
});

const japaneseFont = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jp",
  preload: false,
});

export const FONT_VARIABLES = `${vietnameseFont.variable} ${japaneseFont.variable}`;
