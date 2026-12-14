export type EmailFailure = "missing_api_key" | "missing_recipient" | "http_error" | "network_error";

export type EmailResult = { sent: true } | { sent: false; reason: EmailFailure };

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  from?: string;
  headers?: Record<string, string>;
};

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "gokaku.me <noreply@gokaku.me>";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendEmail(message: EmailMessage, fetchImpl: typeof fetch = fetch): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "missing_api_key" };

  const recipient = message.to.trim();
  if (!recipient) return { sent: false, reason: "missing_recipient" };

  const from = message.from?.trim() || process.env.RESEND_FROM?.trim() || DEFAULT_FROM;

  try {
    const response = await fetchImpl(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(message.headers ? { headers: message.headers } : {}),
      }),
    });
    if (!response.ok) return { sent: false, reason: "http_error" };
    return { sent: true };
  } catch {
    return { sent: false, reason: "network_error" };
  }
}
