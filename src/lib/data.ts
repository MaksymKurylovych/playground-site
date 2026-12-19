import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CvItem, CvLink, CvProfile, CvSection, Project } from "@/lib/types";

function asLinks(value: unknown): CvLink[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (l): l is CvLink => !!l && typeof l === "object" && typeof l.label === "string" && typeof l.url === "string",
  );
}

export type CvData = {
  profile: CvProfile | null;
  sections: Array<CvSection & { items: CvItem[] }>;
};

export const getCv = cache(async (): Promise<CvData> => {
  const supabase = await createClient();
  const [p, s, i] = await Promise.all([
    supabase.from("cv_profile").select("*").eq("id", 1).maybeSingle(),
    supabase.from("cv_sections").select("*").order("sort_order").order("created_at"),
    supabase.from("cv_items").select("*").order("sort_order").order("start_date", { ascending: false }),
  ]);
  const error = p.error ?? s.error ?? i.error;
  if (error) throw new Error(`Failed to load CV: ${error.message}`);
  const [profile, sections, items] = [p.data, s.data, i.data];

  return {
    profile: profile ? { ...profile, links: asLinks(profile.links) } : null,
    sections: ((sections ?? []) as CvSection[]).map((s) => ({
      ...s,
      items: (items ?? []).filter((i) => i.section_id === s.id),
    })),
  };
});

/** Published projects (RLS also lets the admin see drafts, so filter explicitly). */
export async function getPublishedProjects(): Promise<Project[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("status", "published")
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to load projects: ${error.message}`);
  return (data ?? []) as Project[];
}

export const getProjectBySlug = cache(async (slug: string): Promise<Project | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Failed to load project: ${error.message}`);
  return (data as Project | null) ?? null;
});

export async function isProjectMember(projectId: string, userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("project_members")
    .select("user_id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  return !!data;
}
