import { countyForCity } from "@/lib/top-performers";
import type { Location } from "@/lib/types";

// Road-trip areas used by the filter chips on the Distributors and Contacts tabs. An area
// is a set of counties; a branch belongs to the area its city falls in (via the static
// city -> county table in top-performers.ts), so no extra column has to be maintained.
export const AREAS = [
  { key: "los-angeles", label: "Los Angeles", counties: ["Los Angeles County, CA"] },
  { key: "orange", label: "Orange County", counties: ["Orange County, CA"] },
  { key: "ventura", label: "Ventura", counties: ["Ventura County, CA"] },
  { key: "riverside", label: "Riverside", counties: ["Riverside County, CA"] },
  { key: "san-bernardino", label: "San Bernardino", counties: ["San Bernardino County, CA"] },
  { key: "san-diego", label: "San Diego", counties: ["San Diego County, CA"] },
  { key: "bakersfield", label: "Bakersfield", counties: ["Kern County, CA"] },
  {
    key: "central-coast",
    label: "Central Coast",
    counties: ["San Luis Obispo County, CA", "Santa Barbara County, CA"],
  },
] as const;

export type AreaKey = (typeof AREAS)[number]["key"];

export function parseArea(value: string | undefined): AreaKey | undefined {
  return AREAS.find((a) => a.key === value)?.key;
}

type AreaEntry = {
  locations: Location[];
  matchedLocations: Location[];
  matchedContacts: { location_id: string }[];
};

// How many companies have at least one branch in each area (for the chip counts).
export function areaCounts(entries: AreaEntry[]): Partial<Record<AreaKey, number>> {
  const counts: Partial<Record<AreaKey, number>> = {};
  for (const e of entries) {
    const seen = new Set<AreaKey>();
    for (const l of e.locations) {
      const a = areaForCity(l.city);
      if (a) seen.add(a);
    }
    for (const a of seen) counts[a] = (counts[a] ?? 0) + 1;
  }
  return counts;
}

// Keeps companies with a branch in `area`, and makes the card list just the branches
// (and matched people) that are in that area.
export function filterByArea<T extends AreaEntry>(entries: T[], area: AreaKey): T[] {
  const out: T[] = [];
  for (const e of entries) {
    const inArea = e.locations.filter((l) => areaForCity(l.city) === area);
    if (inArea.length === 0) continue;
    const ids = new Set(inArea.map((l) => l.id));
    const matched = e.matchedLocations.filter((l) => ids.has(l.id));
    out.push({
      ...e,
      matchedLocations: matched.length > 0 ? matched : inArea,
      matchedContacts: e.matchedContacts.filter((c) => ids.has(c.location_id)),
    } as T);
  }
  return out;
}

export function areaForCity(city: string | null | undefined): AreaKey | null {
  const county = countyForCity(city ?? null);
  if (!county) return null;
  return AREAS.find((a) => (a.counties as readonly string[]).includes(county))?.key ?? null;
}
