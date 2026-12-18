import { createClient } from "@supabase/supabase-js";
import { SupabaseConfigError, supabaseScriptConfig } from "../src/auth/config.ts";
import { planImport, runImport, supabaseImportWriter } from "../src/content/importPlan.ts";
import { formatError, validateContent } from "../src/content/validate.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";

let scriptConfig;
try {
  scriptConfig = supabaseScriptConfig();
} catch (error) {
  console.error(error instanceof SupabaseConfigError ? error.message : "Supabase script configuration validation failed");
  process.exit(1);
}

const { content, errors } = validateContent(await readWorkingSnapshot(process.cwd()));
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  console.error("import aborted: content is invalid");
  process.exit(1);
}

const supabase = createClient(scriptConfig.url, scriptConfig.serviceRoleKey, { auth: { persistSession: false } });
const writer = supabaseImportWriter(supabase);

const steps = planImport(content);
await runImport(steps, writer);
console.log(steps.map((step) => (step.kind === "upsert" ? `${step.table}: ${step.rows.length}` : `${step.mockId}: ${step.questionIds.length}`)).join(", "));
