"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Check, ChevronDown, ChevronRight, FileUp, Loader2, PlusCircle, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { OdisQuoteImportCard } from "@/components/odis-quote-import-card";
import { addTask, addTaskContact, deleteTask, setTaskCompleted } from "@/lib/actions/tasks";
import type { BidderPlanItem } from "@/lib/bidders/match";
import { addDays, formatISODate, formatShortLabel, parseISODate } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import type { LocationWithCompany, TaskWithLocation } from "@/lib/types";

function dueLabel(due: string, today: string): string {
  if (due === today) return "Today";
  const tomorrow = formatISODate(addDays(parseISODate(today), 1));
  if (due === tomorrow) return "Tomorrow";
  return formatShortLabel(due);
}

function AddTaskDialog({ today, locations }: { today: string; locations: LocationWithCompany[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [locationId, setLocationId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const todayDate = parseISODate(today);
  const quickDates = [
    { label: "Today", value: today },
    { label: "Tomorrow", value: formatISODate(addDays(todayDate, 1)) },
    { label: "In 3 days", value: formatISODate(addDays(todayDate, 3)) },
    { label: "Next week", value: formatISODate(addDays(todayDate, 7)) },
  ];

  const selected = locations.find((l) => l.id === locationId) ?? null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return locations
      .filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.companies?.name?.toLowerCase().includes(q) ||
          l.city?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, locations]);

  function reset() {
    setTitle("");
    setDueDate("");
    setLocationId(null);
    setQuery("");
    setError(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addTask({ title, dueDate: dueDate || null, locationId });
      if (result.error) {
        setError(result.error);
      } else {
        setOpen(false);
        reset();
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button size="sm" />}>
        <PlusCircle className="size-4" />
        Add task
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input
            placeholder="e.g. Follow up on the Hawthorne quote"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />

          <div className="space-y-2">
            <p className="text-sm font-medium">Due</p>
            <div className="flex flex-wrap gap-1.5">
              {quickDates.map((q) => (
                <Button
                  key={q.label}
                  type="button"
                  size="xs"
                  variant={dueDate === q.value ? "default" : "outline"}
                  onClick={() => setDueDate(dueDate === q.value ? "" : q.value)}
                >
                  {q.label}
                </Button>
              ))}
            </div>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">
              Related branch / firm <span className="font-normal text-muted-foreground">(optional)</span>
            </p>
            {selected ? (
              <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-medium">{selected.name}</span>
                  <span className="text-muted-foreground">
                    {selected.companies?.name ? ` · ${selected.companies.name}` : ""}
                    {selected.city ? ` · ${selected.city}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setLocationId(null)}
                  className="ml-2 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label="Clear branch"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <Input
                  placeholder="Search distributors, firms, contractors..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {matches.length > 0 && (
                  <div className="space-y-1">
                    {matches.map((loc) => (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          setLocationId(loc.id);
                          setQuery("");
                        }}
                        className="flex w-full flex-col rounded-md border px-3 py-1.5 text-left text-sm transition-colors hover:bg-muted/50"
                      >
                        <span className="font-medium">{loc.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {loc.companies?.name ?? "Independent"}
                          {loc.city ? ` · ${loc.city}` : ""}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Add task
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// Saves a quote requester as a contact: pick their branch (or add one / the company), like the
// ODIS imports do. Pre-filled from the best match the CRM could find.
function AddContactDialog({ task, plan }: { task: TaskWithLocation; plan: BidderPlanItem }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(plan.defaultChoice);
  const [category, setCategory] = useState<string>(plan.guessedCategory ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ready = choice !== "" && (choice !== "new-company" || category !== "");

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await addTaskContact(task.id, {
        row: {
          name: task.requester_name ?? "",
          company: task.requester_company ?? "",
          phone: task.requester_phone,
          email: task.requester_email,
        },
        choice,
        companyId: plan.company?.id ?? null,
        category: (category || null) as "distributor" | "contractor" | null,
        branchHint: plan.branchHint,
      });
      if (result.error) setError(result.error);
      else setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="xs" variant="outline" />}>
        <UserPlus className="size-3.5" />
        Add contact
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {task.requester_name} to your contacts</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {task.requester_company || "Unknown company"}
            {task.requester_phone ? ` · ${task.requester_phone}` : ""}
            {task.requester_email ? ` · ${task.requester_email}` : ""}
          </p>
          <select
            className={`${selectClass} ${choice === "" ? "border-amber-500" : ""}`}
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
            aria-label="Branch"
          >
            {choice === "" && (
              <option value="" disabled>
                Choose their branch…
              </option>
            )}
            {plan.branches.map((b) => (
              <option key={b.id} value={`loc:${b.id}`}>
                {b.name}
                {b.city ? ` (${b.city})` : ""}
              </option>
            ))}
            {plan.company && (
              <option value="new-branch">Add as new branch{plan.branchHint ? `: ${plan.branchHint}` : ""}</option>
            )}
            {!plan.company && <option value="new-company">Add “{plan.newCompanyName || "this company"}” as a new company</option>}
          </select>
          {choice === "new-company" && (
            <select
              className={`${selectClass} ${category === "" ? "border-amber-500" : ""}`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Company type"
            >
              {category === "" && (
                <option value="" disabled>
                  Distributor or contractor?
                </option>
              )}
              <option value="distributor">Distributor</option>
              <option value="contractor">Contractor</option>
            </select>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={!ready || pending} onClick={save}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Add contact
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// "Done with this task, here's the quote": the existing ODIS PDF import, run from the task. Saving
// the quote ties it to the contact and project and closes the task. Opened by ticking the task's
// circle or by the Drop quote PDF button; "Done without a quote" completes it with no PDF.
function CompleteWithQuoteDialog({
  task,
  open,
  onOpenChange,
}: {
  task: TaskWithLocation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function completeWithoutQuote() {
    setError(null);
    startTransition(async () => {
      const result = await setTaskCompleted(task.id, true);
      if (result.error) setError(result.error);
      else onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Done with this task — drop the quote</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {task.project_name || task.title}. Choose the ODIS quote PDF and it will be saved to the project and
          contact, and this task will be completed.
        </p>
        <OdisQuoteImportCard embedded taskId={task.id} onDone={() => onOpenChange(false)} />
        <div className="flex flex-wrap items-center gap-3 border-t pt-3">
          <Button variant="outline" size="sm" disabled={pending} onClick={completeWithoutQuote}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Done without a quote
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TaskRow({
  task,
  today,
  plan,
}: {
  task: TaskWithLocation;
  today: string;
  plan: BidderPlanItem | undefined;
}) {
  const [pending, startTransition] = useTransition();
  const [completeOpen, setCompleteOpen] = useState(false);
  const done = task.completed_at != null;
  const overdue = !done && task.due_date != null && task.due_date < today;
  const loc = task.locations;
  const isRequest = task.requester_name != null || task.requester_email != null;
  const linked = task.contacts;
  const known = plan?.existingContact ?? null;

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          // A quote request opens "done — drop the quote" instead of just closing.
          if (isRequest && !done) setCompleteOpen(true);
          else startTransition(async () => void (await setTaskCompleted(task.id, !done)));
        }}
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50",
          done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 hover:border-primary"
        )}
        aria-label={done ? "Mark not done" : "Mark done"}
      >
        {done && <Check className="size-3" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", done && "text-muted-foreground line-through")}>{task.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {task.due_date && (
            <span className={cn(overdue && "font-medium text-destructive")}>
              {overdue ? "Overdue · " : ""}
              {dueLabel(task.due_date, today)}
            </span>
          )}
          {loc && (
            <Link href={`/locations/${loc.id}`} className="truncate hover:underline">
              {loc.name}
              {loc.city ? ` · ${loc.city}` : ""}
            </Link>
          )}
          {task.email_link && (
            <a href={task.email_link} target="_blank" rel="noreferrer" className="hover:underline">
              Open email
            </a>
          )}
          {task.project_id && (
            <Link href={`/projects/${task.project_id}`} className="hover:underline">
              View project
            </Link>
          )}
        </p>
        {isRequest && (
          <div className="mt-2 space-y-1.5">
            <p className="text-xs">
              {linked ? (
                <span>
                  <span className="font-medium">{linked.name}</span>
                  <span className="text-muted-foreground"> · in your contacts</span>
                </span>
              ) : known ? (
                <span>
                  <span className="font-medium">{known.name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · in your contacts{plan?.company ? ` (${plan.company.name})` : ""}
                  </span>
                </span>
              ) : (
                <span>
                  <span className="font-medium">{task.requester_name ?? task.requester_email}</span>
                  <span className="text-muted-foreground">
                    {task.requester_company ? ` · ${task.requester_company}` : ""} · new contact
                  </span>
                </span>
              )}
            </p>
            {!done && (
              <div className="flex flex-wrap gap-1.5">
                {!linked && !known && plan && !plan.internal && task.requester_name && (
                  <AddContactDialog task={task} plan={plan} />
                )}
                <Button size="xs" onClick={() => setCompleteOpen(true)}>
                  <FileUp className="size-3.5" />
                  Drop quote PDF
                </Button>
              </div>
            )}
          </div>
        )}
        {isRequest && !done && (
          <CompleteWithQuoteDialog task={task} open={completeOpen} onOpenChange={setCompleteOpen} />
        )}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => void (await deleteTask(task.id)))}
        className="shrink-0 text-muted-foreground hover:text-destructive disabled:opacity-50"
        aria-label="Delete task"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

export function TasksSection({
  tasks,
  locations,
  today,
  requesterPlans,
}: {
  tasks: TaskWithLocation[];
  locations: LocationWithCompany[];
  today: string;
  requesterPlans: Record<string, BidderPlanItem>;
}) {
  const [showDone, setShowDone] = useState(false);

  const open = tasks.filter((t) => !t.completed_at);
  const done = tasks.filter((t) => t.completed_at);

  const overdue = open.filter((t) => t.due_date && t.due_date < today);
  const dueToday = open.filter((t) => t.due_date === today);
  const upcoming = open.filter((t) => t.due_date && t.due_date > today);
  const someday = open.filter((t) => !t.due_date);

  const groups = [
    { label: "Overdue", items: overdue },
    { label: "Today", items: dueToday },
    { label: "Upcoming", items: upcoming },
    { label: "No date", items: someday },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-medium">Tasks</h2>
          <p className="text-sm text-muted-foreground">
            {open.length === 0
              ? "Nothing on your plate."
              : `${open.length} open${overdue.length > 0 ? ` · ${overdue.length} overdue` : ""}`}
          </p>
        </div>
        <AddTaskDialog today={today} locations={locations} />
      </div>

      {open.length === 0 && done.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add a task or schedule a follow-up to get started.</p>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.label} className="space-y-1.5">
              <p
                className={cn(
                  "text-xs font-medium uppercase tracking-wide text-muted-foreground",
                  g.label === "Overdue" && "text-destructive"
                )}
              >
                {g.label}
              </p>
              <Card>
                <CardContent className="divide-y p-0">
                  {g.items.map((t) => (
                    <TaskRow key={t.id} task={t} today={today} plan={requesterPlans[t.id]} />
                  ))}
                </CardContent>
              </Card>
            </div>
          ))}

          {done.length > 0 && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowDone((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground"
              >
                {showDone ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                Completed this week ({done.length})
              </button>
              {showDone && (
                <Card>
                  <CardContent className="divide-y p-0">
                    {done.map((t) => (
                      <TaskRow key={t.id} task={t} today={today} plan={undefined} />
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
