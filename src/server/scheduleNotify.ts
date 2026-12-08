import { TASK_PURPOSE, utcIsoToJstParts, type ScheduleDefault, type ScheduledTask, type TaskPurpose } from "@/schedule/model";

export type NotifyReason = "missing_api_key" | "missing_recipient" | "http_error" | "network_error";

export type NotifyResult = { sent: true } | { sent: false; reason: NotifyReason };

export type NotifyMode = "review_reminder" | "publish_due";

const EMAIL_COPY: Record<TaskPurpose, Record<NotifyMode, { subject: string; heading: string }>> = {
  publish: {
    review_reminder: { subject: "待确认排期提醒", heading: "你有待审核确认的定时任务" },
    publish_due: { subject: "已到发布时间，请完成发布", heading: "任务已到预定发布时间（需人工完成发布）" },
  },
  monitor: {
    review_reminder: { subject: "本期巡检待处理", heading: "巡检任务已生成，请按清单检查并在中心记录结果" },
    publish_due: { subject: "已到巡检时间，请完成检查并记录", heading: "巡检任务已到预定时间（需人工检查并记录结果）" },
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return configured ? configured.replace(/\/+$/, "") : "https://gokaku.me";
}

function buildPreview(task: ScheduledTask): string {
  const firstBlock = task.payload.blocks[0];
  if (firstBlock?.text) {
    const trimmed = firstBlock.text.trim();
    return trimmed.length > 280 ? `${trimmed.slice(0, 280)}…` : trimmed;
  }
  const checklist = task.payload.checklist ?? [];
  if (checklist.length > 0) {
    return checklist
      .slice(0, 4)
      .map((item) => `- ${item.label}`)
      .join("\n");
  }
  return task.title;
}

export async function sendScheduleNotification(
  task: ScheduledTask,
  taskDefault: Pick<ScheduleDefault, "notifyEmail"> | null,
  mode: NotifyMode = "review_reminder",
  fetchImpl: typeof fetch = fetch,
): Promise<NotifyResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { sent: false, reason: "missing_api_key" };

  const recipient = (taskDefault?.notifyEmail || process.env.ADMIN_NOTIFY_EMAIL || "").trim();
  if (!recipient) return { sent: false, reason: "missing_recipient" };

  const from = process.env.RESEND_FROM?.trim() || "gokaku.me <noreply@gokaku.me>";
  const jst = utcIsoToJstParts(task.scheduledAt);
  const reviewUrl = `${siteOrigin()}/admin/schedule?task=${encodeURIComponent(task.id)}`;
  const preview = buildPreview(task);
  const platforms = task.platforms.length > 0 ? task.platforms.join(", ") : "-";

  const copy = EMAIL_COPY[TASK_PURPOSE[task.kind]][mode];
  const subject = `[gokaku.me] ${copy.subject}：${task.title}`;
  const heading = copy.heading;

  const text = [
    heading,
    "",
    `任务：${task.title}`,
    `计划时间：${jst.date} ${jst.time} JST (Asia/Tokyo)`,
    `目标平台：${platforms}`,
    "",
    "内容预览：",
    preview,
    "",
    `立即审核与操作：${reviewUrl}`,
  ].join("\n");

  const html = [
    `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#1c2333;">`,
    `<h2 style="margin:0 0 12px;">${escapeHtml(heading)}</h2>`,
    `<p style="margin:6px 0;"><strong>任务：</strong>${escapeHtml(task.title)}</p>`,
    `<p style="margin:6px 0;"><strong>计划时间：</strong>${escapeHtml(`${jst.date} ${jst.time} JST (Asia/Tokyo)`)}</p>`,
    `<p style="margin:6px 0;"><strong>目标平台：</strong>${escapeHtml(platforms)}</p>`,
    `<pre style="background:#f5f3ee;padding:12px;border-radius:8px;white-space:pre-wrap;font-family:inherit;font-size:13px;">${escapeHtml(preview)}</pre>`,
    `<p style="margin:18px 0 0;"><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#e1312f;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700;">打开定时发布与巡检中心</a></p>`,
    `</div>`,
  ].join("");

  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject,
        text,
        html,
      }),
    });
    if (!response.ok) return { sent: false, reason: "http_error" };
    return { sent: true };
  } catch {
    return { sent: false, reason: "network_error" };
  }
}
