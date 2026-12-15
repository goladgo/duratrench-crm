import { Fragment } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProjectFormDialog } from "@/components/project-form-dialog";
import { ProjectStageButton } from "@/components/project-stage-button";
import { MarkProjectWonDialog } from "@/components/mark-project-won-dialog";
import { AddProjectQuoteDialog } from "@/components/add-project-quote-dialog";
import { OdisImportCard } from "@/components/odis-import-card";
import { OdisQuoteImportCard } from "@/components/odis-quote-import-card";
import { markFinalStage, markProjectLost, unmarkFinalStage } from "@/lib/actions/projects";
import { Flag, Undo2, XCircle } from "lucide-react";
import {
  getContractorPerformance,
  getDistributorPerformance,
  getDistributorRepPerformance,
  listProjectsForDashboard,
} from "@/lib/queries/projects";
import {
  listQuoteContacts,
  listQuoteLocations,
  type QuoteContact,
  type QuoteLocation,
} from "@/lib/queries/quote-locations";
import type { ProjectListItem, ProjectStage } from "@/lib/types";

const PROJECT_STAGE_VARIANT: Record<ProjectStage, "default" | "secondary" | "destructive"> = {
  quoted: "secondary",
  won: "default",
  lost: "destructive",
};

const STAGE_SECTIONS: { value: ProjectStage; label: string }[] = [
  { value: "quoted", label: "Open" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];

function formatMoney(value: number | null) {
  if (value == null) return "—";
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function ProjectRow({
  project,
  locations,
  contacts,
}: {
  project: ProjectListItem;
  locations: QuoteLocation[];
  contacts: QuoteContact[];
}) {
  // In the Won section the badge shows what the job sold for (the winning quote's amount),
  // since the section heading already says it was won.
  const soldAmount = project.quotes.find((q) => q.id === project.winning_opportunity_id)?.amount ?? null;

  return (
    <div className="flex items-center justify-between gap-3 px-3 py-3 text-sm transition-colors hover:bg-muted/50">
      <Link href={`/projects/${project.id}`} className="min-w-0 flex-1">
        <p className="truncate font-medium">{project.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {project.specifying_company?.name ? `Spec'd by ${project.specifying_company.name} · ` : ""}
          {project.odis_price != null ? `${formatMoney(project.odis_price)} · ` : ""}
          {project.quote_count} quote{project.quote_count === 1 ? "" : "s"}
        </p>
      </Link>
      <div className="flex shrink-0 items-center gap-2">
        {project.stage === "quoted" && (
          <>
            <AddProjectQuoteDialog
              project={{ id: project.id, name: project.name }}
              locations={locations}
              contacts={contacts}
              defaultAmount={project.odis_price}
            />
            <MarkProjectWonDialog projectId={project.id} quotes={project.quotes} />
            {project.final_stage ? (
              <ProjectStageButton
                action={unmarkFinalStage}
                projectId={project.id}
                label="Back to Open"
                icon={<Undo2 className="size-4" />}
              />
            ) : (
              <ProjectStageButton
                action={markFinalStage}
                projectId={project.id}
                label="Final stage"
                icon={<Flag className="size-4" />}
              />
            )}
            <ProjectStageButton
              action={markProjectLost}
              projectId={project.id}
              label="Mark as Lost"
              icon={<XCircle className="size-4" />}
              confirmMessage={`Mark "${project.name}" as lost? This means none of your branches' quotes won the job.`}
            />
          </>
        )}
        <Badge variant={PROJECT_STAGE_VARIANT[project.stage]} className="shrink-0">
          {project.stage === "won"
            ? soldAmount != null
              ? formatMoney(soldAmount)
              : "won"
            : project.stage}
        </Badge>
      </div>
    </div>
  );
}

export default async function ProjectsPage() {
  const [projects, distributorPerformance, distributorRepPerformance, contractorPerformance, quoteLocations, quoteContacts] =
    await Promise.all([
    listProjectsForDashboard(200),
    getDistributorPerformance(),
    getDistributorRepPerformance(),
    getContractorPerformance(),
    listQuoteLocations(),
    listQuoteContacts(),
  ]);

  const finalStage = projects.filter((p) => p.stage === "quoted" && p.final_stage);
  // Forecast total: each project's ODIS price, else its highest quote (quotes come sorted by amount).
  const finalStageTotal = finalStage.reduce((sum, p) => sum + (p.odis_price ?? p.quotes[0]?.amount ?? 0), 0);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-muted-foreground">Every job you&apos;re tracking, who won it, and how each distributor is performing.</p>
        </div>
        <ProjectFormDialog />
      </div>

      <OdisImportCard />
      <OdisQuoteImportCard />

      {STAGE_SECTIONS.map((s) => {
        // Open projects flagged as final stage move to their own section just below Open.
        const filtered = projects.filter(
          (p) => p.stage === s.value && !(s.value === "quoted" && p.final_stage)
        );
        return (
          <Fragment key={s.value}>
            <div className="space-y-3">
              <h2 className="text-lg font-medium">
                {s.label} ({filtered.length})
              </h2>
              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing here yet.</p>
              ) : (
                <div className="max-h-[560px] divide-y overflow-y-auto rounded-lg border">
                  {filtered.map((p) => (
                    <ProjectRow key={p.id} project={p} locations={quoteLocations} contacts={quoteContacts} />
                  ))}
                </div>
              )}
            </div>

            {s.value === "quoted" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className="text-lg font-medium">
                    Final Stage ({finalStage.length})
                  </h2>
                  {finalStage.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Likely to close: <span className="font-medium text-foreground">{formatMoney(finalStageTotal)}</span>
                    </p>
                  )}
                </div>
                {finalStage.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nothing here yet. Use the Final stage button on an open project you expect to close soon.
                  </p>
                ) : (
                  <div className="max-h-[560px] divide-y overflow-y-auto rounded-lg border">
                    {finalStage.map((p) => (
                      <ProjectRow key={p.id} project={p} locations={quoteLocations} contacts={quoteContacts} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </Fragment>
        );
      })}

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Distributor Performance</h2>
        {distributorPerformance.length === 0 ? (
          <p className="text-sm text-muted-foreground">No quotes logged yet.</p>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Distributor</TableHead>
                    <TableHead className="text-right">Quotes</TableHead>
                    <TableHead className="text-right">Wins</TableHead>
                    <TableHead className="text-right">$ Won</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distributorPerformance.map((d) => (
                    <TableRow key={d.company_id}>
                      <TableCell>
                        <Link href={`/companies/${d.company_id}`} className="hover:underline">
                          {d.company_name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">{d.quote_count}</TableCell>
                      <TableCell className="text-right">{d.wins_count}</TableCell>
                      <TableCell className="text-right">{formatMoney(d.won_value)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Distributor Rep Performance</h2>
        {distributorRepPerformance.length === 0 ? (
          <p className="text-sm text-muted-foreground">No projects won yet.</p>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rep</TableHead>
                    <TableHead>Distributor</TableHead>
                    <TableHead className="text-right">Wins</TableHead>
                    <TableHead className="text-right">$ Won</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distributorRepPerformance.map((r) => (
                    <TableRow key={r.contact_id}>
                      <TableCell>{r.contact_name}</TableCell>
                      <TableCell className="text-muted-foreground">{r.company_name ?? "—"}</TableCell>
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

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Projects Won by Contractors</h2>
        {contractorPerformance.length === 0 ? (
          <p className="text-sm text-muted-foreground">No projects won directly by a contractor yet.</p>
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contractor</TableHead>
                    <TableHead className="text-right">Quotes</TableHead>
                    <TableHead className="text-right">Wins</TableHead>
                    <TableHead className="text-right">$ Won</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contractorPerformance.map((c) => (
                    <TableRow key={c.company_id}>
                      <TableCell>
                        <Link href={`/companies/${c.company_id}`} className="hover:underline">
                          {c.company_name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">{c.quote_count}</TableCell>
                      <TableCell className="text-right">{c.wins_count}</TableCell>
                      <TableCell className="text-right">{formatMoney(c.won_value)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
