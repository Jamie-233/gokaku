import { Baloo_2, M_PLUS_Rounded_1c, Noto_Sans_JP } from "next/font/google";

const roundFont = M_PLUS_Rounded_1c({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-round",
});

const headingFont = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700", "800"],
  variable: "--font-round-heading",
});

const japaneseFont = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jp",
  preload: false,
});

export const FONT_VARIABLES = `${roundFont.variable} ${headingFont.variable} ${japaneseFont.variable}`;
