import { NextResponse } from "next/server";
import { checkCronAuth } from "@/server/cronAuth";
import { sendEmail } from "@/server/email";
import { supabaseReminderStore } from "@/server/reminderStore";
import { runStudyReminders } from "@/server/studyReminders";

export const dynamic = "force-dynamic";

async function handle(request: Request): Promise<NextResponse> {
  const auth = checkCronAuth(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const store = supabaseReminderStore();
  if (!store) return NextResponse.json({ ok: false, error: "database_unavailable" }, { status: 503 });
  const summary = await runStudyReminders(store, (message) => sendEmail(message), Date.now());
  return NextResponse.json(summary, { status: 200 });
}

export async function GET(request: Request): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handle(request);
}
