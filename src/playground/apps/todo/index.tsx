import { createClient } from "@/lib/supabase/server";
import type { PlaygroundAppProps } from "@/playground/registry";
import { TodoBoard } from "./todo-board";

/**
 * Server entry: loads the signed-in user's lists for this project.
 * RLS guarantees users only ever see rows where owner_id = auth.uid().
 */
export default async function TodoApp({ project, user }: PlaygroundAppProps) {
  if (!user) {
    return <p className="text-sm text-fg-muted">Sign in to get your own todo lists.</p>;
  }

  const supabase = await createClient();
  const { data: lists } = await supabase
    .from("todo_lists")
    .select("id, name, sort_order, created_at, todo_items(id, text, done, sort_order, created_at)")
    .eq("project_id", project.id)
    .order("sort_order")
    .order("created_at");

  const normalized = (lists ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    items: [...(l.todo_items ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
    ),
  }));

  return <TodoBoard projectId={project.id} slug={project.slug} initialLists={normalized} />;
}
