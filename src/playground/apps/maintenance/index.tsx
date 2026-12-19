import { createClient } from "@/lib/supabase/server";
import type { PlaygroundAppProps } from "@/playground/registry";
import { MaintenanceBoard, type Category, type Item } from "./board";
import type { IntervalUnit } from "./due";

const HISTORY_PER_ITEM = 10;

/** Server entry: loads the signed-in user's categories, items and recent history (RLS-scoped). */
export default async function MaintenanceApp({ project, user }: PlaygroundAppProps) {
  if (!user) {
    return <p className="text-sm text-fg-muted">Sign in to track your own maintenance.</p>;
  }

  const supabase = await createClient();
  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase
      .from("maint_categories")
      .select("id, name, emoji, sort_order")
      .eq("project_id", project.id)
      .order("sort_order")
      .order("name"),
    supabase
      .from("maint_items")
      .select(
        "id, category_id, name, notes, interval_value, interval_unit, last_done_at, remind_days_before, maint_logs(id, done_at, note)",
      )
      .eq("project_id", project.id)
      .order("done_at", { referencedTable: "maint_logs", ascending: false })
      .limit(HISTORY_PER_ITEM, { referencedTable: "maint_logs" }),
  ]);

  const normalized: Item[] = (items ?? []).map(({ maint_logs, ...i }) => ({
    ...i,
    interval_unit: i.interval_unit as IntervalUnit,
    logs: maint_logs ?? [],
  }));

  return (
    <MaintenanceBoard
      slug={project.slug}
      projectId={project.id}
      categories={(categories ?? []) as Category[]}
      items={normalized}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
    />
  );
}
