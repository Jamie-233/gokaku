import { NextResponse } from "next/server";
import { checkCronAuth } from "@/server/cronAuth";
import { runScheduleTick } from "@/server/scheduleStore";

export const dynamic = "force-dynamic";

async function handle(request: Request): Promise<NextResponse> {
  const auth = checkCronAuth(request);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const summary = await runScheduleTick();
  if (!summary.ok) {
    return NextResponse.json(summary, { status: 503 });
  }
  return NextResponse.json(summary, { status: 200 });
}

export async function GET(request: Request): Promise<NextResponse> {
  return handle(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handle(request);
}
