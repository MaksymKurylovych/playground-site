"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { Markdown } from "@/components/markdown";
import { ACCESS_MODE_LABELS, ACCESS_MODES, PROJECT_STATUSES, type ActionState, type Project } from "@/lib/types";
import { slugify } from "@/lib/utils";
import { createProject, updateProject } from "../actions";

type RegistryOption = { key: string; name: string; description: string; needsAuth: boolean };

export function ProjectForm({
  project,
  registryOptions,
  notice,
}: {
  project?: Project;
  registryOptions: RegistryOption[];
  notice?: string;
}) {
  const [state, action] = useActionState<ActionState, FormData>(project ? updateProject : createProject, notice ? { message: notice } : {});
  const [title, setTitle] = useState(project?.title ?? "");
  const [slug, setSlug] = useState(project?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!project);
  const [componentKey, setComponentKey] = useState(project?.component_key ?? "");
  const [accessMode, setAccessMode] = useState(project?.access_mode ?? "public");
  const [body, setBody] = useState(project?.body_md ?? "");
  const [preview, setPreview] = useState(false);

  const selected = registryOptions.find((o) => o.key === componentKey);
  const authMismatch = selected?.needsAuth && accessMode === "public";

  return (
    <form action={action} className="space-y-6">
      {project ? <input type="hidden" name="id" value={project.id} /> : null}

      <Card className="space-y-4">
        <h2 className="font-semibold">Basics</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="title">
            <Input
              id="title"
              name="title"
              required
              maxLength={120}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </Field>
          <Field label="Slug" htmlFor="slug" hint={`URL: /playground/${slug || "…"}`}>
            <Input
              id="slug"
              name="slug"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
            />
          </Field>
        </div>
        <Field label="Short description" htmlFor="short_description" hint="Shown on the playground card.">
          <Input id="short_description" name="short_description" maxLength={300} defaultValue={project?.short_description} />
        </Field>
        <Field label="Tags" htmlFor="tags" hint="Comma separated, e.g. react, game, ai">
          <Input id="tags" name="tags" defaultValue={project?.tags.join(", ")} />
        </Field>
        <Field
          label="Write-up (Markdown)"
          htmlFor="body_md"
          hint={
            <button type="button" className="text-accent hover:underline" onClick={() => setPreview((p) => !p)}>
              {preview ? "Edit" : "Preview"}
            </button>
          }
        >
          {preview ? (
            <div className="min-h-40 rounded-lg border border-border p-3">
              <Markdown>{body || "_Nothing yet_"}</Markdown>
            </div>
          ) : null}
          <Textarea
            id="body_md"
            name="body_md"
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={preview ? "hidden" : undefined}
          />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">App & links</h2>
        <Field
          label="Embedded app"
          htmlFor="component_key"
          hint={selected ? selected.description : "None: the project page shows only the write-up and links."}
        >
          <Select
            id="component_key"
            name="component_key"
            value={componentKey}
            onChange={(e) => setComponentKey(e.target.value)}
          >
            <option value="">- none (link / write-up only) -</option>
            {registryOptions.map((o) => (
              <option key={o.key} value={o.key}>
                {o.name} ({o.key})
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Live / external URL" htmlFor="external_url">
            <Input id="external_url" name="external_url" type="url" defaultValue={project?.external_url ?? ""} />
          </Field>
          <Field label="Source code URL" htmlFor="repo_url">
            <Input id="repo_url" name="repo_url" type="url" defaultValue={project?.repo_url ?? ""} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Visibility & access</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Status" htmlFor="status" hint="Only published projects are visible to visitors.">
            <Select id="status" name="status" defaultValue={project?.status ?? "draft"}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Login" htmlFor="access_mode">
            <Select
              id="access_mode"
              name="access_mode"
              value={accessMode}
              onChange={(e) => setAccessMode(e.target.value as Project["access_mode"])}
            >
              {ACCESS_MODES.map((m) => (
                <option key={m} value={m}>
                  {ACCESS_MODE_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sort order" htmlFor="sort_order" hint="Lower comes first.">
            <Input id="sort_order" name="sort_order" type="number" defaultValue={project?.sort_order ?? 0} />
          </Field>
        </div>
        {authMismatch ? (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
            ⚠ This app stores per-user data. Visitors who aren&apos;t signed in will be asked to sign in inside the app.
            Consider &quot;Login required&quot;.
          </p>
        ) : null}
        {accessMode === "invite" ? (
          <p className="text-sm text-fg-muted">
            Manage who&apos;s invited in the <strong>Members</strong> section {project ? "below" : "after saving"}.
          </p>
        ) : null}
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Cover image</h2>
        {project?.cover_image_url ? (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage URL */}
            <img src={project.cover_image_url} alt="" className="h-20 w-36 rounded-lg border border-border object-cover" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_cover" /> Remove
            </label>
          </div>
        ) : null}
        <Input name="cover" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="pt-2" />
      </Card>

      <div className="sticky bottom-4 flex items-center gap-3 rounded-xl border border-border bg-surface/90 p-3 backdrop-blur">
        <SubmitButton>{project ? "Save changes" : "Create project"}</SubmitButton>
        <div className="flex-1">
          <FormMessage state={state} />
        </div>
      </div>
    </form>
  );
}
