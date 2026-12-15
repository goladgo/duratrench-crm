"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  applyQuoteImport,
  previewQuoteImport,
  readOdisQuotePdf,
  type ApplyQuotesInput,
  type QuotePlan,
} from "@/lib/actions/odis-quote-import";
import { formatMoney } from "@/lib/odis/diff";
import { quoteLabel, type OdisQuote } from "@/lib/odis/quote-pdf";
import { withTimeout } from "@/lib/with-timeout";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface RowState {
  project: string; // "new" | "link:<id>" | "skip" | "" (not chosen yet)
  choice: string; // branch: "loc:<id>" | "new-branch" | "new-company" | "" (not chosen yet)
  category: string; // "distributor" | "contractor" | ""
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Couldn't open that file."));
    reader.readAsDataURL(file);
  });
}

function isResolved(s: RowState): boolean {
  if (s.project === "skip") return true;
  if (s.project === "" || s.choice === "") return false;
  if (s.choice === "new-company" && !s.category) return false;
  return true;
}

// Upload the quote PDFs exported from ODIS. Claude reads project name, location, Total Price and the
// bidder; you review where each one lands, then they are saved as projects + quotes.
// With taskId (used inside a quote-request task), the task is closed and tied to the saved quote;
// `embedded` skips the open/close chrome because the caller supplies its own dialog.
export function OdisQuoteImportCard({
  taskId,
  embedded = false,
  onDone,
}: {
  taskId?: string;
  embedded?: boolean;
  onDone?: () => void;
} = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(embedded);
  const [plans, setPlans] = useState<QuotePlan[] | null>(null);
  const [state, setState] = useState<Record<string, RowState>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [pending, startTransition] = useTransition();

  function reset() {
    setPlans(null);
    setState({});
    setErrors([]);
    setReading(false);
  }

  async function handleFiles(files: File[]) {
    reset();
    if (files.length === 0) return;
    setReading(true);
    const quotes: OdisQuote[] = [];
    const problems: string[] = [];
    try {
      for (const file of files) {
        try {
          const form = new FormData();
          form.append("pdfBase64", await fileToBase64(file));
          const read = await withTimeout(
            readOdisQuotePdf(form),
            60000,
            "Reading the PDF timed out. Check your connection and try again."
          );
          if ("error" in read) problems.push(`${file.name}: ${read.error}`);
          else quotes.push(read.quote);
        } catch (e) {
          problems.push(`${file.name}: ${e instanceof Error ? e.message : "couldn't be read."}`);
        }
      }
      if (quotes.length === 0) {
        setErrors(problems);
        return;
      }
      const preview = await previewQuoteImport(quotes);
      if ("error" in preview) {
        setErrors([...problems, preview.error]);
        return;
      }
      setErrors(problems);
      setPlans(preview.plans);
      setState(
        Object.fromEntries(
          preview.plans.map((p) => [
            p.key,
            { project: p.defaultProject, choice: p.bidder.defaultChoice, category: p.bidder.guessedCategory ?? "" },
          ])
        )
      );
    } finally {
      setReading(false);
    }
  }

  function set(key: string, patch: Partial<RowState>) {
    setState((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
  }

  const active = (plans ?? []).filter((p) => state[p.key] && state[p.key].project !== "skip");
  const unresolved = (plans ?? []).filter((p) => state[p.key] && !isResolved(state[p.key]));

  function runApply() {
    const payload: ApplyQuotesInput = active.map((p) => {
      const s = state[p.key];
      return {
        project: s.project,
        projectName: p.quote.projectName,
        address: p.address,
        amount: p.quote.totalPrice,
        label: quoteLabel(p.quote),
        bidder: {
          name: p.quote.bidderName,
          company: p.quote.bidderCompany,
          phone: p.quote.bidderPhone || null,
          email: p.quote.bidderEmail || null,
        },
        choice: s.choice,
        companyId: p.bidder.company?.id ?? null,
        category: (s.category || null) as "distributor" | "contractor" | null,
        branchHint: p.bidder.branchHint,
      };
    });
    if (payload.length === 0) {
      toast("Nothing selected to import.");
      return;
    }
    startTransition(async () => {
      const result = await applyQuoteImport(payload, taskId);
      if ("error" in result) {
        setErrors([result.error]);
        return;
      }
      const parts = [
        result.createdProjects && `${result.createdProjects} new project${result.createdProjects === 1 ? "" : "s"}`,
        result.newQuotes && `${result.newQuotes} new quote${result.newQuotes === 1 ? "" : "s"}`,
        result.updatedQuotes && `${result.updatedQuotes} updated quote${result.updatedQuotes === 1 ? "" : "s"}`,
        result.newContacts && `${result.newContacts} new contact${result.newContacts === 1 ? "" : "s"}`,
      ].filter(Boolean);
      if (parts.length) toast.success(`Imported: ${parts.join(", ")}.`);
      if (result.failures.length) toast.error(`${result.failures.length} failed. ${result.failures[0]}`);
      if (result.failures.length === 0) {
        reset();
        setOpen(embedded);
        onDone?.();
      }
      router.refresh();
    });
  }

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Import quote from ODIS
      </Button>
    );
  }

  return (
    <section className="w-full space-y-4 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Import quote from ODIS</h3>
          <p className="text-sm text-muted-foreground">
            Choose the quote PDF(s) you exported from ODIS. The project name, location, Total Price and bidder are read
            from each one. Nothing is saved until you review it.
          </p>
        </div>
        {!embedded && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              reset();
              setOpen(false);
            }}
          >
            Close
          </Button>
        )}
      </div>

      {!plans && (
        <div className="space-y-3">
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            disabled={reading}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void handleFiles(files);
            }}
          />
          {reading && <p className="text-sm text-muted-foreground">Reading quote…</p>}
        </div>
      )}

      {errors.length > 0 && (
        <ul className="space-y-1 text-sm text-destructive">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      {plans && (
        <div className="space-y-4">
          <ul className="divide-y rounded-lg border">
            {plans.map((p) => {
              const s = state[p.key] ?? { project: "", choice: "", category: "" };
              const skipped = s.project === "skip";
              const needsProject = s.project === "";
              const needsBranch = !skipped && (s.choice === "" || (s.choice === "new-company" && !s.category));
              return (
                <li key={p.key} className={`space-y-3 p-3 ${skipped ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{p.quote.projectName}</span>
                    {p.address && <Badge variant="outline">{p.address}</Badge>}
                    <span className="ml-auto font-medium">
                      {p.quote.totalPrice != null ? formatMoney(p.quote.totalPrice) : "No price found"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {quoteLabel(p.quote) ?? "ODIS quote"} · Bidder: {p.quote.bidderName || "none found"}
                    {p.quote.bidderCompany ? ` (${p.quote.bidderCompany})` : ""}
                    {p.quote.bidderPhone ? ` · ${p.quote.bidderPhone}` : ""}
                    {p.quote.bidderEmail ? ` · ${p.quote.bidderEmail}` : ""}
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      className={`${selectClass} ${needsProject ? "border-amber-500" : ""}`}
                      value={s.project}
                      onChange={(e) => set(p.key, { project: e.target.value })}
                      aria-label={`Project for ${p.quote.projectName}`}
                    >
                      {s.project === "" && (
                        <option value="" disabled>
                          Is this one of these projects?
                        </option>
                      )}
                      {p.match && <option value={`link:${p.match.id}`}>Add to existing: {p.match.name}</option>}
                      {!p.match &&
                        p.similar.map((c) => (
                          <option key={c.id} value={`link:${c.id}`}>
                            Add to existing: {c.name}
                          </option>
                        ))}
                      <option value="new">Create new project</option>
                      <option value="skip">Skip this quote</option>
                    </select>

                    {!skipped && (
                      <select
                        className={`${selectClass} ${s.choice === "" ? "border-amber-500" : ""}`}
                        value={s.choice}
                        onChange={(e) => set(p.key, { choice: e.target.value })}
                        aria-label={`Branch for ${p.quote.bidderName}`}
                      >
                        {s.choice === "" && (
                          <option value="" disabled>
                            Choose the bidder&apos;s branch…
                          </option>
                        )}
                        {p.bidder.branches.map((b) => (
                          <option key={b.id} value={`loc:${b.id}`}>
                            {b.name}
                            {b.city ? ` (${b.city})` : ""}
                          </option>
                        ))}
                        {p.bidder.company && (
                          <option value="new-branch">
                            Add as new branch{p.bidder.branchHint ? `: ${p.bidder.branchHint}` : ""}
                          </option>
                        )}
                        {!p.bidder.company && (
                          <option value="new-company">Add “{p.bidder.newCompanyName}” as a new company</option>
                        )}
                      </select>
                    )}

                    {!skipped && s.choice === "new-company" && (
                      <select
                        className={`${selectClass} ${!s.category ? "border-amber-500" : ""}`}
                        value={s.category}
                        onChange={(e) => set(p.key, { category: e.target.value })}
                        aria-label={`Company type for ${p.quote.bidderCompany}`}
                      >
                        {!s.category && (
                          <option value="" disabled>
                            Distributor or contractor?
                          </option>
                        )}
                        <option value="distributor">Distributor</option>
                        <option value="contractor">Contractor</option>
                      </select>
                    )}
                  </div>

                  {!skipped && (
                    <p className="text-xs text-muted-foreground">
                      {p.bidder.existingContact ? "Existing contact" : "New contact"}
                      {p.bidder.company ? ` at ${p.bidder.company.name}` : ""}
                      {" · "}
                      {p.match ? "Project already in the CRM" : "Project not in the CRM yet"}
                      {p.bidder.existingContact ? " · a quote from this branch on this project will be updated, not duplicated" : ""}
                    </p>
                  )}
                  {!skipped && p.bidder.matchReason && (
                    <p className="text-xs text-muted-foreground">{p.bidder.matchReason}</p>
                  )}
                  {needsBranch && !needsProject && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      Pick the bidder&apos;s branch (and type, for a new company) above, or skip this quote.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {unresolved.length > 0 && (
            <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
              {unresolved.length} quote{unresolved.length === 1 ? " needs" : "s need"} a choice above, or set{" "}
              {unresolved.length === 1 ? "it" : "them"} to Skip.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={runApply} disabled={pending || active.length === 0 || unresolved.length > 0}>
              {pending ? "Saving…" : `Import ${active.length} quote${active.length === 1 ? "" : "s"}`}
            </Button>
            <Button variant="ghost" onClick={reset} disabled={pending}>
              Start over
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
