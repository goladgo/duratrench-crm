import { createClient } from "@/lib/supabase/server";
import {
  planBidders,
  type BidderPlanItem,
  type CompanyRef,
  type ContactRef,
  type LocationRef,
} from "@/lib/bidders/match";
import type { TaskWithLocation } from "@/lib/types";

// All open tasks, plus anything completed in the last 7 days (so a just-checked-off
// task can be un-checked, and the list doesn't grow forever).
export async function listTasks(): Promise<TaskWithLocation[]> {
  const supabase = await createClient();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("tasks")
    .select("*, locations(id, name, city), contacts(id, name, phone, email)")
    .or(`completed_at.is.null,completed_at.gte.${cutoff}`)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TaskWithLocation[];
}

// For open quote-request tasks whose requester isn't linked to a contact yet, work out who they are
// in the CRM with the same matching the ODIS imports use (email, then name at the branch, then
// company/branch). Computed on every load, so a contact added later shows up right away.
export async function getRequesterPlans(tasks: TaskWithLocation[]): Promise<Record<string, BidderPlanItem>> {
  const pending = tasks.filter((t) => !t.completed_at && !t.contact_id && t.requester_name);
  if (pending.length === 0) return {};

  const supabase = await createClient();
  const [companiesRes, locationsRes, contactsRes] = await Promise.all([
    supabase.from("companies").select("id, name, category"),
    supabase.from("locations").select("id, company_id, name, city"),
    supabase.from("contacts").select("id, location_id, name, email"),
  ]);
  const failed = [companiesRes, locationsRes, contactsRes].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);

  const plans = planBidders(
    pending.map((t) => ({
      name: t.requester_name ?? "",
      company: t.requester_company ?? "",
      phone: t.requester_phone,
      email: t.requester_email,
    })),
    {
      companies: (companiesRes.data ?? []) as CompanyRef[],
      locations: (locationsRes.data ?? []) as LocationRef[],
      contacts: (contactsRes.data ?? []) as ContactRef[],
    }
  );
  return Object.fromEntries(pending.map((t, i) => [t.id, plans[i]]));
}
