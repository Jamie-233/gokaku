import { Baloo_2, M_PLUS_Rounded_1c } from "next/font/google";

const bodyFont = M_PLUS_Rounded_1c({
  weight: ["400", "500", "700", "800"],
  variable: "--font-round",
  preload: false,
});

const headingFont = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-round-heading",
});

export const FONT_VARIABLES = `${bodyFont.variable} ${headingFont.variable}`;
