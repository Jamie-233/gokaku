import { createClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/auth/server";
import { supabaseConfig } from "@/auth/config";

export async function isAdmin(): Promise<boolean> {
  const supabase = await createSupabaseServer();
  if (!supabase) return false;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { data } = await supabase.from("profiles").select("role").eq("user_id", auth.user.id).maybeSingle();
  return data?.role === "admin";
}

export function createServiceClient() {
  const config = supabaseConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config || !serviceRoleKey) return null;
  return createClient(config.url, serviceRoleKey, { auth: { persistSession: false } });
}
