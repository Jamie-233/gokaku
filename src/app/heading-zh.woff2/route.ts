import { fontUrlOf, headingCharacters, headingStylesheetUrl } from "@/fonts/headingZh";

export const dynamic = "force-static";

const WOFF2_BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const ATTEMPTS = 3;
const TIMEOUT_MS = 8000;

async function download(url: string): Promise<Response> {
  const response = await fetch(url, { headers: { "User-Agent": WOFF2_BROWSER }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Heading font request failed with ${response.status}`);
  return response;
}

async function headingFont(): Promise<ArrayBuffer> {
  const stylesheet = await (await download(headingStylesheetUrl(headingCharacters()))).text();
  const fontUrl = fontUrlOf(stylesheet);
  if (!fontUrl) throw new Error("Heading font stylesheet has no woff2 file");
  return (await download(fontUrl)).arrayBuffer();
}

export async function GET(): Promise<Response> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return new Response(await headingFont(), {
        headers: { "Content-Type": "font/woff2", "Cache-Control": "public, max-age=31536000, immutable" },
      });
    } catch (error) {
      console.error(`heading font attempt ${attempt} failed`, error instanceof Error ? error.message : error);
    }
  }
  return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}
