"use client";

import { Flag, MessageCircleQuestion, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { WasureFace } from "@/components/wasure/WasureFace";
import { AI_FOLLOWUP_MAX_CHARS, AI_FOLLOWUP_MAX_TURNS } from "@/ai/followup";
import { Link } from "@/i18n/navigation";

type Turn = { question: string; answer: string; id: number | null; reported: boolean };
type Blocker = "unauthorized" | "quota" | "fair_use" | "site_cap" | "turn_limit" | "failed";

const KNOWN_BLOCKERS: readonly Blocker[] = ["unauthorized", "quota", "fair_use", "site_cap", "turn_limit"];

function blockerOf(code: unknown): Blocker {
  return KNOWN_BLOCKERS.find((blocker) => blocker === code) ?? "failed";
}

export function AiFollowup({ questionId }: { questionId: string }) {
  const t = useTranslations("aiFollowup");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [blocker, setBlocker] = useState<Blocker | null>(null);

  async function ask(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || pending) return;
    setPending(true);
    setBlocker(null);
    try {
      const response = await fetch("/api/ai/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, question, locale }),
      });
      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
        setBlocker(blockerOf(payload?.error));
        return;
      }
      const id = Number(response.headers.get("X-Followup-Id"));
      setDraft("");
      setTurns((current) => [...current, { question, answer: "", id: Number.isInteger(id) ? id : null, reported: false }]);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        setTurns((current) => current.map((turn, index) => (index === current.length - 1 ? { ...turn, answer: turn.answer + value } : turn)));
      }
    } catch {
      setBlocker("failed");
    } finally {
      setPending(false);
    }
  }

  async function report(index: number) {
    const id = turns[index]?.id;
    if (id === null || id === undefined) return;
    setTurns((current) => current.map((turn, position) => (position === index ? { ...turn, reported: true } : turn)));
    await fetch("/api/ai/followup", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pressable mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
      >
        <MessageCircleQuestion className="size-3.5 text-brand-500" aria-hidden />
        {t("open")}
      </button>
    );
  }

  const canAsk = turns.length < AI_FOLLOWUP_MAX_TURNS && blocker !== "quota" && blocker !== "fair_use" && blocker !== "site_cap" && blocker !== "unauthorized";

  return (
    <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
      {turns.map((turn, index) => (
        <div key={index} className="space-y-2">
          <p className="ms-auto w-fit max-w-[85%] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]">
            <span className="sr-only">{t("you")}: </span>
            {turn.question}
          </p>
          <div className="flex items-start gap-2">
            <WasureFace mood="happy" className="size-8 shrink-0" />
            <div className="min-w-0 flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2">
              <p aria-live="polite" className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                {turn.answer || "…"}
              </p>
              {turn.answer && !(pending && index === turns.length - 1) && (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>{t("disclaimer")}</span>
                  <button
                    type="button"
                    disabled={turn.reported || turn.id === null}
                    onClick={() => report(index)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] disabled:opacity-60"
                  >
                    <Flag className="size-3" aria-hidden />
                    {turn.reported ? t("reported") : t("report")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      ))}

      {blocker && (
        <p role="alert" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-secondary)]">
          {blocker === "unauthorized" ? (
            <Link href="/login" className="font-bold text-brand-600 underline underline-offset-4">
              {t("signIn")}
            </Link>
          ) : (
            t(`errors.${blocker}`)
          )}
          {blocker === "quota" && (
            <Link href="/pricing" className="ms-2 font-bold text-brand-600 underline underline-offset-4">
              {t("upgrade")}
            </Link>
          )}
        </p>
      )}

      {canAsk && (
        <form onSubmit={ask} className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, AI_FOLLOWUP_MAX_CHARS))}
            maxLength={AI_FOLLOWUP_MAX_CHARS}
            rows={2}
            placeholder={t("placeholder", { max: AI_FOLLOWUP_MAX_CHARS })}
            className="min-w-0 flex-1 resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="submit"
            disabled={pending || draft.trim().length === 0}
            aria-label={t("send")}
            className="pressable pop inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden />
          </button>
        </form>
      )}
    </div>
  );
}
