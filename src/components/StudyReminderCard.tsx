"use client";

import { Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { saveReminderSettings, type ReminderSettings } from "@/server/reminderActions";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function StudyReminderCard({ initial }: { initial: ReminderSettings }) {
  const t = useTranslations("reminder.account");
  const locale = useLocale();
  const [settings, setSettings] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, startTransition] = useTransition();

  function save(next: NonNullable<ReminderSettings>) {
    const previous = settings;
    setSettings(next);
    startTransition(async () => {
      const result = await saveReminderSettings({
        ...next,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        locale,
      });
      if (!result.ok) setSettings(previous);
      setStatus(result.ok ? "saved" : "failed");
    });
  }

  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        <Mail className="size-5 text-[var(--text-muted)]" aria-hidden />
        <h2 className="font-semibold">{t("title")}</h2>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{settings ? t("body") : t("needsPlan")}</p>
      {settings && (
        <>
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <span className="flex-1 font-medium">{t("toggle")}</span>
            <span className="relative inline-flex">
              <input
                type="checkbox"
                role="switch"
                checked={settings.enabled}
                disabled={pending}
                onChange={(event) => save({ ...settings, enabled: event.target.checked })}
                className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-full"
              />
              <span className="relative h-7 w-12 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] transition-colors peer-checked:border-success-500 peer-checked:bg-success-500 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500 after:absolute after:start-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-[#ffffff] after:shadow after:transition-transform peer-checked:after:translate-x-5" aria-hidden />
            </span>
          </label>
          {settings.enabled && (
            <label className="flex min-h-12 items-center gap-3">
              <span className="flex-1 font-medium">{t("hour")}</span>
              <select
                value={settings.hour}
                disabled={pending}
                onChange={(event) => save({ ...settings, hour: Number(event.target.value) })}
                className="h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-sm"
              >
                {HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {t("hourOption", { hour: String(hour).padStart(2, "0") })}
                  </option>
                ))}
              </select>
            </label>
          )}
          {status !== "idle" && (
            <p role="status" className="text-xs text-[var(--text-muted)]">
              {t(status)}
            </p>
          )}
        </>
      )}
    </section>
  );
}
