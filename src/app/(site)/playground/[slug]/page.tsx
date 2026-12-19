import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectBySlug, isProjectMember } from "@/lib/data";
import { getProfile, getUser } from "@/lib/auth/session";
import { decideAccess } from "@/lib/auth/access";
import { getRegistryEntry } from "@/playground/registry";
import { Markdown } from "@/components/markdown";
import { AccessBadge } from "@/components/project-card";
import { Badge, Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";

export async function generateMetadata({ params }: PageProps<"/playground/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) return {};
  return { title: project.title, description: project.short_description };
}

export default async function ProjectPage({ params }: PageProps<"/playground/[slug]">) {
  const { slug } = await params;
  const [project, user, profile] = await Promise.all([getProjectBySlug(slug), getUser(), getProfile()]);

  // RLS hides drafts from non-admins, so a missing row covers both cases.
  if (!project) notFound();

  const isAdmin = profile?.role === "admin";
  const isMember = user && project.access_mode === "invite" ? await isProjectMember(project.id, user.id) : false;
  const decision = profile?.banned
    ? "forbidden"
    : decideAccess({ accessMode: project.access_mode, isSignedIn: !!user, isAdmin, isMember });
  const entry = getRegistryEntry(project.component_key);

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Link href="/playground" className="text-sm text-fg-muted hover:underline">
          ← Playground
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight">{project.title}</h1>
          <AccessBadge mode={project.access_mode} />
          {project.status !== "published" ? <Badge tone="warning">{project.status} (admin preview)</Badge> : null}
        </div>
        {project.short_description ? <p className="text-fg-muted">{project.short_description}</p> : null}
        <div className="flex flex-wrap gap-3 text-sm">
          {project.external_url ? (
            <a href={project.external_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Open live ↗
            </a>
          ) : null}
          {project.repo_url ? (
            <a href={project.repo_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              Source ↗
            </a>
          ) : null}
          {isAdmin ? (
            <Link href={`/admin/projects/${project.id}`} className="text-fg-muted hover:underline">
              Edit in admin
            </Link>
          ) : null}
        </div>
      </header>

      {entry ? (
        <Card className="p-3 sm:p-6">
          {decision === "allowed" ? (
            <AppSlot load={entry.load} project={project} user={user} />
          ) : decision === "login-required" ? (
            <Gate
              title="Sign in to use this app"
              text="Each person gets their own private data. It's free and takes 10 seconds."
            >
              <Link
                href={`/login?next=${encodeURIComponent(`/playground/${project.slug}`)}`}
                className={buttonClasses("primary")}
              >
                Sign in
              </Link>
              <Link
                href={`/signup?next=${encodeURIComponent(`/playground/${project.slug}`)}`}
                className={buttonClasses("secondary")}
              >
                Create account
              </Link>
            </Gate>
          ) : (
            <Gate
              title="Invite only"
              text="This app is limited to invited people. If you received an invite link, open it while signed in with the invited email."
            />
          )}
        </Card>
      ) : null}

      <Markdown>{project.body_md}</Markdown>
    </div>
  );
}

async function AppSlot({
  load,
  ...props
}: {
  load: NonNullable<ReturnType<typeof getRegistryEntry>>["load"];
} & import("@/playground/registry").PlaygroundAppProps) {
  const { default: App } = await load();
  return <App {...props} />;
}

function Gate({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-3xl">🔒</p>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-md text-sm text-fg-muted">{text}</p>
      {children ? <div className="flex gap-2 pt-2">{children}</div> : null}
    </div>
  );
}
