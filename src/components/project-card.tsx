import Link from "next/link";
import { isZoneSlug } from "@/lib/zones";
import { Badge } from "@/components/ui/card";
import type { Project } from "@/lib/types";

export function AccessBadge({ mode }: { mode: Project["access_mode"] }) {
  if (mode === "public") return null;
  return (
    <Badge tone={mode === "invite" ? "warning" : "accent"} title={mode === "invite" ? "Invite only" : "Login required"}>
      🔒 {mode === "invite" ? "Invite only" : "Login"}
    </Badge>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  const zone = isZoneSlug(project.slug);
  const href =
    zone || project.component_key || project.body_md ? `/playground/${project.slug}` : (project.external_url ?? "#");
  const external = !href.startsWith("/");
  // Zones are other deployments behind a rewrite: they need a full page load, not client-side navigation.
  const Anchor = external || zone ? "a" : Link;

  return (
    <Anchor
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="aspect-[16/9] overflow-hidden bg-gradient-to-br from-accent/30 via-accent/10 to-transparent">
        {project.cover_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary Supabase Storage URL
          <img
            src={project.cover_image_url}
            alt=""
            className="h-full w-full object-cover transition group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl font-bold text-accent/60">
            {project.title.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-semibold group-hover:text-accent">
            {project.title}
            {external ? <span className="text-fg-muted"> ↗</span> : null}
          </h2>
          <AccessBadge mode={project.access_mode} />
        </div>
        <p className="line-clamp-2 text-sm text-fg-muted">{project.short_description}</p>
        {project.tags.length ? (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
            {project.tags.map((t) => (
              <Badge key={t}>#{t}</Badge>
            ))}
          </div>
        ) : null}
      </div>
    </Anchor>
  );
}
