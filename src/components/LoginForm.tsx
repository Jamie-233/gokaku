"use client";

import { KeyRound, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { sendCode, verifyCode, type AuthResult } from "@/auth/actions";

type Step = { kind: "email" } | { kind: "code"; email: string };
type AuthError = Extract<AuthResult, { ok: false }>["error"];

const FIELD = "flex h-12 items-center gap-3 rounded-2xl bg-ink-100 px-4 focus-within:ring-2 focus-within:ring-brand-400/60 dark:bg-white/5";
const PRIMARY = "pressable h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-50";

export function LoginForm() {
  const t = useTranslations("account");
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      if (step.kind === "email") {
        const email = form.get("email");
        const result = await sendCode(email);
        if (result.ok) setStep({ kind: "code", email: String(email).trim().toLowerCase() });
        else setError(result.error);
        return;
      }
      const result = await verifyCode(step.email, form.get("code"));
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3 text-start">
      {step.kind === "email" ? (
        <label className={FIELD}>
          <Mail className="size-5 shrink-0 text-ink-400" aria-hidden />
          <span className="sr-only">{t("email")}</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder={t("emailPlaceholder")}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
      ) : (
        <>
          <p className="text-center text-sm text-ink-500 dark:text-ink-400">{t("codeSent", { email: step.email })}</p>
          <label className={FIELD}>
            <KeyRound className="size-5 shrink-0 text-ink-400" aria-hidden />
            <span className="sr-only">{t("code")}</span>
            <input
              key={step.email}
              name="code"
              required
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9 ]*"
              placeholder={t("codePlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-lg tracking-[0.3em] tabular-nums outline-none"
            />
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="text-center text-sm font-medium text-brand-700 dark:text-brand-200">
          {t(`errors.${error}`)}
        </p>
      )}
      <button type="submit" disabled={pending} className={PRIMARY}>
        {step.kind === "email" ? t("sendCode") : t("verify")}
      </button>
      {step.kind === "code" && (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setStep({ kind: "email" });
          }}
          className="pressable h-10 text-sm font-semibold text-ink-500 dark:text-ink-400"
        >
          {t("changeEmail")}
        </button>
      )}
    </form>
  );
}
