import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { registryOptions } from "@/playground/registry";
import { ProjectForm } from "../project-form";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/projects" className="text-sm text-fg-muted hover:underline">
          ← Projects
        </Link>
        <h1 className="text-2xl font-semibold">New project</h1>
      </div>
      <ProjectForm registryOptions={registryOptions} />
    </div>
  );
}
