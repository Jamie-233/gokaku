const SESSION_COOKIE = /^sb-.+-auth-token(?:\.(\d+))?$/;
const ENCODED_PREFIX = "base64-";

function decodeBase64Url(value: string): string {
  return atob(value.replace(/-/g, "+").replace(/_/g, "/"));
}

function sessionCookieValue(cookies: string): string {
  const chunks: string[] = [];
  for (const cookie of cookies.split(/;\s*/)) {
    const separator = cookie.indexOf("=");
    const match = SESSION_COOKIE.exec(cookie.slice(0, separator));
    if (!match) continue;
    const value = cookie.slice(separator + 1);
    if (match[1] !== undefined) chunks[Number(match[1])] = value;
    else if (value) return value;
  }
  return chunks.join("");
}

export function sessionUserId(cookies: string): string | null | undefined {
  const value = sessionCookieValue(cookies);
  if (!value) return null;
  try {
    const text = decodeURIComponent(value);
    const json = text.startsWith(ENCODED_PREFIX) ? decodeBase64Url(text.slice(ENCODED_PREFIX.length)) : text;
    const { access_token: token } = JSON.parse(json) as { access_token: string };
    const { sub } = JSON.parse(decodeBase64Url(token.split(".")[1])) as { sub?: unknown };
    return typeof sub === "string" && sub !== "" ? sub : undefined;
  } catch {
    return undefined;
  }
}
