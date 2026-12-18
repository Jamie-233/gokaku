import { parseArgs } from "node:util";
import { INHERITED_PRODUCTION_TARGET_NOTE, inspectSupabaseEnvironment, type SupabaseValidationMode } from "../src/auth/config.ts";

const VALID_MODES = new Set<string>(["auto", "app", "script"]);

let parsed;
try {
  parsed = parseArgs({
    options: {
      mode: { type: "string", default: "auto" },
      json: { type: "boolean", default: false },
    },
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "invalid arguments");
  process.exit(1);
}

const rawMode = parsed.values.mode ?? "auto";
if (!VALID_MODES.has(rawMode)) {
  console.error("--mode must be auto, app, or script");
  process.exit(1);
}

const report = inspectSupabaseEnvironment(
  undefined,
  rawMode as "auto" | SupabaseValidationMode,
);

if (parsed.values.json) {
  const stream = report.ok ? process.stdout : process.stderr;
  stream.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

const summary = [
  `mode=${report.mode}`,
  `environment=${report.environment}`,
  `target=${report.targetKind}`,
  `anonKey=${report.anonKeyFormat}(projectClaim=${report.anonKeyProjectVerifiable ? "yes" : "no"})`,
  `serviceRoleKey=${report.serviceRoleKeyFormat}(projectClaim=${report.serviceRoleKeyProjectVerifiable ? "yes" : "no"})`,
  ...(report.notes.length > 0 ? [`notes=${report.notes.join(",")}`] : []),
].join(" ");

if (report.ok) {
  if (report.notes.includes(INHERITED_PRODUCTION_TARGET_NOTE)) {
    console.warn(
      "[supabase-env:warning] Preview inherited production Supabase settings; Supabase is disabled and only bundled samples are served. Limit production variables to the Production environment.",
    );
  }
  console.log(`[supabase-env:ok] ${summary}`);
  process.exit(0);
}

console.error(`[supabase-env:failed] code=${report.code} ${summary}`);
console.error(report.message);
process.exit(1);
