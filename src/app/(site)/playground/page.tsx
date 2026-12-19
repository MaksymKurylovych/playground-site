import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedProjects } from "@/lib/data";
import { ProjectCard } from "@/components/project-card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Playground",
  description: "Things I build for fun.",
};

export default async function PlaygroundPage({ searchParams }: PageProps<"/playground">) {
  const { tag } = await searchParams;
  const activeTag = typeof tag === "string" ? tag : null;
  const projects = await getPublishedProjects();
  const allTags = Array.from(new Set(projects.flatMap((p) => p.tags))).sort();
  const visible = activeTag ? projects.filter((p) => p.tags.includes(activeTag)) : projects;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Playground</h1>
        <p className="text-fg-muted">Experiments, toys and side projects. Some need a (free) account.</p>
      </header>

      {allTags.length ? (
        <nav className="flex flex-wrap gap-2" aria-label="Filter by tag">
          <TagLink href="/playground" active={!activeTag}>
            All
          </TagLink>
          {allTags.map((t) => (
            <TagLink key={t} href={`/playground?tag=${encodeURIComponent(t)}`} active={activeTag === t}>
              #{t}
            </TagLink>
          ))}
        </nav>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-12 text-center text-fg-muted">
          Nothing here yet - check back soon.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function TagLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-full border px-3 py-1 text-sm",
        active ? "border-accent bg-accent text-accent-fg" : "border-border hover:bg-muted",
      )}
    >
      {children}
    </Link>
  );
}
