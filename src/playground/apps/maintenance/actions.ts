"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth/session";
import { INTERVAL_UNITS } from "./due";

// RLS enforces ownership + project access; these actions only validate input.
type Result = { error?: string; id?: string };

const uuid = z.uuid();
const isoDate = z.iso.date();

async function ctx(slug: string) {
  const user = await getUser();
  if (!user) throw new Error("Not signed in");
  z.string().regex(/^[a-z0-9-]+$/).parse(slug);
  return { supabase: await createClient(), refresh: () => revalidatePath(`/playground/${slug}`) };
}

function fail(e: unknown): Result {
  if (e instanceof z.ZodError) return { error: e.issues[0].message };
  return { error: e instanceof Error ? e.message : String(e) };
}

const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40),
  emoji: z
    .string()
    .trim()
    .max(8)
    .transform((v) => v || null),
});

export type CategoryInput = z.input<typeof categorySchema>;

export async function saveCategory(slug: string, projectId: string, id: string | null, input: CategoryInput) {
  try {
    const { supabase, refresh } = await ctx(slug);
    const values = categorySchema.parse(input);
    if (id) {
      const { error } = await supabase.from("maint_categories").update(values).eq("id", uuid.parse(id));
      if (error) throw new Error(error.message);
      refresh();
      return { id } satisfies Result;
    }
    const { data, error } = await supabase
      .from("maint_categories")
      .insert({ ...values, project_id: uuid.parse(projectId) })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    refresh();
    return { id: data.id } satisfies Result;
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCategory(slug: string, id: string): Promise<Result> {
  try {
    const { supabase, refresh } = await ctx(slug);
    const { error } = await supabase.from("maint_categories").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return {};
  } catch (e) {
    return fail(e);
  }
}

const itemSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  notes: z.string().trim().max(1000),
  category_id: z
    .string()
    .transform((v) => v || null)
    .pipe(z.uuid().nullable()),
  interval_value: z.coerce.number().int("Interval must be a whole number").min(1, "Interval must be at least 1").max(1000),
  interval_unit: z.enum(INTERVAL_UNITS),
  last_done_at: isoDate,
  remind_days_before: z.coerce.number().int().min(0, "Reminder can't be negative").max(365),
});

export type ItemInput = z.input<typeof itemSchema>;

export async function saveItem(slug: string, projectId: string, id: string | null, input: ItemInput) {
  try {
    const { supabase, refresh } = await ctx(slug);
    const values = itemSchema.parse(input);
    if (id) {
      const { error } = await supabase.from("maint_items").update(values).eq("id", uuid.parse(id));
      if (error) throw new Error(error.message);
      refresh();
      return { id } satisfies Result;
    }
    const { data, error } = await supabase
      .from("maint_items")
      .insert({ ...values, project_id: uuid.parse(projectId) })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    // The starting date counts as the first service in the history.
    await supabase.from("maint_logs").insert({ item_id: data.id, done_at: values.last_done_at, note: "Started tracking" });
    refresh();
    return { id: data.id } satisfies Result;
  } catch (e) {
    return fail(e);
  }
}

export async function deleteItem(slug: string, id: string): Promise<Result> {
  try {
    const { supabase, refresh } = await ctx(slug);
    const { error } = await supabase.from("maint_items").delete().eq("id", uuid.parse(id));
    if (error) throw new Error(error.message);
    refresh();
    return {};
  } catch (e) {
    return fail(e);
  }
}

/** Logs a service and restarts the countdown from that date. */
export async function markDone(slug: string, itemId: string, doneAt: string, note: string): Promise<Result> {
  try {
    const { supabase, refresh } = await ctx(slug);
    const id = uuid.parse(itemId);
    const date = isoDate.parse(doneAt);
    const { error } = await supabase
      .from("maint_logs")
      .insert({ item_id: id, done_at: date, note: z.string().trim().max(500).parse(note) });
    if (error) throw new Error(error.message);
    await syncLastDone(supabase, id);
    refresh();
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function deleteLog(slug: string, itemId: string, logId: string): Promise<Result> {
  try {
    const { supabase, refresh } = await ctx(slug);
    const { error } = await supabase.from("maint_logs").delete().eq("id", uuid.parse(logId));
    if (error) throw new Error(error.message);
    await syncLastDone(supabase, uuid.parse(itemId));
    refresh();
    return {};
  } catch (e) {
    return fail(e);
  }
}

/** last_done_at always follows the most recent log entry (backdated entries and deletions stay consistent). */
async function syncLastDone(supabase: Awaited<ReturnType<typeof createClient>>, itemId: string) {
  const { data } = await supabase
    .from("maint_logs")
    .select("done_at")
    .eq("item_id", itemId)
    .order("done_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data) {
    const { error } = await supabase.from("maint_items").update({ last_done_at: data.done_at }).eq("id", itemId);
    if (error) throw new Error(error.message);
  }
}

// ---------------------------------------------------------------------------
// Web push subscriptions (shared table, scoped to the signed-in user by RLS)
// ---------------------------------------------------------------------------

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export async function savePushSubscription(sub: unknown, timeZone: string, userAgent: string): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error("Not signed in");
    const parsed = subscriptionSchema.parse(sub);
    const tz = z
      .string()
      .max(64)
      .refine((v) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: v });
          return true;
        } catch {
          return false;
        }
      })
      .catch("UTC")
      .parse(timeZone);
    const supabase = await createClient();
    // The browser may re-issue the same endpoint; replace it so it stays owned by this user.
    await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.endpoint);
    const { error } = await supabase.from("push_subscriptions").insert({
      endpoint: parsed.endpoint,
      p256dh: parsed.keys.p256dh,
      auth: parsed.keys.auth,
      time_zone: tz,
      user_agent: userAgent.slice(0, 200),
    });
    if (error) throw new Error(error.message);
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error("Not signed in");
    const supabase = await createClient();
    await supabase.from("push_subscriptions").delete().eq("endpoint", z.url().parse(endpoint));
    return {};
  } catch (e) {
    return fail(e);
  }
}
