import type { Metadata } from "next";
import Link from "next/link";
import { getCv } from "@/lib/data";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";
import { formatRange } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getCv();
  if (!profile) return {};
  return {
    title: { absolute: `${profile.full_name} - ${profile.headline}` },
    description: profile.summary_md.slice(0, 160),
  };
}

export default async function CvPage() {
  const { profile, sections } = await getCv();

  if (!profile) {
    return (
      <div className="py-20 text-center text-fg-muted">
        <p>No CV yet.</p>
        <p className="text-sm">
          Sign in as admin and fill it in at <Link href="/admin/cv" className="text-accent underline">/admin/cv</Link>.
        </p>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl space-y-12">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {profile.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- arbitrary Supabase Storage URL
          <img
            src={profile.avatar_url}
            alt=""
            className="h-28 w-28 shrink-0 rounded-full border border-border object-cover"
          />
        ) : null}
        <div className="flex-1 space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">{profile.full_name}</h1>
          <p className="text-lg text-accent">{profile.headline}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
            {profile.location ? <span>📍 {profile.location}</span> : null}
            {profile.email ? (
              <a href={`mailto:${profile.email}`} className="hover:underline">
                ✉️ {profile.email}
              </a>
            ) : null}
            {profile.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="hover:underline">
                ↗ {l.label}
              </a>
            ))}
          </p>
        </div>
        <PrintButton />
      </header>

      {profile.summary_md ? <Markdown className="text-[15px]">{profile.summary_md}</Markdown> : null}

      {sections.map((section) => (
        <section key={section.id} className="space-y-5">
          <h2 className="border-b border-border pb-2 text-sm font-semibold uppercase tracking-widest text-fg-muted">
            {section.title}
          </h2>

          {section.kind === "skills" ? (
            <div className="space-y-3">
              {section.items.map((item) => (
                <div key={item.id} className="print-break-avoid">
                  {item.title ? <p className="mb-2 text-sm font-medium">{item.title}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    {item.tags.map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ol className="space-y-6">
              {section.items.map((item) => {
                const range = formatRange(item.start_date, item.end_date, item.is_current);
                return (
                  <li key={item.id} className="print-break-avoid grid gap-1 sm:grid-cols-[140px_1fr] sm:gap-6">
                    <p className="text-sm tabular-nums text-fg-muted">{range}</p>
                    <div className="space-y-1.5">
                      <h3 className="font-semibold">
                        {item.url ? (
                          <a href={item.url} target="_blank" rel="noreferrer" className="hover:underline">
                            {item.title}
                          </a>
                        ) : (
                          item.title
                        )}
                        {item.org ? <span className="font-normal text-fg-muted"> · {item.org}</span> : null}
                      </h3>
                      {item.subtitle || item.location ? (
                        <p className="text-sm text-fg-muted">
                          {[item.subtitle, item.location].filter(Boolean).join(" · ")}
                        </p>
                      ) : null}
                      <Markdown className="text-sm">{item.description_md}</Markdown>
                      {item.tags.length ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.tags.map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ))}

      <aside className="no-print rounded-2xl border border-border bg-surface p-6 text-center">
        <p className="text-sm text-fg-muted">Want to see what I build for fun?</p>
        <Link href="/playground" className="mt-2 inline-block font-medium text-accent hover:underline">
          Visit the playground →
        </Link>
      </aside>
    </article>
  );
}
