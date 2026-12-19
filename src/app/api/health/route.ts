import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

/**
 * Lightweight DB ping. A GitHub Actions cron hits this every few days so the
 * free Supabase project never reaches 7 days of inactivity (which pauses it).
 */
export async function GET() {
  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false },
  });
  const { error } = await supabase.from("cv_profile").select("id").limit(1);
  return Response.json(
    { ok: !error, at: new Date().toISOString(), ...(error ? { error: error.message } : {}) },
    { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
