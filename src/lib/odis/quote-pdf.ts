// Shape of what we keep from an ODIS quote PDF ("QUOTATION" page). Products are deliberately
// ignored: only the project, where it is, the price, and who the bidder is.

export interface OdisQuote {
  projectName: string;
  city: string;
  state: string;
  // "Total Price" from the quote summary (not the contractor price, not the down payment).
  totalPrice: number | null;
  quoteNumber: string;
  version: string;
  quoteDate: string; // as printed, e.g. 12/2/2026
  bidderCompany: string;
  bidderName: string;
  bidderPhone: string;
  bidderEmail: string;
}

const STATE_ABBR: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID",
  illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
  "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
  tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

export function stateAbbreviation(state: string): string {
  const t = state.trim();
  return STATE_ABBR[t.toLowerCase()] ?? t;
}

// "Ojai" + "California" -> "Ojai, CA". Either part may be blank.
export function formatQuoteAddress(city: string, state: string): string {
  return [city.trim(), stateAbbreviation(state)].filter(Boolean).join(", ");
}

// ODIS prints the bidder's company in capitals sometimes; emails are always lower-cased in the CRM.
export function cleanQuote(raw: OdisQuote): OdisQuote {
  return {
    ...raw,
    projectName: raw.projectName.trim(),
    city: raw.city.trim(),
    state: raw.state.trim(),
    quoteNumber: raw.quoteNumber.trim(),
    version: raw.version.trim(),
    quoteDate: raw.quoteDate.trim(),
    bidderCompany: raw.bidderCompany.trim(),
    bidderName: raw.bidderName.trim(),
    bidderPhone: raw.bidderPhone.trim(),
    bidderEmail: raw.bidderEmail.trim().toLowerCase(),
  };
}

export function quoteLabel(q: Pick<OdisQuote, "quoteNumber" | "version" | "quoteDate">): string | null {
  if (!q.quoteNumber) return null;
  const v = q.version ? ` v${q.version}` : "";
  const d = q.quoteDate ? ` (${q.quoteDate})` : "";
  return `ODIS quote #${q.quoteNumber}${v}${d}`;
}
