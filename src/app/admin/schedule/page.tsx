import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ADMIN_LOCALE, requireAdmin } from "@/admin/guard";
import { AdminPage, TimezoneNote, Unavailable } from "@/components/admin/AdminParts";
import { ScheduleHub } from "@/components/admin/ScheduleHub";
import { loadScheduleDefaults, loadScheduledTasks } from "@/server/scheduleStore";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.schedule" });
  return { title: t("title") };
}

export default async function AdminSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ task?: string }>;
}) {
  await requireAdmin();
  const [t, params, defaults, tasks] = await Promise.all([
    getTranslations({ locale: ADMIN_LOCALE, namespace: "admin.schedule" }),
    searchParams,
    loadScheduleDefaults(),
    loadScheduledTasks(),
  ]);

  return (
    <AdminPage title={t("title")} intro={t("intro")} aside={<TimezoneNote />}>
      {defaults && tasks ? (
        <ScheduleHub
          initialDefaults={defaults}
          initialTasks={tasks}
          initialSelectedTaskId={params.task ?? null}
        />
      ) : (
        <Unavailable />
      )}
    </AdminPage>
  );
}
