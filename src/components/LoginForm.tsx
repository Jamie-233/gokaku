"use client";

import { Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { track } from "@/analytics/client";
import { sendCode, verifyCode, type AuthResult } from "@/auth/actions";
import { uploadClaimedRecords } from "@/practice/claimedUpload";
import { refreshLocalOwner } from "@/practice/localRecords";
import { CodeInput } from "./CodeInput";

type Step = { kind: "email" } | { kind: "code"; email: string };
type AuthFailure = Extract<AuthResult, { ok: false }>;

const RESEND_SECONDS = 60;

const PRIMARY = "pressable h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-50";

export function LoginForm({ redirectTo }: { redirectTo?: string } = {}) {
  const t = useTranslations("account");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [code, setCode] = useState("");
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [pending, startTransition] = useTransition();
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function requestCode(rawEmail: FormDataEntryValue | null) {
    setFailure(null);
    startTransition(async () => {
      const result = await sendCode(rawEmail);
      if (!result.ok) return setFailure(result);
      track("login_started", { method: "email" });
      setCode("");
      setCooldown(RESEND_SECONDS);
      setStep({ kind: "code", email: String(rawEmail).trim().toLowerCase() });
    });
  }

  function verify(email: string, value: string) {
    setFailure(null);
    startTransition(async () => {
      const result = await verifyCode(email, value, locale);
      if (result.ok) {
        refreshLocalOwner();
        await uploadClaimedRecords();
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
        return;
      }
      setFailure(result);
      setCode("");
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.kind === "email") requestCode(new FormData(event.currentTarget).get("email"));
    else verify(step.email, code);
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3 text-start">
      {step.kind === "email" ? (
        <label className="flex h-12 items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4 focus-within:ring-2 focus-within:ring-brand-400/60">
          <Mail className="size-5 shrink-0 text-[var(--text-muted)]" aria-hidden />
          <span className="sr-only">{t("email")}</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder={t("emailPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-base outline-none"
          />
        </label>
      ) : (
        <>
          <p className="text-center text-sm text-[var(--text-secondary)]">{t("codeSent", { email: step.email })}</p>
          <CodeInput
            label={t("code")}
            value={code}
            disabled={pending}
            onChange={setCode}
            onComplete={(value) => verify(step.email, value)}
          />
        </>
      )}
      {failure && (
        <p role="alert" className="text-center text-sm font-medium text-brand-700 dark:text-brand-200">
          {failure.error === "tooManyRequests"
            ? t("errors.tooManyRequests", { minutes: failure.retryMinutes })
            : t(`errors.${failure.error}`)}
        </p>
      )}
      {step.kind === "email" ? (
        <button type="submit" disabled={pending} className={PRIMARY}>
          {t("sendCode")}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3 text-sm font-semibold text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => {
              setFailure(null);
              setStep({ kind: "email" });
            }}
            className="pressable h-10"
          >
            {t("changeEmail")}
          </button>
          <button
            type="button"
            disabled={pending || cooldown > 0}
            onClick={() => requestCode(step.email)}
            className="pressable h-10 tabular-nums disabled:opacity-50"
          >
            {cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
          </button>
        </div>
      )}
    </form>
  );
}
