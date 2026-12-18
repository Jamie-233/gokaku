import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SupabaseConfigError, supabaseScriptConfig } from "../src/auth/config.ts";
import { planStudyImport, validateStudyCsvFiles } from "../src/study/validate.ts";

let scriptConfig;
try {
  scriptConfig = supabaseScriptConfig();
} catch (error) {
  console.error(error instanceof SupabaseConfigError ? error.message : "Supabase script configuration validation failed");
  process.exit(1);
}

const studyDir = path.join(process.cwd(), "content/jlpt/study");
const files = fs
  .readdirSync(studyDir)
  .filter((name) => name.endsWith(".csv"))
  .sort()
  .map((name) => ({ name, text: fs.readFileSync(path.join(studyDir, name), "utf8") }));

const { bundle, errors } = validateStudyCsvFiles(files, null);
if (errors.length > 0) {
  for (const error of errors) console.error(error);
  console.error("study import aborted: content is invalid");
  process.exit(1);
}

const supabase = createClient(scriptConfig.url, scriptConfig.serviceRoleKey, { auth: { persistSession: false } });
const steps = planStudyImport(bundle);
for (const step of steps) {
  const { error } = await supabase.from(step.table).upsert(step.rows, { onConflict: step.onConflict });
  if (error) {
    console.error(`upsert into ${step.table} failed: ${error.message}`);
    process.exit(1);
  }
}
console.log(steps.map((step) => `${step.table}: ${step.rows.length}`).join(", "));
