"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { applyBidders } from "@/lib/actions/project-bidders";
import { planBidders, type BidderPlanItem, type CompanyRef, type ContactRef, type LocationRef } from "@/lib/bidders/match";
import { normalizeName } from "@/lib/odis/diff";
import { cleanQuote, formatQuoteAddress, type OdisQuote } from "@/lib/odis/quote-pdf";

const client = new Anthropic();

// ---- Read the PDF ----------------------------------------------------------------------------

export type ReadQuoteResult = { error: string } | { quote: OdisQuote };

const MAX_PDF_BYTES = 3 * 1024 * 1024; // server actions accept 4 MB bodies, and base64 adds a third

// Step 0: one ODIS quote PDF in, the few fields we keep out. The PDF is real text (not a scan),
// so Claude reads it directly; a JSON schema guarantees the reply parses.
export async function readOdisQuotePdf(formData: FormData): Promise<ReadQuoteResult> {
  const base64Data = String(formData.get("pdfBase64") ?? "");
  if (!base64Data) return { error: "No PDF found." };
  if (base64Data.length * 0.75 > MAX_PDF_BYTES) return { error: "That PDF is too large (3 MB max)." };

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 800,
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64Data } },
            {
              type: "text",
              text:
                "This is a DuraTrench/Eric'sons ODIS quotation. From the first page header read: Project Name, City, State, " +
                "Quote #, Version #, Date, and the Bidder Information block (Company, Bidder = the person's name, Mobile, Email). " +
                "Then find 'Total Price' in the Quote Summary and return it as a plain number (no $ or commas). " +
                "Do NOT use 'Contractor Price', 'Total Down Payment', or any per-item amount. " +
                "Ignore the Sales Representative column (that is our own rep). " +
                "Use an empty string for text fields that are blank, and null for the price if no Total Price is printed. " +
                "Never invent values.",
            },
          ],
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              projectName: { type: "string" },
              city: { type: "string" },
              state: { type: "string" },
              totalPrice: { type: ["number", "null"] },
              quoteNumber: { type: "string" },
              version: { type: "string" },
              quoteDate: { type: "string" },
              bidderCompany: { type: "string" },
              bidderName: { type: "string" },
              bidderPhone: { type: "string" },
              bidderEmail: { type: "string" },
            },
            required: [
              "projectName", "city", "state", "totalPrice", "quoteNumber", "version",
              "quoteDate", "bidderCompany", "bidderName", "bidderPhone", "bidderEmail",
            ],
            additionalProperties: false,
          },
        },
      },
    });

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") return { error: "Couldn't read that PDF." };
    const quote = cleanQuote(JSON.parse(textBlock.text) as OdisQuote);
    if (!quote.projectName) return { error: "That doesn't look like an ODIS quote (no project name found)." };
    return { quote };
  } catch {
    return { error: "Couldn't read that PDF. Make sure it's the quote PDF exported from ODIS." };
  }
}

// ---- Preview ---------------------------------------------------------------------------------

export interface ProjectCandidate {
  id: string;
  name: string;
}

export interface QuotePlan {
  key: string;
  quote: OdisQuote;
  address: string;
  // Exact name match in the CRM, if any.
  match: ProjectCandidate | null;
  // Similar-but-not-identical names, offered so a typo can't create a duplicate.
  similar: ProjectCandidate[];
  // "link:<id>" | "new" | "" (user must choose between similar projects)
  defaultProject: string;
  bidder: BidderPlanItem;
}

export type PreviewQuotesResult = { error: string } | { plans: QuotePlan[] };

function tokenSet(s: string): Set<string> {
  return new Set(normalizeName(s).split(" ").filter((t) => t.length > 1));
}

function similarity(a: string, b: string): number {
  const ta = tokenSet(a);
  const tb = tokenSet(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let overlap = 0;
  for (const t of ta) if (tb.has(t)) overlap++;
  return overlap / Math.min(ta.size, tb.size);
}

// Step 1: compare the read quotes with the CRM. Writes nothing.
export async function previewQuoteImport(quotes: OdisQuote[]): Promise<PreviewQuotesResult> {
  if (quotes.length === 0) return { error: "No quotes to preview." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const [projectsRes, companiesRes, locationsRes, contactsRes] = await Promise.all([
    supabase.from("projects").select("id, name"),
    supabase.from("companies").select("id, name, category"),
    supabase.from("locations").select("id, company_id, name, city"),
    supabase.from("contacts").select("id, location_id, name, email"),
  ]);
  const failed = [projectsRes, companiesRes, locationsRes, contactsRes].find((r) => r.error);
  if (failed?.error) return { error: failed.error.message };

  const projects = (projectsRes.data ?? []) as ProjectCandidate[];
  const bidderPlans = planBidders(
    quotes.map((q) => ({
      name: q.bidderName,
      company: q.bidderCompany,
      phone: q.bidderPhone || null,
      email: q.bidderEmail || null,
    })),
    {
      companies: (companiesRes.data ?? []) as CompanyRef[],
      locations: (locationsRes.data ?? []) as LocationRef[],
      contacts: (contactsRes.data ?? []) as ContactRef[],
    }
  );

  const plans = quotes.map((quote, i): QuotePlan => {
    const norm = normalizeName(quote.projectName);
    const exact = projects.filter((p) => normalizeName(p.name) === norm);
    const similar =
      exact.length > 0
        ? []
        : projects.filter((p) => similarity(p.name, quote.projectName) >= 0.6).slice(0, 5);
    const match = exact.length === 1 ? exact[0] : null;
    return {
      key: String(i),
      quote,
      address: formatQuoteAddress(quote.city, quote.state),
      match,
      similar: exact.length > 1 ? exact : similar,
      defaultProject: match ? `link:${match.id}` : exact.length > 1 || similar.length > 0 ? "" : "new",
      bidder: { ...bidderPlans[i], key: String(i) },
    };
  });
  return { plans };
}

// ---- Apply -----------------------------------------------------------------------------------

const itemSchema = z.object({
  project: z.string().regex(/^(new|link:[0-9a-fA-F-]{36})$/),
  projectName: z.string().min(1).max(300),
  address: z.string().max(200),
  amount: z.number().finite().nonnegative().nullable(),
  label: z.string().max(200).nullable(),
  bidder: z.object({
    name: z.string().min(1).max(200),
    company: z.string().max(300),
    phone: z.string().max(60).nullable(),
    email: z.string().max(200).nullable(),
  }),
  choice: z.string().regex(/^(new-branch|new-company|loc:[0-9a-fA-F-]{36})$/),
  companyId: z.string().uuid().nullable(),
  category: z.enum(["distributor", "contractor"]).nullable(),
  branchHint: z.string().max(200).nullable().optional(),
});

const applySchema = z.array(itemSchema).max(50);
export type ApplyQuotesInput = z.infer<typeof applySchema>;

export type ApplyQuotesResult =
  | { error: string }
  | {
      createdProjects: number;
      newQuotes: number;
      updatedQuotes: number;
      newContacts: number;
      failures: string[];
    };

// Step 2: for each ticked quote, find or create the project, make sure the bidder exists at the
// right branch (reusing the bidder import), then save the price as a quote. If that branch
// already has a quote on the project (e.g. a newer ODIS version of the same quote), its amount
// is updated instead of adding a second one.
//
// Quote-request tasks (from the Outlook scan) close themselves here: the one the import was started
// from (taskId), plus any open request from the same person for a similar project name.
type SavedQuote = { projectId: string; contactId: string; email: string | null; projectName: string };

async function closeMatchingTasks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  saved: SavedQuote[],
  taskId: string | null
): Promise<number> {
  if (saved.length === 0) return 0;
  const { data } = await supabase
    .from("tasks")
    .select("id, title, project_name, requester_email, contact_id")
    .is("completed_at", null);
  const open = (data ?? []) as {
    id: string;
    title: string;
    project_name: string | null;
    requester_email: string | null;
    contact_id: string | null;
  }[];

  let closed = 0;
  const now = new Date().toISOString();
  for (const t of open) {
    const hit =
      t.id === taskId
        ? saved[0]
        : saved.find((s) => {
            if (!t.requester_email && !t.contact_id) return false; // only quote-request tasks
            const samePerson =
              (t.contact_id != null && t.contact_id === s.contactId) ||
              (t.requester_email != null && s.email != null && t.requester_email.toLowerCase() === s.email.toLowerCase());
            return samePerson && similarity(t.project_name ?? t.title, s.projectName) >= 0.6;
          });
    if (!hit) continue;
    const { error } = await supabase
      .from("tasks")
      .update({ completed_at: now, project_id: hit.projectId, contact_id: hit.contactId })
      .eq("id", t.id);
    if (!error) closed++;
  }
  return closed;
}

export async function applyQuoteImport(input: ApplyQuotesInput, taskId?: string): Promise<ApplyQuotesResult> {
  const parsed = applySchema.safeParse(input);
  if (!parsed.success) return { error: "Something in the import looked wrong. Upload and preview again." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  let createdProjects = 0;
  let newQuotes = 0;
  let updatedQuotes = 0;
  let newContacts = 0;
  const failures: string[] = [];
  const saved: SavedQuote[] = [];

  for (const item of parsed.data) {
    // 1. Project
    let projectId: string;
    if (item.project === "new") {
      const { data, error } = await supabase
        .from("projects")
        .insert({ name: item.projectName, stage: "quoted", address: item.address || null })
        .select("id")
        .single();
      if (error || !data) {
        failures.push(`${item.projectName}: ${error?.message ?? "couldn't create the project."}`);
        continue;
      }
      projectId = data.id;
      createdProjects++;
    } else {
      projectId = item.project.slice(5);
      const { data: existing } = await supabase.from("projects").select("id, address").eq("id", projectId).maybeSingle();
      if (!existing) {
        failures.push(`${item.projectName}: couldn't find the CRM project.`);
        continue;
      }
      // Fill the location in only when it's blank; never overwrite one that was typed by hand.
      if (item.address && !existing.address) {
        await supabase.from("projects").update({ address: item.address }).eq("id", projectId);
      }
    }

    // 2. Bidder -> contact at a branch
    const bidderResult = await applyBidders(projectId, [
      {
        row: item.bidder,
        choice: item.choice,
        companyId: item.companyId,
        category: item.category,
        branchHint: item.branchHint ?? null,
      },
    ]);
    if ("error" in bidderResult) {
      failures.push(`${item.projectName}: ${bidderResult.error}`);
      continue;
    }
    if (bidderResult.failures.length > 0 || bidderResult.resolved.length === 0) {
      failures.push(`${item.projectName}: ${bidderResult.failures[0] ?? "couldn't save the bidder."}`);
      continue;
    }
    newContacts += bidderResult.newContacts;
    const { contactId, locationId } = bidderResult.resolved[0];

    // 3. Quote at that branch (update when this branch already quoted the project)
    const { data: existingQuotes, error: quotesError } = await supabase
      .from("opportunities")
      .select("id, contact_id")
      .eq("project_id", projectId)
      .eq("location_id", locationId)
      .eq("kind", "quote");
    if (quotesError) {
      failures.push(`${item.projectName}: ${quotesError.message}`);
      continue;
    }
    const target = (existingQuotes ?? []).find((q) => q.contact_id === contactId) ?? existingQuotes?.[0];

    if (target) {
      const { error } = await supabase
        .from("opportunities")
        .update({ amount: item.amount, contact_id: contactId, notes: item.label })
        .eq("id", target.id);
      if (error) failures.push(`${item.projectName}: ${error.message}`);
      else updatedQuotes++;
    } else {
      const { error } = await supabase.from("opportunities").insert({
        location_id: locationId,
        contact_id: contactId,
        project_id: projectId,
        kind: "quote",
        title: item.projectName,
        amount: item.amount,
        stage: "quoted",
        notes: item.label,
        rep_id: user.id,
      });
      if (error) failures.push(`${item.projectName}: ${error.message}`);
      else newQuotes++;
    }
    saved.push({ projectId, contactId, email: item.bidder.email, projectName: item.projectName });
    revalidatePath(`/locations/${locationId}`);
  }

  const taskIdOk = taskId && /^[0-9a-fA-F-]{36}$/.test(taskId) ? taskId : null;
  await closeMatchingTasks(supabase, saved, taskIdOk);

  revalidatePath("/projects");
  revalidatePath("/");
  revalidatePath("/reports");
  return { createdProjects, newQuotes, updatedQuotes, newContacts, failures };
}
