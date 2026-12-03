import Link from "next/link";
import { listDirectory } from "@/lib/queries/companies";
import { CompanyFormDialog } from "@/components/company-form-dialog";
import { AreaFilter } from "@/components/area-filter";
import { areaCounts, filterByArea, parseArea } from "@/lib/areas";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { MapPin, Search } from "lucide-react";

function formatMoney(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; area?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const area = parseArea(params.area);

  // Search matches the distributor's name AND its branches (name, city, address, zip,
  // county), so "riverside" or "van nuys" finds the right branch, not just a company name.
  const searched = await listDirectory(["distributor"], q);
  const counts = areaCounts(searched);
  const rows = area ? filterByArea(searched, area) : searched;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Distributors</h1>
          <p className="text-muted-foreground">Distributor chains across your territory</p>
        </div>
        <CompanyFormDialog categories={["distributor"]} triggerLabel="Add Distributor" />
      </div>

      <form action="/companies" className="flex gap-2">
        {area && <input type="hidden" name="area" value={area} />}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" placeholder="Search name or city (e.g. Van Nuys)..." defaultValue={params.q} className="pl-8" />
        </div>
      </form>

      <AreaFilter basePath="/companies" current={area} params={{ q }} counts={counts} />

      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          {q || area
            ? "No distributors match that search or area."
            : "No companies yet. Add Ferguson Waterworks, Core & Main, Reece, WinWater, or an independent distributor."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ company, rollup, matchedLocations }) => (
            <Card key={company.id} className="relative h-full transition-colors hover:bg-muted/50">
              <CardHeader>
                <CardTitle className="text-base">
                  {/* Stretched link: whole card opens the company; branch links below sit above it. */}
                  <Link href={`/companies/${company.id}`} className="after:absolute after:inset-0">
                    {company.name}
                  </Link>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Locations</span>
                  <span>
                    {rollup?.active_location_count ?? 0} active / {rollup?.location_count ?? 0} total
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Open quotes</span>
                  <span>{formatMoney(rollup?.open_value ?? 0)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Won</span>
                  <span>{formatMoney(rollup?.won_value ?? 0)}</span>
                </div>
                {rollup?.last_visit_date && (
                  <Badge variant="secondary" className="mt-1">
                    Last visit {rollup.last_visit_date}
                  </Badge>
                )}
                {matchedLocations.length > 0 && (
                  <ul className="space-y-1 border-t pt-2">
                    {matchedLocations.slice(0, 3).map((l) => (
                      <li key={l.id}>
                        <Link
                          href={`/locations/${l.id}`}
                          className="relative z-10 flex items-center gap-1.5 hover:underline"
                        >
                          <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{[l.name, l.city].filter(Boolean).join(" — ")}</span>
                        </Link>
                      </li>
                    ))}
                    {matchedLocations.length > 3 && (
                      <li className="text-muted-foreground">+ {matchedLocations.length - 3} more branches</li>
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
