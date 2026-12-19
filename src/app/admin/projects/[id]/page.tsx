import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { registryOptions } from "@/playground/registry";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import type { Project } from "@/lib/types";
import { deleteInvite, deleteProject, removeMember } from "../../actions";
import { ProjectForm } from "../project-form";
import { AddMemberForm, CopyLink, InviteForm } from "./members-forms";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params, searchParams }: PageProps<"/admin/projects/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: project }, { data: members }, { data: invites }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("project_members")
      .select("user_id, created_at, profiles(email, display_name)")
      .eq("project_id", id)
      .order("created_at"),
    supabase
      .from("project_invites")
      .select("*")
      .eq("project_id", id)
      .is("accepted_at", null)
      .order("created_at", { ascending: false }),
  ]);
  if (!project) notFound();
  const p = project as Project;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin/projects" className="text-sm text-fg-muted hover:underline">
            ← Projects
          </Link>
          <h1 className="text-2xl font-semibold">{p.title}</h1>
        </div>
        <Link href={`/playground/${p.slug}`} className="text-sm text-accent hover:underline">
          View page ↗
        </Link>
      </div>

      <ProjectForm
        project={p}
        registryOptions={registryOptions}
        notice={created ? "Project created." : undefined}
      />

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Members</h2>
          <p className="text-sm text-fg-muted">
            {p.access_mode === "invite"
              ? "Only these users (and you) can open this app."
              : "Members only matter when Login is set to \"Invite only\"."}
          </p>
        </div>

        <ul className="divide-y divide-border rounded-lg border border-border text-sm">
          {(members ?? []).length === 0 ? <li className="p-3 text-fg-muted">No members yet.</li> : null}
          {(members ?? []).map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-3 p-3">
              <span>
                {m.profiles?.display_name} <span className="text-fg-muted">· {m.profiles?.email}</span>
              </span>
              <form action={removeMember}>
                <input type="hidden" name="project_id" value={p.id} />
                <input type="hidden" name="user_id" value={m.user_id} />
                <Button variant="ghost" size="sm" className="text-red-600">
                  Remove
                </Button>
              </form>
            </li>
          ))}
        </ul>

        <AddMemberForm projectId={p.id} />

        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Invite links</h3>
          <p className="text-xs text-fg-muted">
            For people who haven&apos;t signed up yet. They sign up with the invited email, open the link, and get
            access. Links expire after 14 days.
          </p>
          <InviteForm projectId={p.id} />
          <ul className="space-y-2">
            {(invites ?? []).map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2 text-sm">
                <span className="font-medium">{inv.email}</span>
                <span className="text-xs text-fg-muted">
                  expires {new Date(inv.expires_at).toLocaleDateString("en")}
                </span>
                <CopyLink url={`${env.siteUrl}/invite/${inv.token}`} />
                <form action={deleteInvite} className="ml-auto">
                  <input type="hidden" name="id" value={inv.id} />
                  <input type="hidden" name="project_id" value={p.id} />
                  <Button variant="ghost" size="sm" className="text-red-600">
                    Revoke
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card className="space-y-3 border-red-500/30">
        <h2 className="font-semibold text-red-600 dark:text-red-400">Delete project</h2>
        <p className="text-sm text-fg-muted">
          Removes the project, its members and invites, and all user data stored by its app (e.g. todo lists).
        </p>
        <form action={deleteProject}>
          <input type="hidden" name="id" value={p.id} />
          <Button variant="danger" size="sm">
            Delete permanently
          </Button>
        </form>
      </Card>
    </div>
  );
}
