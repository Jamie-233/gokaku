"use client";

import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  SkipForward,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import {
  generateDraftNowAction,
  sendTaskReminderAction,
  swapDailyQuestionAction,
  transitionTaskStatusAction,
  updateScheduleDefaultAction,
  updateScheduledTaskAction,
} from "@/admin/scheduleActions";
import { EXAMS } from "@/domain/exams";
import {
  availableActions,
  isOverdueUnconfirmed,
  isSchedulePlatform,
  PLATFORMS_BY_KIND,
  TASK_KINDS,
  TASK_STATUSES,
  utcIsoToJstParts,
  validateTaskCompliance,
  XIAOHONGSHU_TITLE_LIMIT,
  type ChecklistItem,
  type PlatformContentBlock,
  type ScheduleDefault,
  type ScheduledTask,
  type TaskAction,
  type TaskKind,
  type TaskStatus,
} from "@/schedule/model";
import { X_LIMIT, xLength } from "@/social/xLength";

type DraftEditorState = {
  title: string;
  scheduledDateJst: string;
  scheduledTimeJst: string;
  platforms: string[];
  blocks: PlatformContentBlock[];
  checklist: ChecklistItem[];
  notes: string;
  publishedUrls: Record<string, string>;
};

function usePlatformLabel(): (platform: string) => string {
  const t = useTranslations("admin.schedule.platforms");
  return (platform) => (isSchedulePlatform(platform) ? t(platform) : platform);
}

function taskToEditor(task: ScheduledTask): DraftEditorState {
  const jst = utcIsoToJstParts(task.scheduledAt);
  return {
    title: task.title,
    scheduledDateJst: jst.date,
    scheduledTimeJst: jst.time,
    platforms: [...task.platforms],
    blocks: task.payload.blocks.map((block) => ({ ...block })),
    checklist: (task.payload.checklist ?? []).map((item) => ({ ...item })),
    notes: task.notes,
    publishedUrls: { ...task.publishedUrls },
  };
}

function statusBadgeClass(status: TaskStatus): string {
  switch (status) {
    case "pending_review":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "approved":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "published":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "skipped":
      return "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]";
  }
}

export function ScheduleHub({
  initialDefaults,
  initialTasks,
  initialSelectedTaskId,
}: {
  initialDefaults: ScheduleDefault[];
  initialTasks: ScheduledTask[];
  initialSelectedTaskId: string | null;
}) {
  const t = useTranslations("admin.schedule");
  const [defaults, setDefaults] = useState<ScheduleDefault[]>(initialDefaults);
  const [tasks, setTasks] = useState<ScheduledTask[]>(initialTasks);
  const [kindFilter, setKindFilter] = useState<TaskKind | "all">("all");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [showDefaults, setShowDefaults] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(
    initialSelectedTaskId ?? initialTasks[0]?.id ?? null,
  );
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          (kindFilter === "all" || task.kind === kindFilter) &&
          (statusFilter === "all" || task.status === statusFilter),
      ),
    [tasks, kindFilter, statusFilter],
  );

  const upsertTaskInState = (updated: ScheduledTask) => {
    setTasks((prev) => {
      const index = prev.findIndex((item) => item.id === updated.id);
      if (index === -1) return [updated, ...prev];
      const next = [...prev];
      next[index] = updated;
      return next;
    });
  };

  const handleGenerate = (kind: TaskKind) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await generateDraftNowAction({ kind });
      if (!res.ok) {
        setFeedback({ tone: "err", text: t("feedback.actionFailed") });
        return;
      }
      upsertTaskInState(res.data.task);
      setExpandedTaskId(res.data.task.id);
      setFeedback({
        tone: "ok",
        text: res.data.created ? t("feedback.draftCreated") : t("feedback.draftExists"),
      });
    });
  };

  const selectClass =
    "h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm font-semibold text-[var(--text-primary)]";

  return (
    <div className="flex flex-col gap-6">
      {feedback && (
        <div
          role="status"
          className={`card flex items-center justify-between gap-3 px-4 py-3 text-sm font-semibold ${
            feedback.tone === "ok"
              ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            {t("dismiss")}
          </button>
        </div>
      )}

      <section className="card flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("filters.kind")}
              value={kindFilter}
              onChange={(event) => setKindFilter(event.target.value as TaskKind | "all")}
              className={selectClass}
            >
              <option value="all">{t("filters.allKinds")}</option>
              {TASK_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`kinds.${kind}`)}
                </option>
              ))}
            </select>
            <select
              aria-label={t("filters.status")}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as TaskStatus | "all")}
              className={selectClass}
            >
              <option value="all">{t("filters.allStatuses")}</option>
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`statuses.${status}`)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowDefaults((open) => !open)}
            className="pressable inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 text-sm font-bold text-[var(--text-primary)]"
          >
            <Settings2 className="size-4" aria-hidden />
            {t("defaults.toggle")}
            {showDefaults ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-nav)] pt-3">
          <span className="text-xs font-bold text-[var(--text-muted)]">{t("generateNow")}:</span>
          {TASK_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={isPending}
              onClick={() => handleGenerate(kind)}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden />
              {t(`kinds.${kind}`)}
            </button>
          ))}
        </div>
      </section>

      {showDefaults && (
        <DefaultsPanel
          defaults={defaults}
          onSaved={(updated) => {
            setDefaults((prev) => prev.map((item) => (item.kind === updated.kind ? updated : item)));
            setFeedback({ tone: "ok", text: t("feedback.defaultSaved") });
          }}
          onError={(reason) =>
            setFeedback({ tone: "err", text: reason === "invalid" ? t("feedback.invalidInput") : t("feedback.actionFailed") })
          }
        />
      )}

      {filteredTasks.length === 0 ? (
        <p className="card p-6 text-center text-sm text-[var(--text-muted)]">{t("empty")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              expanded={expandedTaskId === task.id}
              onToggle={() => setExpandedTaskId((current) => (current === task.id ? null : task.id))}
              onUpdated={(updated, message) => {
                upsertTaskInState(updated);
                if (message) setFeedback({ tone: "ok", text: message });
              }}
              onMessage={(tone, text) => setFeedback({ tone, text })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DefaultsPanel({
  defaults,
  onSaved,
  onError,
}: {
  defaults: ScheduleDefault[];
  onSaved: (updated: ScheduleDefault) => void;
  onError: (reason: string) => void;
}) {
  const t = useTranslations("admin.schedule");
  return (
    <section className="card flex flex-col gap-4 p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-extrabold">{t("defaults.title")}</h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t("defaults.intro")}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {defaults.map((item) => (
          <DefaultRuleCard key={item.kind} rule={item} onSaved={onSaved} onError={onError} />
        ))}
      </div>
    </section>
  );
}

function DefaultRuleCard({
  rule,
  onSaved,
  onError,
}: {
  rule: ScheduleDefault;
  onSaved: (updated: ScheduleDefault) => void;
  onError: (reason: string) => void;
}) {
  const t = useTranslations("admin.schedule");
  const platformLabel = usePlatformLabel();
  const [enabled, setEnabled] = useState(rule.enabled);
  const [timeJst, setTimeJst] = useState(rule.defaultTimeJst);
  const [weekday, setWeekday] = useState<string>(rule.weekday === null ? "daily" : String(rule.weekday));
  const [notifyMinutes, setNotifyMinutes] = useState(String(rule.notifyBeforeMinutes));
  const [platforms, setPlatforms] = useState<string[]>(rule.defaultPlatforms);
  const [notifyEmail, setNotifyEmail] = useState(rule.notifyEmail);
  const [isPending, startTransition] = useTransition();

  const togglePlatform = (platform: string) => {
    setPlatforms((prev) => (prev.includes(platform) ? prev.filter((item) => item !== platform) : [...prev, platform]));
  };

  const handleSave = () => {
    startTransition(async () => {
      const parsedMinutes = Number.parseInt(notifyMinutes, 10);
      const res = await updateScheduleDefaultAction({
        kind: rule.kind,
        enabled,
        defaultTimeJst: timeJst,
        weekday: weekday === "daily" ? null : Number.parseInt(weekday, 10),
        notifyBeforeMinutes: Number.isFinite(parsedMinutes) ? parsedMinutes : 120,
        defaultPlatforms: platforms,
        notifyEmail,
      });
      if (!res.ok) {
        onError(res.reason);
        return;
      }
      onSaved(res.data);
    });
  };

  const inputClass =
    "h-9 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm text-[var(--text-primary)]";

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-extrabold text-[var(--text-primary)]">{t(`kinds.${rule.kind}`)}</h3>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="size-4 accent-brand-500"
          />
          {t("defaults.enabled")}
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--text-muted)]">{t("defaults.timeJst")}</span>
          <input
            type="time"
            value={timeJst}
            onChange={(event) => setTimeJst(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--text-muted)]">{t("defaults.cadence")}</span>
          <select value={weekday} onChange={(event) => setWeekday(event.target.value)} className={inputClass}>
            <option value="daily">{t("weekdays.daily")}</option>
            {([0, 1, 2, 3, 4, 5, 6] as const).map((day) => (
              <option key={day} value={String(day)}>
                {t(`weekdays.d${day}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-bold text-[var(--text-muted)]">{t("defaults.notifyBefore")}</span>
        <input
          type="number"
          min={0}
          max={1440}
          value={notifyMinutes}
          onChange={(event) => setNotifyMinutes(event.target.value)}
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-bold text-[var(--text-muted)]">{t("defaults.notifyEmail")}</span>
        <input
          type="email"
          placeholder={t("defaults.notifyEmailPlaceholder")}
          value={notifyEmail}
          onChange={(event) => setNotifyEmail(event.target.value)}
          className={inputClass}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-[var(--text-muted)]">{t("defaults.platforms")}</span>
        <div className="flex flex-wrap gap-1.5">
          {PLATFORMS_BY_KIND[rule.kind].map((platform) => {
            const active = platforms.includes(platform);
            return (
              <button
                key={platform}
                type="button"
                onClick={() => togglePlatform(platform)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  active
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
                }`}
              >
                {platformLabel(platform)}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        disabled={isPending}
        onClick={handleSave}
        className="pressable pop mt-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-bold text-white disabled:opacity-50"
      >
        <Save className="size-3.5" aria-hidden />
        {t("defaults.save")}
      </button>
    </div>
  );
}

function TaskCard({
  task,
  expanded,
  onToggle,
  onUpdated,
  onMessage,
}: {
  task: ScheduledTask;
  expanded: boolean;
  onToggle: () => void;
  onUpdated: (task: ScheduledTask, message?: string) => void;
  onMessage: (tone: "ok" | "err", text: string) => void;
}) {
  const t = useTranslations("admin.schedule");
  const platformLabel = usePlatformLabel();
  const actions = availableActions(task.status);
  const [editor, setEditor] = useState<DraftEditorState>(() => taskToEditor(task));
  const [swapLevel, setSwapLevel] = useState(task.payload.level ?? "");
  const swapLevels = EXAMS[task.payload.exam ?? "jlpt"].levels;
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const jstDisplay = utcIsoToJstParts(task.scheduledAt);
  const overdue = isOverdueUnconfirmed(task);

  const complianceIssues = useMemo(
    () =>
      validateTaskCompliance({
        kind: task.kind,
        platforms: editor.platforms,
        payload: {
          ...task.payload,
          blocks: editor.blocks,
          checklist: editor.checklist,
        },
      }),
    [task.kind, task.payload, editor.platforms, editor.blocks, editor.checklist],
  );

  const hasComplianceErrors = complianceIssues.some((issue) => issue.severity === "error");

  const copyText = async (index: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    window.setTimeout(() => setCopiedIndex(null), 1500);
  };

  const togglePlatform = (platform: string) => {
    setEditor((prev) => ({
      ...prev,
      platforms: prev.platforms.includes(platform)
        ? prev.platforms.filter((item) => item !== platform)
        : [...prev.platforms, platform],
    }));
  };

  const handleSave = () => {
    startTransition(async () => {
      const res = await updateScheduledTaskAction({
        id: task.id,
        title: editor.title,
        platforms: editor.platforms,
        scheduledDateJst: editor.scheduledDateJst,
        scheduledTimeJst: editor.scheduledTimeJst,
        payload: {
          ...task.payload,
          blocks: editor.blocks,
          ...(editor.checklist.length > 0 ? { checklist: editor.checklist } : {}),
        },
        notes: editor.notes,
        publishedUrls: editor.publishedUrls,
      });
      if (!res.ok) {
        onMessage("err", res.reason === "invalid" ? t("feedback.invalidInput") : t("feedback.actionFailed"));
        return;
      }
      setEditor(taskToEditor(res.data));
      onUpdated(res.data, t("feedback.taskSaved"));
    });
  };

  const handleSwapQuestion = () => {
    startTransition(async () => {
      const res = await swapDailyQuestionAction({
        id: task.id,
        level: swapLevel || undefined,
      });
      if (!res.ok) {
        onMessage("err", t("feedback.actionFailed"));
        return;
      }
      setEditor(taskToEditor(res.data));
      onUpdated(res.data, t("feedback.questionSwapped"));
    });
  };

  const handleTransition = (action: TaskAction) => {
    startTransition(async () => {
      const res = await transitionTaskStatusAction({ id: task.id, action });
      if (!res.ok) {
        onMessage("err", res.reason === "not_allowed" ? t("feedback.statusChanged") : t("feedback.actionFailed"));
        return;
      }
      onUpdated(res.data, t(`feedback.status_${action}`));
    });
  };

  const handleSendReminder = () => {
    startTransition(async () => {
      const res = await sendTaskReminderAction({ id: task.id });
      if (!res.ok) {
        if (res.reason === "missing_api_key") {
          onMessage("err", t("feedback.missingResendKey"));
        } else if (res.reason === "missing_recipient") {
          onMessage("err", t("feedback.missingRecipient"));
        } else {
          onMessage("err", t("feedback.emailFailed"));
        }
        return;
      }
      onUpdated({ ...task, notifiedAt: res.notifiedAt }, t("feedback.emailSent"));
    });
  };

  const inputClass =
    "h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-sm text-[var(--text-primary)]";

  return (
    <article className="card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-[var(--surface-subtle)] sm:p-5"
      >
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
              {t(`kinds.${task.kind}`)}
            </span>
            <span className={`rounded-lg border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass(task.status)}`}>
              {t(`statuses.${task.status}`)}
            </span>
            {overdue && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                {t("overdueBadge")}
              </span>
            )}
            {complianceIssues.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                {t("complianceCount", { count: complianceIssues.length })}
              </span>
            )}
          </div>
          <h3 className="text-base font-extrabold text-[var(--text-primary)]">{task.title}</h3>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarClock className="size-3.5" aria-hidden />
              {jstDisplay.date} {jstDisplay.time} JST
            </span>
            {task.questionId && <span className="font-mono font-semibold">{task.questionId}</span>}
            <span>{task.platforms.map((p) => platformLabel(p)).join(" · ")}</span>
          </div>
        </div>
        <span className="text-[var(--text-muted)]">
          {expanded ? <ChevronUp className="size-5" aria-hidden /> : <ChevronDown className="size-5" aria-hidden />}
        </span>
      </button>

      {expanded && (
        <div className="flex flex-col gap-5 border-t border-[var(--border-nav)] p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.title")}</span>
              <input
                type="text"
                value={editor.title}
                onChange={(event) => setEditor((prev) => ({ ...prev, title: event.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.dateJst")}</span>
              <input
                type="date"
                value={editor.scheduledDateJst}
                onChange={(event) => setEditor((prev) => ({ ...prev, scheduledDateJst: event.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.timeJst")}</span>
              <input
                type="time"
                value={editor.scheduledTimeJst}
                onChange={(event) => setEditor((prev) => ({ ...prev, scheduledTimeJst: event.target.value }))}
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.platforms")}</span>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS_BY_KIND[task.kind].map((platform) => {
                  const active = editor.platforms.includes(platform);
                  return (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => togglePlatform(platform)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-brand-500 bg-brand-500 text-white"
                          : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {platformLabel(platform)}
                    </button>
                  );
                })}
              </div>
            </div>

            {task.kind === "daily_question" && task.status === "pending_review" && (
              <div className="flex items-end gap-2">
                {swapLevels.length > 1 && (
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.swapLevel")}</span>
                    <select
                      value={swapLevel}
                      onChange={(event) => setSwapLevel(event.target.value)}
                      className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-2.5 text-xs font-bold"
                    >
                      <option value="">{t("fields.autoLevel")}</option>
                      {swapLevels.map((level) => (
                        <option key={level} value={level}>
                          {level.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSwapQuestion}
                  className="pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  {t("actions.swapQuestion")}
                </button>
              </div>
            )}
          </div>

          {complianceIssues.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
              <p className="font-extrabold text-amber-800 dark:text-amber-200">{t("complianceTitle")}</p>
              <ul className="list-disc space-y-1 pl-4 text-amber-800 dark:text-amber-200">
                {complianceIssues.map((issue, index) => (
                  <li key={`${issue.platform}-${issue.messageKey}-${index}`}>
                    <span className="font-bold">[{platformLabel(issue.platform)}]</span>{" "}
                    {t(`compliance.${issue.messageKey}`, issue.params)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {editor.blocks.length > 0 && (
            <div className="flex flex-col gap-3">
              <h4 className="text-sm font-extrabold">{t("fields.contentBlocks")}</h4>
              <div className="grid gap-3 lg:grid-cols-2">
                {editor.blocks.map((block, index) => {
                  const isX = block.platform === "x";
                  const xCount = isX ? xLength(block.text) : null;
                  const isXhsTitle = block.platform === "xiaohongshu" && block.label.includes("标题");
                  const xhsTitleCount = isXhsTitle ? [...block.text.trim()].length : null;
                  return (
                    <div
                      key={`${block.platform}-${block.label}-${index}`}
                      className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[var(--surface-card)] px-2 py-0.5 text-xs font-extrabold">
                            {platformLabel(block.platform)}
                          </span>
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">{block.label}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {xCount !== null && (
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                xCount > X_LIMIT ? "text-rose-600 dark:text-rose-400" : "text-[var(--text-muted)]"
                              }`}
                            >
                              {xCount} / {X_LIMIT}
                            </span>
                          )}
                          {xhsTitleCount !== null && (
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                xhsTitleCount > XIAOHONGSHU_TITLE_LIMIT
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-[var(--text-muted)]"
                              }`}
                            >
                              {xhsTitleCount} / {XIAOHONGSHU_TITLE_LIMIT}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyText(index, block.text)}
                            className="pressable inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 text-xs font-bold"
                          >
                            {copiedIndex === index ? (
                              <Check className="size-3 text-emerald-500" aria-hidden />
                            ) : (
                              <Copy className="size-3" aria-hidden />
                            )}
                            {copiedIndex === index ? t("actions.copied") : t("actions.copy")}
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={isXhsTitle ? 2 : 5}
                        value={block.text}
                        onChange={(event) => {
                          const value = event.target.value;
                          setEditor((prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((item, idx) => (idx === index ? { ...item, text: value } : item)),
                          }));
                        }}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-2.5 text-xs leading-relaxed text-[var(--text-primary)]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {editor.checklist.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <h4 className="text-sm font-extrabold">{t("fields.checklist")}</h4>
              <div className="flex flex-col gap-2">
                {editor.checklist.map((item, index) => (
                  <div
                    key={item.id}
                    className="grid items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 sm:grid-cols-12"
                  >
                    <label className="flex items-center gap-2.5 sm:col-span-6">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setEditor((prev) => ({
                            ...prev,
                            checklist: prev.checklist.map((entry, idx) =>
                              idx === index ? { ...entry, done: checked } : entry,
                            ),
                          }));
                        }}
                        className="size-4 shrink-0 accent-brand-500"
                      />
                      <span className={`text-xs font-semibold ${item.done ? "line-through opacity-60" : ""}`}>
                        {item.label}
                      </span>
                    </label>
                    <input
                      type="text"
                      placeholder={t("fields.checklistValuePlaceholder")}
                      value={item.value ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setEditor((prev) => ({
                          ...prev,
                          checklist: prev.checklist.map((entry, idx) =>
                            idx === index ? { ...entry, value } : entry,
                          ),
                        }));
                      }}
                      className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-xs sm:col-span-6"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.notes")}</span>
              <textarea
                rows={3}
                value={editor.notes}
                onChange={(event) => setEditor((prev) => ({ ...prev, notes: event.target.value }))}
                placeholder={t("fields.notesPlaceholder")}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-3 text-sm text-[var(--text-primary)]"
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[var(--text-muted)]">{t("fields.publishedUrls")}</span>
              <div className="flex flex-col gap-2">
                {editor.platforms.map((platform) => (
                  <label key={platform} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 text-xs font-bold text-[var(--text-secondary)]">
                      {platformLabel(platform)}
                    </span>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={editor.publishedUrls[platform] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setEditor((prev) => ({
                          ...prev,
                          publishedUrls: { ...prev.publishedUrls, [platform]: value },
                        }));
                      }}
                      className="h-9 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 text-xs"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-nav)] pt-4">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSave}
              className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-50"
            >
              <Save className="size-4" aria-hidden />
              {t("actions.save")}
            </button>

            {actions.includes("approve") && (
              <button
                type="button"
                disabled={isPending || hasComplianceErrors}
                onClick={() => handleTransition("approve")}
                className="pressable pop inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                <CheckCircle2 className="size-4" aria-hidden />
                {t("actions.approve")}
              </button>
            )}

            {actions.includes("mark_published") && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleTransition("mark_published")}
                className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50"
              >
                <Check className="size-4" aria-hidden />
                {t("actions.markPublished")}
              </button>
            )}

            {actions.includes("skip") && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleTransition("skip")}
                className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-50"
              >
                <SkipForward className="size-4" aria-hidden />
                {t("actions.skip")}
              </button>
            )}

            {actions.includes("reopen") && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleTransition("reopen")}
                className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-50"
              >
                <RotateCcw className="size-4" aria-hidden />
                {t("actions.reopen")}
              </button>
            )}

            <button
              type="button"
              disabled={isPending}
              onClick={handleSendReminder}
              className="pressable ms-auto inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-50"
            >
              <Mail className="size-4" aria-hidden />
              {t("actions.sendReminder")}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
