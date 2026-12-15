"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Check, ChevronDown, ChevronRight, Loader2, PlusCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addTask, deleteTask, setTaskCompleted } from "@/lib/actions/tasks";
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

function TaskRow({ task, today }: { task: TaskWithLocation; today: string }) {
  const [pending, startTransition] = useTransition();
  const done = task.completed_at != null;
  const overdue = !done && task.due_date != null && task.due_date < today;
  const loc = task.locations;

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => void (await setTaskCompleted(task.id, !done)))}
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
        </p>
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
}: {
  tasks: TaskWithLocation[];
  locations: LocationWithCompany[];
  today: string;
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
                    <TaskRow key={t.id} task={t} today={today} />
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
                      <TaskRow key={t.id} task={t} today={today} />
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
