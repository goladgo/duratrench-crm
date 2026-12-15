import type { BidderRow } from "./parse";
import { normalizePersonName } from "../quotes/contact-match";

export type BidderCategory = "distributor" | "contractor";

export interface CompanyRef {
  id: string;
  name: string;
  category: string;
}
export interface LocationRef {
  id: string;
  company_id: string | null;
  name: string;
  city: string | null;
}
export interface ContactRef {
  id: string;
  location_id: string;
  name: string;
  email: string | null;
}

export interface BranchOption {
  id: string;
  name: string;
  city: string | null;
}

// One pasted bidder, plus what the CRM already knows about them.
export interface BidderPlanItem {
  key: string;
  row: BidderRow;
  // Your own Eric'sons teammates show in ODIS's bidder list too; they're skipped by default.
  internal: boolean;
  company: { id: string; name: string; category: string } | null;
  branches: BranchOption[];
  // The branch part of the name, e.g. "Santa Ana" for "Core & Main - Santa Ana" or "Reece Santa Ana".
  branchHint: string | null;
  // Company name with the branch part stripped, used when a new company has to be created.
  newCompanyName: string;
  guessedCategory: BidderCategory | null;
  existingContact: { id: string; name: string } | null;
  // Default dropdown value: "skip" | "loc:<id>" | "new-branch" | "new-company" | "" (user must pick).
  defaultChoice: string;
  needsChoice: boolean;
  // Plain-English note on how the company/branch was found, shown in the preview.
  matchReason: string | null;
}

// ---- Names ------------------------------------------------------------------------------

export function normalizeCompany(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,'’]/g, "")
    .replace(/\b(inc|llc|llp|corp|corporation|company|co|ltd|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// "Core & Main - Santa Ana" -> company "Core & Main", branch hint "Santa Ana". Only a spaced dash
// splits, so "Smith-Jones Supply" stays whole. The last dash wins if there are several.
export function splitCompany(raw: string): { base: string; hint: string | null } {
  const text = raw.trim();
  const parts = text.split(/\s[-–—]\s/);
  if (parts.length < 2) return { base: text, hint: null };
  const hint = parts[parts.length - 1].trim();
  const base = parts.slice(0, -1).join(" - ").trim();
  return base && hint ? { base, hint } : { base: text, hint: null };
}

export function isInternalBidder(row: BidderRow): boolean {
  return /eric\W?sons/i.test(row.company) || /@eric-sons\.com$/i.test(row.email ?? "");
}

// ---- Distributor vs contractor ------------------------------------------------------------------

const CONTRACTOR_WORDS =
  /\b(construction|constructors?|contracting|contractors?|builders?|building|engineering|mechanical|electric|electrical|paving|grading|concrete|excavation|excavating|plumbing & mechanical|plumbing and mechanical|landscap\w*|utilities|pipeline|pipelines|development)\b/;
const DISTRIBUTOR_WORDS =
  /\b(supply|supplies|waterworks|water works|distribut\w*|wholesale|core and main|ferguson|hajoca|pace|slakey|famcon|winwater|hd supply|white cap)\b/;

// Returns a category only when the company name points clearly one way; otherwise null so the
// preview asks. A name that matches both ("Pipe & Supply Construction") is treated as unclear.
export function guessCategory(companyName: string): BidderCategory | null {
  const n = normalizeCompany(companyName);
  const contractor = CONTRACTOR_WORDS.test(n);
  const distributor = DISTRIBUTOR_WORDS.test(n);
  if (contractor && !distributor) return "contractor";
  if (distributor && !contractor) return "distributor";
  return null;
}

// ---- Tokens -----------------------------------------------------------------------------------

const STOP_TOKENS = new Set(["and", "of", "the"]);
// State codes are noise in a branch name ("Hawthorne CA"); only unambiguous ones, since "la" or
// "in" could be real words.
const STATE_TOKENS = new Set(["ca", "nv", "az", "nm", "ut", "wa", "tx", "fl", "co"]);
// Mailbox providers say nothing about the company.
const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com",
  "aol.com", "comcast.net", "att.net", "sbcglobal.net", "protonmail.com", "eric-sons.com",
]);

function tokens(s: string): string[] {
  return normalizeCompany(s).split(" ").filter(Boolean);
}

// Tokens that carry meaning: no "and"/"of"/"the".
function sigTokens(s: string): string[] {
  return tokens(s).filter((t) => !STOP_TOKENS.has(t));
}

function branchTokenSet(l: LocationRef): Set<string> {
  return new Set([...tokens(l.name), ...tokens(l.city ?? "")]);
}

// The words of `raw` that are not already part of the company's own name: "Reece Hawthorne" for
// company "Reece Plumbing" leaves "Hawthorne". Null when nothing is left.
function remainderWords(raw: string, companyTokens: Set<string>): string | null {
  const kept = raw
    .trim()
    .split(/\s+/)
    .filter((w) => {
      const t = sigTokens(w);
      return t.length > 0 && !t.every((x) => companyTokens.has(x));
    });
  return kept.length > 0 ? kept.join(" ") : null;
}

// ---- Matching against the CRM -------------------------------------------------------------------

// Every company whose name matches `base`, best first. An exact (normalized) name wins outright;
// otherwise a company matches when one name's words are all contained in the other's ("Reece"
// matches both "Reece Plumbing" and "Reece USA (Fortiline Waterworks)").
export function matchCompanies(base: string, companies: CompanyRef[]): CompanyRef[] {
  const target = normalizeCompany(base);
  if (!target) return [];
  const targetTokens = new Set(tokens(base));

  const exact = companies.filter((c) => normalizeCompany(c.name) === target);
  if (exact.length > 0) return exact;

  const scored: { c: CompanyRef; score: number }[] = [];
  for (const c of companies) {
    const norm = normalizeCompany(c.name);
    if (!norm) continue;
    const ct = new Set(tokens(c.name));
    const [small, big] = ct.size <= targetTokens.size ? [ct, targetTokens] : [targetTokens, ct];
    if (small.size === 0 || [...small].join("").length < 4) continue;
    if ([...small].every((t) => big.has(t))) scored.push({ c, score: small.size });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.c);
}

export function matchCompany(base: string, companies: CompanyRef[]): CompanyRef | null {
  return matchCompanies(base, companies)[0] ?? null;
}

// Does this branch fit a hint like "Santa Ana", "Hawthorne CA" or "Santa Ana #594"?
function branchMatchesHint(l: LocationRef, hint: string): boolean {
  const h = normalizeCompany(hint);
  if (!h) return false;
  const city = normalizeCompany(l.city ?? "");
  const name = normalizeCompany(l.name);
  if ((city !== "" && (city.includes(h) || h.includes(city))) || name.includes(h)) return true;

  // Word-by-word, ignoring store numbers and state codes, so extra words in the hint don't break it.
  const hintTokens = tokens(hint).filter((t) => !/^\d+$/.test(t) && !STATE_TOKENS.has(t));
  if (hintTokens.length === 0) return false;
  const bt = branchTokenSet(l);
  return hintTokens.every((t) => bt.has(t));
}

function emailDomain(email: string | null | undefined): string | null {
  const at = email?.lastIndexOf("@") ?? -1;
  if (!email || at < 0) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  return domain && !FREE_EMAIL_DOMAINS.has(domain) ? domain : null;
}

interface MatchData {
  companies: CompanyRef[];
  locations: LocationRef[];
  contacts: ContactRef[];
}

interface MatchContext {
  companyById: Map<string, CompanyRef>;
  locationsByCompany: Map<string, LocationRef[]>;
  // Business email domain -> the one company whose contacts use it (absent if several do).
  domainCompany: Map<string, string>;
}

function buildContext(data: MatchData): MatchContext {
  const companyById = new Map(data.companies.map((c) => [c.id, c]));
  const locationById = new Map(data.locations.map((l) => [l.id, l]));
  const locationsByCompany = new Map<string, LocationRef[]>();
  for (const l of data.locations) {
    if (!l.company_id) continue;
    const list = locationsByCompany.get(l.company_id) ?? [];
    list.push(l);
    locationsByCompany.set(l.company_id, list);
  }

  const seen = new Map<string, Set<string>>();
  for (const c of data.contacts) {
    const domain = emailDomain(c.email);
    const companyId = locationById.get(c.location_id)?.company_id;
    if (!domain || !companyId) continue;
    const set = seen.get(domain) ?? new Set<string>();
    set.add(companyId);
    seen.set(domain, set);
  }
  const domainCompany = new Map<string, string>();
  for (const [domain, ids] of seen) if (ids.size === 1) domainCompany.set(domain, [...ids][0]);

  return { companyById, locationsByCompany, domainCompany };
}

interface Resolution {
  company: CompanyRef | null;
  // Set when the quote's text points at one specific existing branch.
  locationId: string | null;
  hint: string | null;
  reason: string | null;
}

const NONE: Resolution = { company: null, locationId: null, hint: null, reason: null };

// Several companies share a brand ("Reece Plumbing", "Reece USA (Fortiline Waterworks)"): prefer the
// one that has a branch fitting the hint, then the one the sender's email domain belongs to.
function pickCompany(
  candidates: CompanyRef[],
  hint: string | null,
  row: BidderRow,
  data: MatchData,
  ctx: MatchContext
): CompanyRef {
  if (candidates.length === 1) return candidates[0];
  if (hint) {
    const withBranch = candidates.filter((c) =>
      (ctx.locationsByCompany.get(c.id) ?? []).some((l) => branchMatchesHint(l, hint))
    );
    if (withBranch.length === 1) return withBranch[0];
    if (withBranch.length > 1) candidates = withBranch;
  }
  const domain = emailDomain(row.email);
  const domainId = domain ? ctx.domainCompany.get(domain) : undefined;
  const byDomain = candidates.find((c) => c.id === domainId);
  if (byDomain) return byDomain;
  // Otherwise the company with the most branches is the one actually worked with.
  return [...candidates].sort(
    (a, b) => (ctx.locationsByCompany.get(b.id)?.length ?? 0) - (ctx.locationsByCompany.get(a.id)?.length ?? 0)
  )[0];
}

function resolveRow(row: BidderRow, data: MatchData, ctx: MatchContext): Resolution {
  const companyText = row.company.trim();
  const { base, hint } = splitCompany(companyText);

  // 1. Someone already in the CRM with this exact email: they belong where they already are.
  const emailLower = row.email?.toLowerCase();
  if (emailLower) {
    const known = data.contacts.find((c) => c.email?.toLowerCase() === emailLower);
    const loc = known ? data.locations.find((l) => l.id === known.location_id) : undefined;
    const company = loc?.company_id ? ctx.companyById.get(loc.company_id) : undefined;
    if (known && loc && company) {
      return {
        company,
        locationId: loc.id,
        hint: null,
        reason: `${known.name} is already a contact at ${loc.name}.`,
      };
    }
  }

  // 2. The company name, with an explicit "Company - Branch" split.
  const byName = matchCompanies(base, data.companies);
  if (byName.length > 0) {
    const company = pickCompany(byName, hint, row, data, ctx);
    return { company, locationId: null, hint, reason: null };
  }

  const sTokens = sigTokens(companyText);

  // 3. The whole text names one branch ("Reece Hawthorne" is a branch of "Reece Plumbing"): every
  // word is explained by the company name plus the branch's name/city, with a company word and a
  // branch-only word both present.
  if (sTokens.length >= 2) {
    const hits: { l: LocationRef; company: CompanyRef; score: number }[] = [];
    for (const l of data.locations) {
      const company = l.company_id ? ctx.companyById.get(l.company_id) : undefined;
      if (!company) continue;
      const ct = new Set(tokens(company.name));
      const bt = branchTokenSet(l);
      if (!sTokens.every((t) => ct.has(t) || bt.has(t))) continue;
      if (!sTokens.some((t) => ct.has(t))) continue;
      if (!sTokens.some((t) => bt.has(t) && !ct.has(t))) continue;
      const exact = normalizeCompany(l.name) === normalizeCompany(companyText) ? 10 : 0;
      hits.push({ l, company, score: sTokens.length + exact });
    }
    if (hits.length > 0) {
      const best = Math.max(...hits.map((h) => h.score));
      const top = hits.filter((h) => h.score === best);
      if (top.length === 1) {
        return {
          company: top[0].company,
          locationId: top[0].l.id,
          hint: null,
          reason: `"${companyText}" is the branch ${top[0].l.name} of ${top[0].company.name}.`,
        };
      }
      // Several branches fit (e.g. two in the same city): the company is clear, the branch is not.
      const company = top[0].company;
      if (top.every((h) => h.company.id === company.id)) {
        return {
          company,
          locationId: null,
          hint: remainderWords(companyText, new Set(tokens(company.name))),
          reason: `"${companyText}" fits several ${company.name} branches.`,
        };
      }
    }
  }

  // 4. The sender's email domain belongs to one company ("reece.com" -> Reece Plumbing).
  const domain = emailDomain(row.email);
  const domainId = domain ? ctx.domainCompany.get(domain) : undefined;
  const domainCompany = domainId ? ctx.companyById.get(domainId) : undefined;
  if (domainCompany) {
    return {
      company: domainCompany,
      locationId: null,
      hint: remainderWords(companyText, new Set(tokens(domainCompany.name))),
      reason: `Matched ${domainCompany.name} from the @${domain} email address.`,
    };
  }

  // 5. The company name starts with the same brand word ("Reece Santa Ana" -> Reece Plumbing,
  // branch "Santa Ana"). Skipped when what follows the brand is itself a business word, so
  // "Pace Construction" is not read as a branch of "PACE Supply".
  if (sTokens.length >= 2 && sTokens[0].length >= 4) {
    const rest = sTokens.slice(1).join(" ");
    if (!CONTRACTOR_WORDS.test(rest) && !DISTRIBUTOR_WORDS.test(rest)) {
      const branded = data.companies.filter((c) => tokens(c.name)[0] === sTokens[0]);
      if (branded.length > 0) {
        const company = pickCompany(branded, remainderWords(companyText, new Set([sTokens[0]])), row, data, ctx);
        return {
          company,
          locationId: null,
          hint: remainderWords(companyText, new Set(tokens(company.name))),
          reason: `Read "${companyText}" as a ${company.name} branch.`,
        };
      }
    }
  }

  return NONE;
}

function findExistingContact(
  row: BidderRow,
  contacts: ContactRef[],
  locationId: string | null
): { id: string; name: string } | null {
  const email = row.email?.toLowerCase();
  if (email) {
    const byEmail = contacts.find((c) => c.email?.toLowerCase() === email);
    if (byEmail) return { id: byEmail.id, name: byEmail.name };
  }
  if (locationId) {
    const target = normalizePersonName(row.name);
    const byName = contacts.find((c) => c.location_id === locationId && normalizePersonName(c.name) === target);
    if (byName) return { id: byName.id, name: byName.name };
  }
  return null;
}

export function planBidders(rows: BidderRow[], data: MatchData): BidderPlanItem[] {
  const ctx = buildContext(data);

  return rows.map((row, i) => {
    const internal = isInternalBidder(row);
    const { base } = splitCompany(row.company);
    const resolution = internal ? NONE : resolveRow(row, data, ctx);
    const company = resolution.company;
    const hint = resolution.hint;

    const branches: BranchOption[] = company
      ? (ctx.locationsByCompany.get(company.id) ?? []).map((l) => ({ id: l.id, name: l.name, city: l.city }))
      : [];

    let defaultChoice = "";
    if (internal) {
      defaultChoice = "skip";
    } else if (resolution.locationId) {
      defaultChoice = `loc:${resolution.locationId}`;
    } else if (company) {
      if (hint) {
        const hits = (ctx.locationsByCompany.get(company.id) ?? []).filter((l) => branchMatchesHint(l, hint));
        defaultChoice = hits.length === 1 ? `loc:${hits[0].id}` : hits.length === 0 ? "new-branch" : "";
      } else if (branches.length === 1) {
        defaultChoice = `loc:${branches[0].id}`;
      } else if (branches.length === 0) {
        defaultChoice = "new-branch";
      }
    } else {
      defaultChoice = "new-company";
    }

    const guessedCategory = company
      ? company.category === "distributor"
        ? "distributor"
        : company.category === "contractor"
          ? "contractor"
          : null
      : internal
        ? null
        : guessCategory(base);

    const locId = defaultChoice.startsWith("loc:") ? defaultChoice.slice(4) : null;
    const needsChoice =
      !internal && (defaultChoice === "" || (defaultChoice === "new-company" && guessedCategory === null));

    return {
      key: String(i),
      row,
      internal,
      company: company ? { id: company.id, name: company.name, category: company.category } : null,
      branches,
      branchHint: hint,
      newCompanyName: base,
      guessedCategory,
      existingContact: findExistingContact(row, data.contacts, locId),
      defaultChoice,
      needsChoice,
      matchReason: resolution.reason,
    };
  });
}
