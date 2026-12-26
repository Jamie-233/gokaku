"use client";

import { BarChart3, CreditCard, Crown, LayoutDashboard, LogOut, Mail, NotebookPen, Palette } from "lucide-react";
import Image from "next/image";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { track } from "@/analytics/client";
import { signOut, startOAuth } from "@/auth/actions";
import type { OAuthProvider } from "@/auth/oauth";
import { openBillingPortal } from "@/billing/actions";
import { formatJstDate } from "@/billing/plans";
import { scopeTarget, type Scope } from "@/domain/access";
import { EXAM_IDS, EXAMS, type ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { clearActiveExam, examHomeHref, examMistakesHref, examPricingHref, examStatsHref, saveActiveExam } from "@/practice/examContext";
import { refreshLocalOwner } from "@/practice/localRecords";
import { useActiveExam } from "@/practice/useActiveExam";
import { THEMES, THEME_SWATCHES } from "@/theme/themes";
import { useTheme } from "@/theme/useTheme";
import { EmbeddedBrowserHint } from "./EmbeddedBrowserHint";
import { LoginForm } from "./LoginForm";
import { FuriganaIcon } from "./FuriganaIcon";
import { useLocale, useTranslations } from "next-intl";
import { WasureArt } from "./wasure/WasureArt";
import { ADMIN_PATH } from "@/admin/routes";
import { useFurigana } from "@/practice/useLearner";
import { EXAM_ICONS } from "./exams/examIcons";
import type { ReminderSettings } from "@/server/reminderActions";
import { StudyReminderCard } from "./StudyReminderCard";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" />
    </svg>
  );
}

export type ActiveEntitlementSummary = {
  scope: Scope;
  expiresAt: string | null;
};

type SignInChoices = { providers: OAuthProvider[]; embeddedBrowser: boolean };

export type AuthState =
  | { kind: "unavailable" }
  | ({ kind: "signedOut" } & SignInChoices)
  | {
      kind: "signedIn";
      name: string;
      admin: boolean;
      entitlements: ActiveEntitlementSummary[];
      hasBillingCustomer: boolean;
      reminder: ReminderSettings;
    };

function XMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="currentColor" d="M18.2 2.3h3.4l-7.4 8.4 8.7 11.5h-6.8l-5.3-7-6.1 7H1.3l7.9-9L.9 2.3h7l4.8 6.4 5.5-6.4zm-1.2 17.9h1.9L7 4.2H5z" />
    </svg>
  );
}

const PROVIDER_MARKS: Record<OAuthProvider, () => React.JSX.Element> = {
  google: GoogleMark,
  facebook: FacebookMark,
  x: XMark,
};

function OrDivider() {
  const t = useTranslations("account");
  return (
    <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
      {t("or")}
      <span className="h-px flex-1 bg-[var(--border-subtle)]" />
    </div>
  );
}

function OAuthButtons({ providers, embeddedBrowser, nextPath }: SignInChoices & { nextPath?: string }) {
  const t = useTranslations("account");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  if (providers.length === 0) return null;
  return (
    <div className="flex w-full flex-col gap-3">
      {embeddedBrowser && <OrDivider />}
      {embeddedBrowser && providers.includes("google") && <EmbeddedBrowserHint />}
      {providers.map((provider) => {
        const Mark = PROVIDER_MARKS[provider];
        return (
          <button
            key={provider}
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setFailed(false);
                track("login_started", { method: provider });
                const result = await startOAuth(provider, nextPath ?? window.location.pathname);
                if (result.ok) window.location.assign(result.url);
                else setFailed(true);
              })
            }
            className="pressable flex h-12 items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)] disabled:opacity-60"
          >
            <Mark />
            {t(provider)}
          </button>
        );
      })}
      {failed && (
        <p role="alert" className="text-center text-sm font-medium text-brand-700 dark:text-brand-200">
          {t("errors.oauthFailed")}
        </p>
      )}
      {!embeddedBrowser && <OrDivider />}
    </div>
  );
}

function SignInOptions({ nextPath, ...choices }: SignInChoices & { nextPath?: string }) {
  const oauth = <OAuthButtons {...choices} nextPath={nextPath} />;
  const email = <LoginForm redirectTo={nextPath} />;
  return choices.embeddedBrowser ? (
    <>
      {email}
      {oauth}
    </>
  ) : (
    <>
      {oauth}
      {email}
    </>
  );
}

function SignInPreview() {
  const t = useTranslations("account");
  return (
    <>
      <div className="flex w-full flex-col gap-3">
        <button type="button" disabled className="flex h-12 items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)] disabled:opacity-60">
          <GoogleMark />
          {t("google")}
        </button>
        <button type="button" disabled className="flex h-12 items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)] disabled:opacity-60">
          <FacebookMark />
          {t("facebook")}
        </button>
        <OrDivider />
        <label className="flex h-12 items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-4">
          <Mail className="size-5 text-[var(--text-muted)]" aria-hidden />
          <span className="sr-only">{t("email")}</span>
          <input type="email" disabled placeholder={t("emailPlaceholder")} className="min-w-0 flex-1 bg-transparent outline-none disabled:cursor-not-allowed" />
        </label>
        <button type="button" disabled className="h-12 rounded-2xl bg-brand-500 font-bold text-white disabled:opacity-50">
          {t("sendCode")}
        </button>
      </div>
      <p className="rounded-full border border-[var(--border-subtle)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-semibold text-[var(--highlight-text)]">{t("comingSoon")}</p>
    </>
  );
}

function scopeLabel(scope: Scope, t: ReturnType<typeof useTranslations<"account.membership">>): string {
  if (scope === "all") return t("scopeAll");
  if (scope.startsWith("exam:")) return t("scopeExam", { exam: t(`exams.${scope.slice("exam:".length) as ExamId}`) });
  const target = scopeTarget(scope);
  if (scope.startsWith("level:") && target) return t("scopeLevel", { exam: t(`exams.${target.exam}`), level: target.level.toUpperCase() });
  return t("scopeMock", { id: scope.slice("mock:".length).toUpperCase() });
}

function MembershipCard({
  entitlements,
  hasBillingCustomer,
}: {
  entitlements: readonly ActiveEntitlementSummary[];
  hasBillingCustomer: boolean;
}) {
  const t = useTranslations("account.membership");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const pricingHref = examPricingHref(useActiveExam());

  if (!pricingHref && !hasBillingCustomer && entitlements.length === 0) return null;

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
          <Crown className="size-4" aria-hidden />
        </span>
        <h2 className="text-base font-extrabold">{t("title")}</h2>
        <span className="ms-auto rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold">
          {entitlements.length > 0 ? t("active") : t("free")}
        </span>
      </div>

      {entitlements.length === 0 ? (
        pricingHref && <p className="text-sm text-[var(--text-secondary)]">{t("freeBody")}</p>
      ) : (
        <ul className="flex flex-col gap-2 text-sm">
          {entitlements.map((item, index) => (
            <li key={`${item.scope}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2">
              <span className="font-bold">{scopeLabel(item.scope, t)}</span>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {item.expiresAt
                  ? t("renewsAt", { date: formatJstDate(item.expiresAt, locale) })
                  : t("lifetime")}
              </span>
            </li>
          ))}
        </ul>
      )}

      {failed && (
        <p role="alert" className="text-sm font-medium text-brand-700 dark:text-brand-200">
          {t("billingError")}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {pricingHref && (
          <Link
            href={pricingHref}
            className="pressable pop flex h-11 flex-1 items-center justify-center rounded-2xl bg-brand-500 px-4 text-sm font-bold text-white"
          >
            {t("upgrade")}
          </Link>
        )}
        {hasBillingCustomer && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setFailed(false);
                const result = await openBillingPortal(locale);
                if (result.ok) window.location.assign(result.url);
                else setFailed(true);
              })
            }
            className="pressable pop flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--surface-card)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-60"
          >
            <CreditCard className="size-4" aria-hidden />
            {t("manageBilling")}
          </button>
        )}
      </div>
    </section>
  );
}

function SignedIn({ name, admin }: { name: string; admin: boolean }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <>
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight">{t("signedInTitle")}</h1>
        <p className="mt-1 truncate text-sm text-[var(--text-muted)]">{name}</p>
      </div>
      {admin && (
        <NextLink
          href={ADMIN_PATH}
          className="pressable pop flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 font-bold text-white"
        >
          <LayoutDashboard className="size-5" aria-hidden />
          {t("adminConsole")}
        </NextLink>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await signOut();
            refreshLocalOwner();
            clearActiveExam();
            router.refresh();
          })
        }
        className="pressable flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
      >
        <LogOut className="size-5" aria-hidden />
        {t("signOut")}
      </button>
    </>
  );
}

export function LoginCard({
  auth,
  redirectTo,
  failed = false,
}: {
  auth: Extract<AuthState, { kind: "signedOut" | "unavailable" }>;
  redirectTo: string;
  failed?: boolean;
}) {
  const t = useTranslations("account");
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 py-4">
      <section className="card flex flex-col items-center gap-4 p-6 text-center">
        <WasureArt scene="hungry-push" className="size-28 origin-bottom animate-wasure-idle" />
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{t("loginTitle")}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t("loginBody")}</p>
        </div>
        {failed && (
          <p
            role="alert"
            className="w-full rounded-2xl border border-danger-500/40 bg-danger-500/15 px-4 py-3 text-sm font-semibold text-[var(--text-danger)]"
          >
            {t("errors.oauthFailed")}
          </p>
        )}
        {auth.kind === "signedOut" ? (
          <SignInOptions providers={auth.providers} embeddedBrowser={auth.embeddedBrowser} nextPath={redirectTo} />
        ) : (
          <SignInPreview />
        )}
      </section>
    </div>
  );
}

function ExamWorkspacesCard() {
  const t = useTranslations("account");
  const nav = useTranslations("nav");
  const examsT = useTranslations("play.exams");
  const liveExams = EXAM_IDS.filter((exam) => EXAMS[exam].status === "live");

  return (
    <section className="card flex flex-col gap-3 p-5">
      <div>
        <h2 className="text-base font-extrabold">{t("examsTitle")}</h2>
        <p className="text-xs text-[var(--text-muted)]">{t("examsSubtitle")}</p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {liveExams.map((exam) => (
          <li
            key={exam}
            className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
          >
            <Link
              href={examHomeHref(exam)}
              onClick={() => saveActiveExam(exam)}
              className="flex items-center gap-2.5 hover:opacity-90"
            >
              <Image
                src={EXAM_ICONS[exam]}
                alt=""
                aria-hidden
                unoptimized
                className="size-9 shrink-0 rounded-lg border border-[var(--border-strong)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold text-[var(--text-primary)]">{examsT(exam)}</span>
                <span className="block truncate text-xs text-[var(--text-secondary)]">{examsT(`${exam}Sub`)}</span>
              </span>
            </Link>
            <div className="flex flex-wrap gap-2">
              <Link
                href={examStatsHref(exam)}
                onClick={() => saveActiveExam(exam)}
                className="pressable inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <BarChart3 className="size-3.5 text-brand-500" aria-hidden />
                {nav("stats")}
              </Link>
              <Link
                href={examMistakesHref(exam)}
                onClick={() => saveActiveExam(exam)}
                className="pressable inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <NotebookPen className="size-3.5 text-brand-500" aria-hidden />
                {nav("mistakes")}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AccountSettingsCard() {
  const t = useTranslations("account");
  const themes = useTranslations("themeSwitcher");
  const [furiganaVisible, setFuriganaVisible] = useFurigana();
  const [theme, setTheme] = useTheme();

  return (
    <section className="card divide-y divide-[var(--border-nav)]">
      <h2 className="px-5 pt-4 pb-3 text-sm font-semibold text-[var(--text-muted)]">{t("settings")}</h2>
      <div className="flex flex-col gap-3 px-5 py-4">
        <div className="flex items-center gap-3">
          <Palette className="size-5 text-[var(--text-muted)]" aria-hidden />
          <span className="font-medium">{t("theme")}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((candidate) => {
            const swatch = THEME_SWATCHES[candidate];
            const active = theme === candidate;
            return (
              <button
                key={candidate}
                type="button"
                onClick={() => setTheme(candidate)}
                aria-pressed={active}
                className={`pressable flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition-colors ${
                  active
                    ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span
                  className="grid size-6 place-items-center rounded-md border"
                  style={{ backgroundColor: swatch.bg, borderColor: swatch.border }}
                  aria-hidden
                >
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: swatch.accent }} />
                </span>
                <span className="truncate">{themes(`${candidate}.name`)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex min-h-14 cursor-pointer items-center gap-3 px-5">
        <FuriganaIcon visible={furiganaVisible} className="w-5 text-[var(--text-muted)]" />
        <span className="flex-1 font-medium">{t("furigana")}</span>
        <span className="relative inline-flex">
          <input
            type="checkbox"
            role="switch"
            checked={furiganaVisible}
            onChange={(event) => setFuriganaVisible(event.target.checked)}
            className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-full"
          />
          <span className="relative h-7 w-12 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] transition-colors peer-checked:border-success-500 peer-checked:bg-success-500 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500 after:absolute after:start-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-[#ffffff] after:shadow after:transition-transform peer-checked:after:translate-x-5" aria-hidden />
        </span>
      </label>
    </section>
  );
}

function SignedOutAccount({
  auth,
}: {
  auth: Extract<AuthState, { kind: "signedOut" | "unavailable" }>;
}) {
  const t = useTranslations("account");

  return (
    <div className="-mt-6 mb-[calc(66px+max(0.625rem,env(safe-area-inset-bottom)))] flex min-h-[calc(100dvh-4rem-var(--card-border-width)-66px-max(0.625rem,env(safe-area-inset-bottom)))] w-full flex-col items-center justify-center py-4 md:mb-0 md:min-h-[calc(100dvh-4rem-var(--card-border-width)-env(safe-area-inset-bottom))] md:py-6">
      <section className="card flex w-full max-w-md flex-col items-center gap-5 p-6 text-center sm:p-7">
        <div className="flex flex-col items-center gap-3">
          <WasureArt scene="hungry-push" className="size-28 origin-bottom animate-wasure-idle" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{t("loginTitle")}</h1>
        </div>
        <div className="flex w-full flex-col items-center gap-3">
          {auth.kind === "signedOut" ? (
            <SignInOptions providers={auth.providers} embeddedBrowser={auth.embeddedBrowser} />
          ) : (
            <SignInPreview />
          )}
        </div>
      </section>
    </div>
  );
}

function SignedInAccount({
  auth,
}: {
  auth: Extract<AuthState, { kind: "signedIn" }>;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <section className="card flex flex-col items-center gap-4 p-6 text-center">
        <WasureArt scene="hero" className="size-28 origin-bottom animate-wasure-idle" />
        <SignedIn name={auth.name} admin={auth.admin} />
      </section>

      <MembershipCard
        entitlements={auth.entitlements}
        hasBillingCustomer={auth.hasBillingCustomer}
      />

      <ExamWorkspacesCard />

      <StudyReminderCard initial={auth.reminder} />

      <AccountSettingsCard />
    </div>
  );
}

export function AccountPanel({
  auth,
}: {
  auth: AuthState;
}) {
  if (auth.kind === "signedIn") {
    return <SignedInAccount auth={auth} />;
  }
  return <SignedOutAccount auth={auth} />;
}
