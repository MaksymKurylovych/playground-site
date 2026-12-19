"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdmin } from "@/lib/auth/session";
import { ACCESS_MODES, CV_SECTION_KINDS, PROJECT_STATUSES, type ActionState } from "@/lib/types";
import { parseTags, slugify } from "@/lib/utils";
import { getRegistryEntry } from "@/playground/registry";

// Every action re-checks admin rights server-side; RLS is the final safety net.

const optionalUrl = z
  .string()
  .trim()
  .transform((v) => v || null)
  .pipe(z.url().nullable());

const optionalDate = z
  .string()
  .trim()
  .transform((v) => v || null)
  .pipe(z.iso.date().nullable());

function str(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function fail(error: unknown): ActionState {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return { error: `${issue.path.join(".") || "input"}: ${issue.message}` };
  }
  return { error: error instanceof Error ? error.message : String(error) };
}

function refreshSite() {
  revalidatePath("/", "layout");
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];

async function uploadImage(file: FormDataEntryValue | null, folder: string): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Image must be PNG, JPEG, WebP, GIF or SVG");
  if (file.size > 4 * 1024 * 1024) throw new Error("Image must be 4 MB or smaller");

  const supabase = await createClient();
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("public-media").upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return supabase.storage.from("public-media").getPublicUrl(path).data.publicUrl;
}

/** Best-effort removal of a previously uploaded image that is no longer referenced. */
async function removeImage(url: string | null | undefined) {
  const marker = "/storage/v1/object/public/public-media/";
  const idx = url?.indexOf(marker) ?? -1;
  if (!url || idx < 0) return;
  const supabase = await createClient();
  await supabase.storage.from("public-media").remove([decodeURIComponent(url.slice(idx + marker.length))]);
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

const projectSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  slug: z
    .string()
    .trim()
    .max(60)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes"),
  short_description: z.string().trim().max(300),
  body_md: z.string().max(20000),
  tags: z.array(z.string().max(30)),
  component_key: z
    .string()
    .transform((v) => v || null)
    .refine((v) => v === null || getRegistryEntry(v) !== null, "Unknown component"),
  external_url: optionalUrl,
  repo_url: optionalUrl,
  status: z.enum(PROJECT_STATUSES),
  access_mode: z.enum(ACCESS_MODES),
  sort_order: z.coerce.number().int().min(-10000).max(10000),
});

function readProject(formData: FormData) {
  const title = str(formData, "title");
  return projectSchema.parse({
    title,
    slug: str(formData, "slug") || slugify(title),
    short_description: str(formData, "short_description"),
    body_md: str(formData, "body_md"),
    tags: parseTags(str(formData, "tags")).map((t) => t.toLowerCase()),
    component_key: str(formData, "component_key"),
    external_url: str(formData, "external_url"),
    repo_url: str(formData, "repo_url"),
    status: str(formData, "status") || "draft",
    access_mode: str(formData, "access_mode") || "public",
    sort_order: str(formData, "sort_order") || "0",
  });
}

export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let id: string;
  try {
    await assertAdmin();
    const values = readProject(formData);
    const cover = await uploadImage(formData.get("cover"), "projects");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("projects")
      .insert({ ...values, cover_image_url: cover })
      .select("id")
      .single();
    if (error) throw new Error(error.code === "23505" ? "That slug is already taken" : error.message);
    id = data.id;
  } catch (e) {
    return fail(e);
  }
  refreshSite();
  redirect(`/admin/projects/${id}?created=1`);
}

export async function updateProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const id = z.uuid().parse(formData.get("id"));
    const values = readProject(formData);
    const supabase = await createClient();
    const { data: existing } = await supabase.from("projects").select("cover_image_url").eq("id", id).maybeSingle();
    const previous = existing?.cover_image_url ?? null;
    const uploaded = await uploadImage(formData.get("cover"), "projects");
    const cover_image_url = formData.get("remove_cover") ? null : (uploaded ?? previous);

    const { error } = await supabase
      .from("projects")
      .update({ ...values, cover_image_url })
      .eq("id", id);
    if (error) {
      await removeImage(uploaded);
      throw new Error(error.code === "23505" ? "That slug is already taken" : error.message);
    }
    if (previous && previous !== cover_image_url) await removeImage(previous);
  } catch (e) {
    return fail(e);
  }
  refreshSite();
  return { ok: true, message: "Project saved." };
}

export async function deleteProject(formData: FormData) {
  await assertAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  const { data: existing } = await supabase.from("projects").select("cover_image_url").eq("id", id).maybeSingle();
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await removeImage(existing?.cover_image_url);
  refreshSite();
  redirect("/admin/projects");
}

export async function moveProject(formData: FormData) {
  await assertAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const direction = z.enum(["up", "down"]).parse(formData.get("direction"));
  const supabase = await createClient();
  const { data: all } = await supabase
    .from("projects")
    .select("id, sort_order")
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (!all) return;
  const idx = all.findIndex((p) => p.id === id);
  const swap = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swap < 0 || swap >= all.length) return;
  [all[idx], all[swap]] = [all[swap], all[idx]];
  // Renumber everything so ties can't make moves a no-op.
  await Promise.all(
    all.map((p, i) => (p.sort_order === i ? null : supabase.from("projects").update({ sort_order: i }).eq("id", p.id))),
  );
  refreshSite();
}

// ---------------------------------------------------------------------------
// Project members & invites (for access_mode = 'invite')
// ---------------------------------------------------------------------------

export async function addMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const projectId = z.uuid().parse(formData.get("project_id"));
    const email = z.email().parse(str(formData, "email").trim());
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_add_project_member", { p_project_id: projectId, p_email: email });
    if (error) throw new Error(error.message);
    revalidatePath(`/admin/projects/${projectId}`);
    return { ok: true, message: `${email} can now access this project.` };
  } catch (e) {
    return fail(e);
  }
}

export async function removeMember(formData: FormData) {
  await assertAdmin();
  const projectId = z.uuid().parse(formData.get("project_id"));
  const userId = z.uuid().parse(formData.get("user_id"));
  const supabase = await createClient();
  await supabase.from("project_members").delete().eq("project_id", projectId).eq("user_id", userId);
  revalidatePath(`/admin/projects/${projectId}`);
}

export async function createInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const projectId = z.uuid().parse(formData.get("project_id"));
    const email = z.email().parse(str(formData, "email").trim().toLowerCase());
    const supabase = await createClient();
    const { error } = await supabase.from("project_invites").insert({ project_id: projectId, email });
    if (error) throw new Error(error.message);
    revalidatePath(`/admin/projects/${projectId}`);
    return { ok: true, message: "Invite created - copy the link below and send it." };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteInvite(formData: FormData) {
  await assertAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const projectId = z.uuid().parse(formData.get("project_id"));
  const supabase = await createClient();
  await supabase.from("project_invites").delete().eq("id", id);
  revalidatePath(`/admin/projects/${projectId}`);
}

// ---------------------------------------------------------------------------
// CV
// ---------------------------------------------------------------------------

const linkSchema = z.object({ label: z.string().trim().min(1).max(40), url: z.url() });

/** Links textarea: one "Label | https://url" per line. */
function parseLinks(raw: string) {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, ...rest] = line.split("|");
      return linkSchema.parse({ label: label.trim(), url: rest.join("|").trim() });
    });
}

export async function saveCvProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const values = z
      .object({
        full_name: z.string().trim().min(1).max(100),
        headline: z.string().trim().max(160),
        summary_md: z.string().max(10000),
        location: z.string().trim().max(100),
        email: z.union([z.literal(""), z.email()]),
      })
      .parse({
        full_name: str(formData, "full_name"),
        headline: str(formData, "headline"),
        summary_md: str(formData, "summary_md"),
        location: str(formData, "location"),
        email: str(formData, "email").trim(),
      });
    const links = parseLinks(str(formData, "links"));
    const supabase = await createClient();
    const { data: existing } = await supabase.from("cv_profile").select("avatar_url").eq("id", 1).maybeSingle();
    const previous = existing?.avatar_url ?? null;
    const uploaded = await uploadImage(formData.get("avatar"), "avatar");
    const avatar_url = formData.get("remove_avatar") ? null : (uploaded ?? previous);

    const { error } = await supabase.from("cv_profile").upsert({ id: 1, ...values, links, avatar_url });
    if (error) {
      await removeImage(uploaded);
      throw new Error(error.message);
    }
    if (previous && previous !== avatar_url) await removeImage(previous);
  } catch (e) {
    return fail(e);
  }
  refreshSite();
  return { ok: true, message: "Profile saved." };
}

export async function saveCvSection(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const id = str(formData, "id");
    const values = z
      .object({
        title: z.string().trim().min(1).max(80),
        kind: z.enum(CV_SECTION_KINDS),
        sort_order: z.coerce.number().int(),
      })
      .parse({
        title: str(formData, "title"),
        kind: str(formData, "kind") || "custom",
        sort_order: str(formData, "sort_order") || "0",
      });
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("cv_sections").update(values).eq("id", z.uuid().parse(id))
      : await supabase.from("cv_sections").insert(values);
    if (error) throw new Error(error.message);
  } catch (e) {
    return fail(e);
  }
  refreshSite();
  return { ok: true, message: "Section saved." };
}

export async function deleteCvSection(formData: FormData) {
  await assertAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("cv_sections").delete().eq("id", id);
  refreshSite();
}

export async function saveCvItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await assertAdmin();
    const id = str(formData, "id");
    const values = z
      .object({
        section_id: z.uuid(),
        title: z.string().trim().min(1).max(160),
        subtitle: z.string().trim().max(160),
        org: z.string().trim().max(160),
        location: z.string().trim().max(100),
        start_date: optionalDate,
        end_date: optionalDate,
        is_current: z.boolean(),
        description_md: z.string().max(10000),
        url: optionalUrl,
        tags: z.array(z.string().max(40)),
        sort_order: z.coerce.number().int(),
      })
      .parse({
        section_id: str(formData, "section_id"),
        title: str(formData, "title"),
        subtitle: str(formData, "subtitle"),
        org: str(formData, "org"),
        location: str(formData, "location"),
        start_date: monthToDate(str(formData, "start_date")),
        end_date: monthToDate(str(formData, "end_date")),
        is_current: formData.get("is_current") === "on",
        description_md: str(formData, "description_md"),
        url: str(formData, "url"),
        tags: parseTags(str(formData, "tags")),
        sort_order: str(formData, "sort_order") || "0",
      });
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("cv_items").update(values).eq("id", z.uuid().parse(id))
      : await supabase.from("cv_items").insert(values);
    if (error) throw new Error(error.message);
  } catch (e) {
    return fail(e);
  }
  refreshSite();
  return { ok: true, message: "Saved." };
}

/** <input type="month"> gives "YYYY-MM"; store as the first day of the month. */
function monthToDate(v: string) {
  return /^\d{4}-\d{2}$/.test(v) ? `${v}-01` : v;
}

export async function deleteCvItem(formData: FormData) {
  await assertAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("cv_items").delete().eq("id", id);
  refreshSite();
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export async function setUserRole(formData: FormData) {
  const me = await assertAdmin();
  const userId = z.uuid().parse(formData.get("user_id"));
  const role = z.enum(["user", "admin"]).parse(formData.get("role"));
  if (userId === me.id) throw new Error("You can't change your own role");
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
}

export async function setUserBanned(formData: FormData) {
  const me = await assertAdmin();
  const userId = z.uuid().parse(formData.get("user_id"));
  const banned = formData.get("banned") === "true";
  if (userId === me.id) throw new Error("You can't ban yourself");
  const admin = createAdminClient();
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: banned ? "876000h" : "none" });
  if (error) throw new Error(error.message);
  // Auth bans only block new sign-ins; profiles.banned makes RLS reject the user's current session too.
  const { error: flagError } = await admin.from("profiles").update({ banned }).eq("id", userId);
  if (flagError) throw new Error(flagError.message);
  revalidatePath("/admin/users");
}
