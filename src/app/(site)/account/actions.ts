"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/auth/session";
import type { ActionState } from "@/lib/types";

export async function updateDisplayName(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) return { error: "Not signed in" };
  const parsed = z.string().trim().min(1).max(60).safeParse(formData.get("display_name"));
  if (!parsed.success) return { error: "Display name must be 1-60 characters" };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: parsed.data }).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function deleteAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getUser();
  if (!user) return { error: "Not signed in" };
  if (formData.get("confirm") !== "DELETE") return { error: 'Type "DELETE" to confirm.' };

  const admin = createAdminClient();
  if (!admin) return { error: "Account deletion is not configured on this server. Contact the site owner." };

  // Supabase refuses to delete users who own Storage objects (e.g. admin uploads); keep the files, drop ownership.
  const { error: storageError } = await admin.rpc("release_storage_ownership", { p_user_id: user.id });
  if (storageError) return { error: storageError.message };

  // Cascades: profiles -> todo lists, memberships, ... are removed by FK constraints.
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: error.message };

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
