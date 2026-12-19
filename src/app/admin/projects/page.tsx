import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { Badge } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { AccessBadge } from "@/components/project-card";
import type { Project } from "@/lib/types";
import { moveProject } from "../actions";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("*")
    .order("sort_order")
    .order("created_at", { ascending: false });
  const projects = (data ?? []) as Project[];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <Link href="/admin/projects/new" className={buttonClasses("primary", "sm")}>
          + New project
        </Link>
      </div>

      {projects.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-fg-muted">
          No projects yet.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {projects.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex flex-col">
                <MoveButton id={p.id} direction="up" disabled={i === 0} />
                <MoveButton id={p.id} direction="down" disabled={i === projects.length - 1} />
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/admin/projects/${p.id}`} className="font-medium hover:underline">
                  {p.title}
                </Link>
                <p className="truncate text-xs text-fg-muted">
                  /playground/{p.slug}
                  {p.component_key ? ` · app: ${p.component_key}` : ""}
                </p>
              </div>
              <AccessBadge mode={p.access_mode} />
              <Badge tone={p.status === "published" ? "success" : p.status === "draft" ? "warning" : "neutral"}>
                {p.status}
              </Badge>
              <Link href={`/playground/${p.slug}`} className="text-xs text-fg-muted hover:underline">
                View
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MoveButton({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  return (
    <form action={moveProject}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        disabled={disabled}
        className="px-1 text-xs leading-none text-fg-muted hover:text-fg disabled:opacity-20"
        aria-label={`Move ${direction}`}
      >
        {direction === "up" ? "▲" : "▼"}
      </button>
    </form>
  );
}
