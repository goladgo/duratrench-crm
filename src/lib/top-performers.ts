import type { WonProjectSummary } from "@/lib/types";

// The app only stores city/state on a location, not county, so county rollups use this
// static city -> county table. Covers every city currently in the data plus the Central
// Coast cities for the Paso Robles / San Luis Obispo / Santa Barbara area. A city that
// isn't listed is left out of the county ranking rather than guessed.
const COUNTY_CITIES: Record<string, string[]> = {
  "Los Angeles County, CA": [
    "Azusa", "Carson", "Compton", "Covina", "Culver City", "Downey", "El Segundo", "Gardena", "Glendale",
    "Hawthorne", "Hermosa Beach", "Huntington Park", "Lancaster", "Long Beach", "Los Angeles",
    "North Hollywood", "Palos Verdes Estates", "Pico Rivera", "Pomona", "Redondo Beach",
    "Rolling Hills Estates", "San Pedro", "Santa Clarita", "Santa Fe Springs", "Santa Monica",
    "Signal Hill", "South El Monte", "Studio City", "Sun Valley", "Torrance", "Valencia", "Van Nuys",
    "Whittier",
  ],
  "Orange County, CA": [
    "Anaheim", "Costa Mesa", "Garden Grove", "Huntington Beach", "Irvine", "La Habra", "Newport Beach",
    "San Juan Capistrano", "Santa Ana",
  ],
  "San Bernardino County, CA": [
    "Chino Hills", "Fontana", "Grand Terrace", "Hesperia", "Ontario", "Rancho Cucamonga", "Redlands",
    "San Bernardino",
  ],
  "Riverside County, CA": ["Corona", "Idyllwild", "Murrieta", "Perris", "Riverside", "Temecula"],
  "San Diego County, CA": [
    "Chula Vista", "El Cajon", "Encinitas", "Escondido", "Lakeside", "National City", "Oceanside", "Poway",
    "San Diego", "San Marcos", "Santee", "Solana Beach", "Spring Valley", "Vista",
  ],
  "Ventura County, CA": ["Camarillo", "Oxnard", "Thousand Oaks", "Ventura"],
  "Kern County, CA": ["Bakersfield"],
  "San Luis Obispo County, CA": [
    "Paso Robles", "San Luis Obispo", "Atascadero", "Arroyo Grande", "Pismo Beach", "Morro Bay",
  ],
  "Santa Barbara County, CA": ["Santa Barbara", "Goleta", "Santa Maria", "Lompoc", "Carpinteria"],
  "Alameda County, CA": ["Berkeley", "Hayward", "Dublin"],
  "Butte County, CA": ["Chico"],
  "Yolo County, CA": ["Davis", "Woodland", "West Sacramento"],
  "Humboldt County, CA": ["Eureka"],
  "Solano County, CA": ["Fairfield"],
  "Sacramento County, CA": ["Sacramento", "Folsom", "Rancho Cordova"],
  "Fresno County, CA": ["Fresno"],
  "Amador County, CA": ["Jackson"],
  "San Joaquin County, CA": ["Lodi", "Manteca"],
  "Marin County, CA": ["Mill Valley", "San Rafael"],
  "Stanislaus County, CA": ["Modesto"],
  "Contra Costa County, CA": ["Oakley", "Walnut Creek"],
  "Sonoma County, CA": ["Petaluma", "Santa Rosa"],
  "Shasta County, CA": ["Redding"],
  "San Mateo County, CA": ["Redwood City"],
  "Monterey County, CA": ["Salinas", "Sand City"],
  "San Francisco County, CA": ["San Francisco"],
  "Santa Clara County, CA": ["San Jose", "Santa Clara"],
  "Clark County, NV": ["Las Vegas", "Henderson", "North Las Vegas", "Logandale"],
  "Honolulu County, HI": ["Honolulu", "Pearl City"],
  "Maui County, HI": ["Kahului"],
  "Hawaii County, HI": ["Kailua-Kona"],
};

const CITY_TO_COUNTY = new Map<string, string>();
for (const [county, cities] of Object.entries(COUNTY_CITIES)) {
  for (const city of cities) CITY_TO_COUNTY.set(city.toLowerCase(), county);
}

// Keyed on city alone because state is entered inconsistently ("CA", "California", even
// "Las Vegas, CA"); every city in the table is unambiguous within the rep territories.
export function countyForCity(city: string | null): string | null {
  if (!city) return null;
  return CITY_TO_COUNTY.get(city.trim().toLowerCase()) ?? null;
}

export interface TopBranchRow {
  key: string;
  company_id: string | null;
  // The person who closed the work (falls back to the company when no contact is on the quote).
  performer_name: string;
  // "Company · Branch · City" shown under the person.
  detail_label: string;
  kind: string;
  wins_count: number;
  won_value: number;
}

export interface TopCountyRow {
  county: string;
  wins_count: number;
  won_value: number;
}

const KIND_LABEL: Record<string, string> = { distributor: "Distributor", contractor: "Contractor" };

function sortByValue<T extends { won_value: number; wins_count: number }>(rows: T[]): T[] {
  return rows.sort((a, b) => b.won_value - a.won_value || b.wins_count - a.wins_count);
}

// Won projects rolled up per performer -- the contact on the winning quote -- ranked by
// $ won. A project with no contact on its winning quote is grouped by branch instead.
export function topBranches(won: WonProjectSummary[], limit: number): TopBranchRow[] {
  const byBranch = new Map<string, TopBranchRow>();
  for (const p of won) {
    if (!p.winner_company_name) continue;
    const key = p.winner_contact_id ?? `branch:${p.winner_location_id ?? p.winner_company_id}`;
    let row = byBranch.get(key);
    if (!row) {
      const detail = [p.winner_company_name, p.winner_location_name, p.winner_location_city].filter(
        (v, i, all): v is string => !!v && all.indexOf(v) === i
      );
      row = {
        key,
        company_id: p.winner_company_id,
        performer_name: p.winner_contact_name ?? p.winner_company_name,
        detail_label: detail.join(" · "),
        kind: p.winner_company_category ? (KIND_LABEL[p.winner_company_category] ?? p.winner_company_category) : "—",
        wins_count: 0,
        won_value: 0,
      };
      byBranch.set(key, row);
    }
    row.wins_count += 1;
    row.won_value += p.amount ?? 0;
  }
  return sortByValue(Array.from(byBranch.values())).slice(0, limit);
}

export function topCounties(won: WonProjectSummary[], limit: number): TopCountyRow[] {
  const byCounty = new Map<string, TopCountyRow>();
  for (const p of won) {
    const county = countyForCity(p.winner_location_city);
    if (!county) continue;
    const row = byCounty.get(county) ?? { county, wins_count: 0, won_value: 0 };
    row.wins_count += 1;
    row.won_value += p.amount ?? 0;
    byCounty.set(county, row);
  }
  return sortByValue(Array.from(byCounty.values())).slice(0, limit);
}
