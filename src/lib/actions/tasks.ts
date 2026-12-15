"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { applyBidders, type ApplyBiddersInput } from "@/lib/actions/project-bidders";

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

// "Add contact" on a quote-request task: saves the requester as a contact at the chosen branch
// (creating the branch/company if asked), reusing the same logic as the ODIS bidder import, and
// links the task to that contact. An existing contact at the branch is reused, not duplicated.
export async function addTaskContact(
  taskId: string,
  decision: ApplyBiddersInput[number]
): Promise<{ error?: string; created?: boolean }> {
  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("id").eq("id", taskId).maybeSingle();
  if (!task) return { error: "Couldn't find that task." };

  const result = await applyBidders(null, [decision]);
  if ("error" in result) return { error: result.error };
  if (result.failures.length > 0 || result.resolved.length === 0) {
    return { error: result.failures[0] ?? "Couldn't save the contact." };
  }

  const { error } = await supabase
    .from("tasks")
    .update({ contact_id: result.resolved[0].contactId })
    .eq("id", taskId);
  if (error) return { error: error.message };

  revalidatePath("/");
  return { created: result.newContacts > 0 };
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ completed_at: completed ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/");
  revalidatePath("/reports");
  return {};
}

export async function deleteTask(id: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/");
  return {};
}
