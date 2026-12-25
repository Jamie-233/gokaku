import { cookies } from "next/headers";
import {
  campaignLabel,
  DIAGNOSTIC_FINISH_COOKIE,
  DIAGNOSTIC_FINISH_MAX_AGE_SECONDS,
  encodeDiagnosticFinish,
  type DiagnosticFinish,
} from "@/analytics/diagnosticFinish";
import { jstDateIso } from "@/domain/jlptSchedule";
import { isLanguageCode, type LanguageCode } from "@/i18n/languages";
import { getSignedInUser } from "@/server/access";
import { readAttribution } from "@/server/attribution";
import { countDiagnosticFinish, isCountableAccount, readDiagnosticFinish, saveAccountDiagnostic } from "@/server/diagnosticFinish";

const MAX_BODY_LENGTH = 1000;

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

async function readReport(request: Request): Promise<{ locale: LanguageCode; campaign: string | null } | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) return null;
  try {
    const { locale, campaign } = JSON.parse(text) as Record<string, unknown>;
    if (typeof locale !== "string" || !isLanguageCode(locale)) return null;
    return { locale, campaign: typeof campaign === "string" ? campaign : null };
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const report = await readReport(request);
  if (!report) return new Response(null, { status: 400 });

  const done = new Response(null, { status: 204 });
  const [user, earlier] = await Promise.all([getSignedInUser(), readDiagnosticFinish()]);
  if (earlier) {
    if (user) await saveAccountDiagnostic(user.id, earlier);
    return done;
  }
  if (user && !(await isCountableAccount(user.id))) return done;

  const finish: DiagnosticFinish = {
    finishedOn: jstDateIso(Date.now()),
    campaign: campaignLabel(report.campaign ?? (await readAttribution())?.campaign),
    locale: report.locale,
  };
  if (!(await countDiagnosticFinish(finish, request.headers.get("x-vercel-forwarded-for")))) return done;

  (await cookies()).set(DIAGNOSTIC_FINISH_COOKIE, encodeDiagnosticFinish(finish), {
    maxAge: DIAGNOSTIC_FINISH_MAX_AGE_SECONDS,
    httpOnly: true,
    sameSite: "lax",
    secure: request.headers.get("origin")?.startsWith("https:"),
    path: "/",
  });
  if (user) await saveAccountDiagnostic(user.id, finish);
  return done;
}
