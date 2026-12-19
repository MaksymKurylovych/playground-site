"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth/session";

// RLS enforces ownership + project access; these actions only validate input.
type Result = { error?: string; id?: string };

const uuid = z.uuid();
const slugSchema = z.string().regex(/^[a-z0-9-]+$/);

async function ctx(slug: string) {
  const user = await getUser();
  if (!user) throw new Error("Not signed in");
  slugSchema.parse(slug);
  return { supabase: await createClient(), refresh: () => revalidatePath(`/playground/${slug}`) };
}

export async function createList(slug: string, projectId: string, name: string): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  const parsed = z.string().trim().min(1).max(100).safeParse(name);
  if (!parsed.success || !uuid.safeParse(projectId).success) return { error: "Invalid list name" };
  const { data, error } = await supabase
    .from("todo_lists")
    .insert({ project_id: projectId, name: parsed.data })
    .select("id")
    .single();
  if (error) return { error: error.message };
  refresh();
  return { id: data.id };
}

export async function renameList(slug: string, listId: string, name: string): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  const parsed = z.string().trim().min(1).max(100).safeParse(name);
  if (!parsed.success || !uuid.safeParse(listId).success) return { error: "Invalid list name" };
  const { error } = await supabase.from("todo_lists").update({ name: parsed.data }).eq("id", listId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function deleteList(slug: string, listId: string): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  if (!uuid.safeParse(listId).success) return { error: "Invalid list" };
  const { error } = await supabase.from("todo_lists").delete().eq("id", listId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function addItem(slug: string, listId: string, text: string, sortOrder: number): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  const parsed = z.string().trim().min(1).max(500).safeParse(text);
  if (!parsed.success || !uuid.safeParse(listId).success) return { error: "Invalid item" };
  const { data, error } = await supabase
    .from("todo_items")
    .insert({ list_id: listId, text: parsed.data, sort_order: Math.trunc(sortOrder) || 0 })
    .select("id")
    .single();
  if (error) return { error: error.message };
  refresh();
  return { id: data.id };
}

export async function toggleItem(slug: string, itemId: string, done: boolean): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  if (!uuid.safeParse(itemId).success) return { error: "Invalid item" };
  const { error } = await supabase.from("todo_items").update({ done: !!done }).eq("id", itemId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function deleteItem(slug: string, itemId: string): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  if (!uuid.safeParse(itemId).success) return { error: "Invalid item" };
  const { error } = await supabase.from("todo_items").delete().eq("id", itemId);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function clearCompleted(slug: string, listId: string): Promise<Result> {
  const { supabase, refresh } = await ctx(slug);
  if (!uuid.safeParse(listId).success) return { error: "Invalid list" };
  const { error } = await supabase.from("todo_items").delete().eq("list_id", listId).eq("done", true);
  if (error) return { error: error.message };
  refresh();
  return {};
}
