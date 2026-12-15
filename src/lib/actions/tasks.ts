"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function addTask(input: {
  title: string;
  dueDate: string | null;
  locationId: string | null;
}): Promise<{ error?: string }> {
  const title = input.title.trim();
  if (!title) return { error: "Enter a task." };
  if (input.dueDate && !ISO_DATE_RE.test(input.dueDate)) return { error: "Invalid date." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const { error } = await supabase.from("tasks").insert({
    rep_id: user.id,
    title,
    due_date: input.dueDate || null,
    location_id: input.locationId || null,
  });
  if (error) return { error: error.message };

  revalidatePath("/");
  return {};
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ completed_at: completed ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/");
  return {};
}

export async function deleteTask(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/");
  return {};
}
