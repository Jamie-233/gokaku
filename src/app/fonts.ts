import { Baloo_2, M_PLUS_Rounded_1c, Noto_Sans_JP } from "next/font/google";

const roundRegular = M_PLUS_Rounded_1c({ subsets: ["latin"], weight: "400", variable: "--font-round" });

const roundMedium = M_PLUS_Rounded_1c({ subsets: ["latin"], weight: "500", variable: "--font-round" });

const roundBold = M_PLUS_Rounded_1c({ subsets: ["latin"], weight: "700", variable: "--font-round" });

const roundExtraBold = M_PLUS_Rounded_1c({ subsets: ["latin"], weight: "800", variable: "--font-round" });

const headingFont = Baloo_2({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-round-heading",
});

const japaneseFont = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jp",
  preload: false,
});

export const FONT_VARIABLES = [roundRegular, roundMedium, roundBold, roundExtraBold, headingFont, japaneseFont].map((font) => font.variable).join(" ");
