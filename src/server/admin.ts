import { createClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/auth/server";
import { supabaseConfig } from "@/auth/config";

type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createSupabaseServer>>>;

export async function hasAdminRole(supabase: SupabaseServer, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("role").eq("user_id", userId).maybeSingle();
  return data?.role === "admin";
}

export async function isAdmin(): Promise<boolean> {
  const supabase = await createSupabaseServer();
  if (!supabase) return false;
  const { data: auth } = await supabase.auth.getUser();
  return auth.user ? hasAdminRole(supabase, auth.user.id) : false;
}

export function createServiceClient() {
  const config = supabaseConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config || !serviceRoleKey) return null;
  return createClient(config.url, serviceRoleKey, { auth: { persistSession: false } });
}
