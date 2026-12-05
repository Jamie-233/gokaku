"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toggleStudyFlag } from "@/admin/actions";

type StudyToggleProps = {
  kind: "vocab" | "grammar";
  itemId: string;
  field: "is_free" | "is_active";
  value: boolean;
  onLabel: string;
  offLabel: string;
};

export function StudyToggle({ kind, itemId, field, value, onLabel, offLabel }: StudyToggleProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await toggleStudyFlag(kind, itemId, field, !value);
          if (result.ok) router.refresh();
        })
      }
      className={`pressable rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap disabled:opacity-50 ${
        value
          ? "bg-success-500/15 text-success-600 dark:text-success-500"
          : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
      }`}
    >
      {value ? onLabel : offLabel}
    </button>
  );
}
