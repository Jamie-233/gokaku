import en from "../../messages/en.json";
import ja from "../../messages/ja.json";
import vi from "../../messages/vi.json";
import zh from "../../messages/zh.json";
import type { LanguageCode } from "@/i18n/languages";
import type { ReminderCandidate } from "@/practice/reminder";
import { absoluteUrl, SITE_URL } from "@/seo/site";
import { escapeHtml, type EmailMessage } from "./email";

export const REMINDER_FROM = "Gokaku <study@gokaku.me>";

const MESSAGES: Record<LanguageCode, typeof en> = { en, ja, zh, vi };

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function unsubscribeApiUrl(token: string, locale: LanguageCode): string {
  return `${SITE_URL}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}&locale=${locale}`;
}

export function reminderEmail(
  to: string,
  candidate: ReminderCandidate,
  stats: { target: number; done: number; daysLeft: number },
): EmailMessage {
  const messages = MESSAGES[candidate.locale];
  const copy = messages.reminder.email;
  const values = {
    target: stats.target,
    done: stats.done,
    days: stats.daysLeft,
    exam: fill(messages.plan.examLabel, { level: candidate.level.toUpperCase() }),
  };
  const practiceUrl = absoluteUrl(candidate.locale, `/${candidate.exam}/${candidate.level}`);
  const unsubscribePage = `${absoluteUrl(candidate.locale, "/unsubscribe")}?token=${encodeURIComponent(candidate.unsubscribeToken)}`;
  const [subject, heading, body] = [copy.subject, copy.heading, copy.body].map((template) => fill(template, values));
  const text = [heading, "", body, "", `${copy.cta}: ${practiceUrl}`, "", copy.footer, `${copy.unsubscribe}: ${unsubscribePage}`].join("\n");
  const html = [
    `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;line-height:1.6">`,
    `<h1 style="font-size:20px">${escapeHtml(heading)}</h1>`,
    `<p>${escapeHtml(body)}</p>`,
    `<p><a href="${escapeHtml(practiceUrl)}" style="display:inline-block;padding:10px 20px;border-radius:9999px;background:#f97316;color:#ffffff;text-decoration:none;font-weight:bold">${escapeHtml(copy.cta)}</a></p>`,
    `<p style="font-size:12px;color:#6b7280">${escapeHtml(copy.footer)} <a href="${escapeHtml(unsubscribePage)}" style="color:#6b7280">${escapeHtml(copy.unsubscribe)}</a></p>`,
    `</div>`,
  ].join("");
  return {
    to,
    from: REMINDER_FROM,
    subject,
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${unsubscribeApiUrl(candidate.unsubscribeToken, candidate.locale)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
