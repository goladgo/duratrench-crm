import { createClient } from "@/lib/supabase/server";
import type { TaskWithLocation } from "@/lib/types";

// All open tasks, plus anything completed in the last 7 days (so a just-checked-off
// task can be un-checked, and the list doesn't grow forever).
export async function listTasks(): Promise<TaskWithLocation[]> {
  const supabase = await createClient();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("tasks")
    .select("*, locations(id, name, city)")
    .or(`completed_at.is.null,completed_at.gte.${cutoff}`)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TaskWithLocation[];
}
