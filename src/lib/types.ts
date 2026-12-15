export type CompanyCategory = "distributor" | "civil_engineering" | "landscape_architecture" | "contractor";
export type DistributorType = "waterworks" | "plumbing" | "both";
export type TerritoryRegion = "socal" | "vegas" | "norcal" | "northern_nevada" | "hawaii";
export type LocationStatus = "prospect" | "active" | "inactive";
export type OpportunityKind = "quote" | "spec";
export type OpportunityStage = "quoted" | "negotiating" | "won" | "lost";
export type PlannedVisitStatus = "planned" | "completed" | "skipped";
export type ProjectStage = "quoted" | "won" | "lost";
export type ActivityType = "visit" | "call" | "email";

export interface Company {
  id: string;
  rep_id: string;
  name: string;
  category: CompanyCategory;
  website: string | null;
  notes: string | null;
  created_at: string;
}

export interface Location {
  id: string;
  rep_id: string;
  company_id: string | null;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
  distributor_type: DistributorType | null;
  territory_region: TerritoryRegion;
  status: LocationStatus;
  lunch_learn_completed_at: string | null;
  lunch_learn_scheduled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  rep_id: string;
  location_id: string;
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
}

export interface VisitNote {
  id: string;
  rep_id: string;
  location_id: string;
  contact_id: string | null;
  activity_type: ActivityType;
  opportunity_id: string | null;
  visit_date: string;
  notes: string;
  follow_up_date: string | null;
  created_at: string;
}

export interface Opportunity {
  id: string;
  rep_id: string;
  location_id: string;
  contact_id: string | null;
  project_id: string | null;
  kind: OpportunityKind;
  title: string;
  product_line: string | null;
  amount: number | null;
  stage: OpportunityStage;
  quote_date: string;
  close_date: string | null;
  notes: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  rep_id: string;
  name: string;
  notes: string | null;
  address: string | null;
  stage: ProjectStage;
  specifying_company_id: string | null;
  winning_opportunity_id: string | null;
  won_at: string | null;
  odis_id: string | null;
  odis_status: string | null;
  odis_price: number | null;
  odis_follow_up_date: string | null;
  final_stage: boolean;
  created_at: string;
}

export interface ProjectListItem extends Project {
  specifying_company: Pick<Company, "id" | "name"> | null;
  quote_count: number;
  quotes: ProjectQuote[];
}

export interface ProjectQuote extends Opportunity {
  contacts: Pick<Contact, "id" | "name"> | null;
  locations:
    | (Pick<Location, "id" | "name" | "city"> & {
        companies: Pick<Company, "id" | "name"> | null;
      })
    | null;
}

export interface ProjectDetail extends Project {
  specifying_company: Pick<Company, "id" | "name" | "category"> | null;
  quotes: ProjectQuote[];
}

export interface WonProjectSummary {
  id: string;
  name: string;
  created_at: string;
  amount: number | null;
  winner_company_id: string | null;
  winner_company_name: string | null;
  winner_company_category: CompanyCategory | null;
  winner_contact_id: string | null;
  winner_contact_name: string | null;
  winner_location_id: string | null;
  winner_location_name: string | null;
  winner_location_city: string | null;
  winner_location_state: string | null;
}

export interface DistributorPerformance {
  company_id: string;
  company_name: string;
  quote_count: number;
  wins_count: number;
  won_value: number;
}

export interface DistributorRepPerformance {
  contact_id: string;
  contact_name: string;
  company_name: string | null;
  wins_count: number;
  won_value: number;
}

export interface PlannedVisit {
  id: string;
  rep_id: string;
  location_id: string;
  planned_date: string;
  status: PlannedVisitStatus;
  position: number;
  notes: string | null;
  created_at: string;
}

export interface PlannedVisitWithLocation extends PlannedVisit {
  locations:
    | (Pick<Location, "id" | "name" | "city" | "state" | "territory_region"> & {
        companies: Pick<Company, "id" | "name" | "category"> | null;
      })
    | null;
}

export interface Task {
  id: string;
  rep_id: string;
  title: string;
  due_date: string | null;
  location_id: string | null;
  completed_at: string | null;
  created_at: string;
  // Filled in for quote-request tasks created by the Outlook scan.
  requester_name: string | null;
  requester_email: string | null;
  requester_phone: string | null;
  requester_company: string | null;
  project_name: string | null;
  email_link: string | null;
  contact_id: string | null;
  project_id: string | null;
}

export interface TaskWithLocation extends Task {
  locations: Pick<Location, "id" | "name" | "city"> | null;
  contacts: Pick<Contact, "id" | "name" | "phone" | "email"> | null;
}

export interface CompanyRollup {
  company_id: string;
  rep_id: string;
  location_count: number;
  active_location_count: number;
  contact_count: number;
  open_value: number;
  won_value: number;
  last_visit_date: string | null;
}

export interface LocationWithCompany extends Location {
  companies: Pick<Company, "id" | "name" | "category"> | null;
}

// Cross-rep, design-firm-only visibility (civil_engineering / landscape_architecture)
// backed by SECURITY DEFINER RPCs -- see migration 0014. Deliberately NOT extending
// Company/Location since these rows carry a rep_id/rep_email that isn't on those types
// and are read-only (no id-based edit path back into another rep's row).
export interface DesignFirmAcrossReps {
  companyId: string;
  companyName: string;
  category: CompanyCategory;
  repId: string;
  repEmail: string;
  locationCount: number;
  contactCount: number;
  lastVisitDate: string | null;
  lunchLearnCompletedAt: string | null;
}

export interface CrossRepContact {
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
}

export interface CrossRepLocation {
  locationId: string;
  locationName: string;
  address: string | null;
  city: string | null;
  state: string | null;
  status: LocationStatus;
  lunchLearnScheduledAt: string | null;
  lunchLearnCompletedAt: string | null;
  repId: string;
  repEmail: string;
  lastVisitDate: string | null;
  contacts: CrossRepContact[];
}
