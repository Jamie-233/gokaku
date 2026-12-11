"use client";

import { Gift } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { grantManualEntitlement } from "@/admin/actions";
import { EXAM_IDS, EXAMS } from "@/domain/exams";

type GrantUserOption = { id: string; label: string };

const SCOPES = [
  ...EXAM_IDS.map((exam) => `exam:${exam}`),
  "all",
  ...EXAM_IDS.flatMap((exam) => {
    const levelScope = EXAMS[exam].levelScope;
    return levelScope ? EXAMS[exam].levels.map(levelScope) : [];
  }),
];
const DURATIONS = ["lifetime", "30", "90", "365"] as const;

export function UserGrantForm({ users }: { users: readonly GrantUserOption[] }) {
  const t = useTranslations("admin.users");
  const router = useRouter();
  const [userId, setUserId] = useState(users[0]?.id ?? "");
  const [scope, setScope] = useState("exam:jlpt");
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>("lifetime");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [pending, startTransition] = useTransition();

  if (users.length === 0) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("idle");
    startTransition(async () => {
      const result = await grantManualEntitlement(userId, scope, duration);
      if (result.ok) {
        setStatus("ok");
        router.refresh();
      } else {
        setStatus("error");
      }
    });
  };

  const selectClass = "h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold";

  return (
    <form onSubmit={submit} className="card flex flex-wrap items-end gap-3 p-4">
      <div className="flex w-full items-center gap-2 text-sm font-bold">
        <Gift className="size-4 text-brand-500" aria-hidden />
        <span>{t("grantTitle")}</span>
      </div>
      <label className="flex min-w-48 flex-1 flex-col gap-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">{t("grantUser")}</span>
        <select value={userId} onChange={(e) => setUserId(e.target.value)} className={selectClass}>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">{t("grantScope")}</span>
        <select value={scope} onChange={(e) => setScope(e.target.value)} className={selectClass}>
          {SCOPES.map((candidate) => (
            <option key={candidate} value={candidate}>
              {candidate}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">{t("grantDuration")}</span>
        <select value={duration} onChange={(e) => setDuration(e.target.value as (typeof DURATIONS)[number])} className={selectClass}>
          {DURATIONS.map((value) => (
            <option key={value} value={value}>
              {value === "lifetime" ? t("grantLifetime") : t("grantDays", { days: value })}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending} className="pressable pop h-10 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white disabled:opacity-50">
        {t("grantButton")}
      </button>
      {status === "ok" && <p className="w-full text-xs font-bold text-success-600">{t("granted")}</p>}
      {status === "error" && <p className="w-full text-xs font-bold text-brand-600">{t("grantFailed")}</p>}
    </form>
  );
}
