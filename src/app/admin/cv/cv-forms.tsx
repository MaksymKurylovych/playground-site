"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { CV_SECTION_KINDS, type CvItem, type CvProfile, type CvSection } from "@/lib/types";
import { saveCvItem, saveCvProfile, saveCvSection } from "../actions";

export function CvProfileForm({ profile }: { profile: CvProfile | null }) {
  const [state, action] = useActionState(saveCvProfile, {});
  return (
    <Card>
      <form action={action} className="space-y-4">
        <h2 className="text-lg font-semibold">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="full_name">
            <Input id="full_name" name="full_name" required defaultValue={profile?.full_name} />
          </Field>
          <Field label="Headline" htmlFor="headline">
            <Input id="headline" name="headline" defaultValue={profile?.headline} placeholder="Software Engineer" />
          </Field>
          <Field label="Location" htmlFor="location">
            <Input id="location" name="location" defaultValue={profile?.location} />
          </Field>
          <Field label="Public email" htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={profile?.email} />
          </Field>
        </div>
        <Field label="Summary (Markdown)" htmlFor="summary_md">
          <Textarea id="summary_md" name="summary_md" rows={5} defaultValue={profile?.summary_md} />
        </Field>
        <Field label="Links" htmlFor="links" hint='One per line: "Label | https://url"'>
          <Textarea
            id="links"
            name="links"
            rows={3}
            defaultValue={profile?.links.map((l) => `${l.label} | ${l.url}`).join("\n")}
            placeholder={"GitHub | https://github.com/you\nLinkedIn | https://linkedin.com/in/you"}
          />
        </Field>
        <Field label="Photo" htmlFor="avatar">
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- Supabase Storage URL */}
                <img src={profile.avatar_url} alt="" className="h-14 w-14 rounded-full object-cover" />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="remove_avatar" /> Remove
                </label>
              </>
            ) : null}
            <Input id="avatar" name="avatar" type="file" accept="image/png,image/jpeg,image/webp" className="pt-2" />
          </div>
        </Field>
        <FormMessage state={state} />
        <SubmitButton>Save profile</SubmitButton>
      </form>
    </Card>
  );
}

export function CvSectionForm({ section }: { section?: CvSection }) {
  const [state, action] = useActionState(saveCvSection, {});
  return (
    <form action={action} className="flex flex-1 flex-wrap items-end gap-3">
      {section ? <input type="hidden" name="id" value={section.id} /> : null}
      <Field label="Title" className="min-w-40 flex-1">
        <Input name="title" required defaultValue={section?.title} placeholder="Experience" />
      </Field>
      <Field label="Layout">
        <Select name="kind" defaultValue={section?.kind ?? "custom"}>
          {CV_SECTION_KINDS.map((k) => (
            <option key={k} value={k}>
              {k === "skills" ? "skills (tag chips)" : k}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Order" className="w-20">
        <Input name="sort_order" type="number" defaultValue={section?.sort_order ?? 0} />
      </Field>
      <SubmitButton size="md">{section ? "Save" : "Add section"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function CvItemForm({ sectionId, item }: { sectionId: string; item?: CvItem }) {
  const [state, action] = useActionState(saveCvItem, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="section_id" value={sectionId} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <Input name="title" required defaultValue={item?.title} placeholder="Senior Engineer" />
        </Field>
        <Field label="Organisation">
          <Input name="org" defaultValue={item?.org} placeholder="Company / University" />
        </Field>
        <Field label="Subtitle">
          <Input name="subtitle" defaultValue={item?.subtitle} />
        </Field>
        <Field label="Location">
          <Input name="location" defaultValue={item?.location} />
        </Field>
        <Field label="Start">
          <Input name="start_date" type="month" defaultValue={item?.start_date?.slice(0, 7)} />
        </Field>
        <Field label="End">
          <Input name="end_date" type="month" defaultValue={item?.end_date?.slice(0, 7)} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_current" defaultChecked={item?.is_current} /> I currently do this
      </label>
      <Field label="Description (Markdown)">
        <Textarea name="description_md" rows={4} defaultValue={item?.description_md} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_100px]">
        <Field label="Tags" hint="Comma separated. For skills sections these are the chips.">
          <Input name="tags" defaultValue={item?.tags.join(", ")} />
        </Field>
        <Field label="Link">
          <Input name="url" type="url" defaultValue={item?.url ?? ""} />
        </Field>
        <Field label="Order">
          <Input name="sort_order" type="number" defaultValue={item?.sort_order ?? 0} />
        </Field>
      </div>
      <FormMessage state={state} />
      <SubmitButton size="sm">{item ? "Save item" : "Add item"}</SubmitButton>
    </form>
  );
}
