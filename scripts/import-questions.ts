import { createClient } from "@supabase/supabase-js";
import { planImport, runImport, type ImportWriter } from "../src/content/importPlan.ts";
import { formatError, validateContent } from "../src/content/validate.ts";
import { readWorkingSnapshot } from "../src/content/snapshotFs.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}

const { content, errors } = validateContent(await readWorkingSnapshot(process.cwd()));
if (errors.length > 0) {
  for (const error of errors) console.error(formatError(error));
  console.error("import aborted: content is invalid");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
const writer: ImportWriter = {
  async upsert({ table, onConflict, rows }) {
    const { error } = await supabase.from(table).upsert(rows, { onConflict });
    if (error) throw new Error(`upsert into ${table} failed: ${error.message}`);
  },
};

const steps = planImport(content);
await runImport(steps, writer);
console.log(steps.map((step) => `${step.table}: ${step.rows.length}`).join(", "));
