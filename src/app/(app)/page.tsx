import Link from "next/link";
import { Building2, ChevronLeft, ChevronRight, FileText, Users, Utensils } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SalesChart } from "@/components/sales-chart";
import { TasksSection } from "@/components/tasks-section";
import { listLocations } from "@/lib/queries/locations";
import { listUpcomingLunchLearns } from "@/lib/queries/planner";
import { getRequesterPlans, listTasks } from "@/lib/queries/tasks";
import { getMonthlySales, listWonProjects } from "@/lib/queries/projects";
import { topBranches, topCounties, type TopBranchRow, type TopCountyRow } from "@/lib/top-performers";
import { TERRITORY_LABELS } from "@/lib/territory";
import { getRepTerritories } from "@/lib/reps";
import { createClient } from "@/lib/supabase/server";
import { formatMDY } from "@/lib/date-utils";

const SHORTCUTS = [
  { href: "/companies", label: "Distributors", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/reports", label: "Reports", icon: FileText },
];

function formatMoney(value: number | null) {
  if (value == null) return "—";
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function TopBranchesTable({ rows }: { rows: TopBranchRow[] }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-medium">Top 5 Performers</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No projects won yet.</p>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Performer</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Projects Won</TableHead>
                  <TableHead className="text-right">$ Won</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell>
                      {r.company_id ? (
                        <Link href={`/companies/${r.company_id}`} className="font-medium hover:underline">
                          {r.performer_name}
                        </Link>
                      ) : (
                        <span className="font-medium">{r.performer_name}</span>
                      )}
                      <p className="text-xs text-muted-foreground">{r.detail_label}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{r.kind}</TableCell>
                    <TableCell className="text-right">{r.wins_count}</TableCell>
                    <TableCell className="text-right">{formatMoney(r.won_value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function TopCountiesTable({ rows }: { rows: TopCountyRow[] }) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-medium">Top 3 Counties</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No projects won yet.</p>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>County</TableHead>
                  <TableHead className="text-right">Projects Won</TableHead>
                  <TableHead className="text-right">$ Won</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.county}>
                    <TableCell className="font-medium">{r.county}</TableCell>
                    <TableCell className="text-right">{r.wins_count}</TableCell>
                    <TableCell className="text-right">{formatMoney(r.won_value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
  const currentYear = new Date().getFullYear();
  const salesYear = params.year && /^\d{4}$/.test(params.year) ? Number(params.year) : currentYear;
  // "Today" for task due dates, in the reps' timezone (the server runs in UTC, which
  // would flip to tomorrow mid-afternoon Pacific time).
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

  const supabase = await createClient();
  const [
    locations,
    tasks,
    upcomingLunchLearns,
    monthlySales,
    wonProjects,
    { data: { user } },
  ] = await Promise.all([
    listLocations(),
    listTasks(),
    listUpcomingLunchLearns(6),
    getMonthlySales(salesYear),
    listWonProjects(),
    supabase.auth.getUser(),
  ]);

  const requesterPlans = await getRequesterPlans(tasks);

  const salesYearHref = (y: number) => (y === currentYear ? "/" : `/?year=${y}`);

  const locationTerritories = Array.from(new Set(locations.map((l) => l.territory_region)));
  const territoriesPresent = getRepTerritories(user?.email, locationTerritories).map(
    (r) => TERRITORY_LABELS[r]
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back</h1>
        <p className="text-muted-foreground">
          {territoriesPresent.length > 0 ? `${territoriesPresent.join(" & ")} territory` : "Your territory"}
        </p>
      </div>

      <TasksSection tasks={tasks} locations={locations} today={today} requesterPlans={requesterPlans} />

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Upcoming Lunch &amp; Learns</h2>
        {upcomingLunchLearns.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing scheduled yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingLunchLearns.map((ll) => (
              <Link key={ll.locationId} href={`/locations/${ll.locationId}`}>
                <Card className="h-full transition-colors hover:bg-muted/50">
                  <CardContent className="flex items-start gap-3 py-4">
                    <Utensils className="size-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{ll.companyName ?? ll.locationName}</p>
                      <p className="text-sm text-muted-foreground">
                        {ll.city ? `${ll.city} · ` : ""}
                        {formatMDY(ll.scheduledAt)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Sales</h2>
          <div className="flex items-center gap-1">
            <Button size="icon-sm" variant="outline" nativeButton={false} render={<Link href={salesYearHref(salesYear - 1)} />}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-12 text-center text-sm tabular-nums">{salesYear}</span>
            <Button size="icon-sm" variant="outline" nativeButton={false} render={<Link href={salesYearHref(salesYear + 1)} />}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
        <SalesChart months={monthlySales} year={salesYear} />
      </div>

      <TopBranchesTable rows={topBranches(wonProjects, 5)} />
      <TopCountiesTable rows={topCounties(wonProjects, 3)} />

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Browse</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {SHORTCUTS.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}>
              <Card className="h-full transition-colors hover:bg-muted/50">
                <CardHeader className="flex flex-row items-center gap-2 space-y-0 py-4">
                  <Icon className="size-5 shrink-0 text-primary" />
                  <CardTitle className="text-sm">{label}</CardTitle>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
