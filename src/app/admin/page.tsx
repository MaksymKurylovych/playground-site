import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";

export default async function AdminDashboard() {
  await requireAdmin();
  const supabase = await createClient();
  const [projects, users, recent] = await Promise.all([
    supabase.from("projects").select("status"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("email, display_name, created_at").order("created_at", { ascending: false }).limit(5),
  ]);

  const byStatus = (s: string) => projects.data?.filter((p) => p.status === s).length ?? 0;
  const stats = [
    { label: "Published", value: byStatus("published") },
    { label: "Drafts", value: byStatus("draft") },
    { label: "Archived", value: byStatus("archived") },
    { label: "Users", value: users.count ?? 0 },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <div className="flex gap-2">
          <Link href="/admin/projects/new" className={buttonClasses("primary", "sm")}>
            + New project
          </Link>
          <Link href="/admin/cv" className={buttonClasses("secondary", "sm")}>
            Edit CV
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-sm text-fg-muted">{s.label}</p>
            <p className="text-3xl font-bold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="mb-3 font-semibold">Recent sign-ups</h2>
        <ul className="divide-y divide-border text-sm">
          {(recent.data ?? []).map((u) => (
            <li key={u.email} className="flex justify-between py-2">
              <span>
                {u.display_name} <span className="text-fg-muted">· {u.email}</span>
              </span>
              <span className="text-fg-muted">{new Date(u.created_at).toLocaleDateString("en")}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
