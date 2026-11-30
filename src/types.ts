export type RunMode = "dry-run" | "apply";

export type ContactRecord = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  additionalEmails: string[];
  phone: string | null;
  mobilePhone: string | null;
  jobTitle: string | null;
  companyName: string | null;
  companyDomain: string | null;
  website: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  updatedAt: string | null;
};

export type CompanyRecord = {
  id: string;
  name: string | null;
  domain: string | null;
  phone: string | null;
  website: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  updatedAt: string | null;
};

export type NormalizedContact = {
  id: string;
  source: ContactRecord;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  matchName: string | null;
  emails: string[];
  emailKeys: string[];
  primaryEmail: string | null;
  phone: string | null;
  mobilePhone: string | null;
  phones: string[];
  jobTitle: string | null;
  companyName: string | null;
  companyDomain: string | null;
  city: string | null;
  stateCode: string | null;
  stateName: string | null;
  countryCode: string | null;
  countryName: string | null;
  updatedAt: string | null;
};

export type NormalizedCompany = {
  id: string;
  source: CompanyRecord;
  name: string | null;
  matchName: string | null;
  domain: string | null;
  phone: string | null;
  city: string | null;
  stateCode: string | null;
  stateName: string | null;
  countryCode: string | null;
  countryName: string | null;
  updatedAt: string | null;
};

export type FieldChange = {
  field: string;
  from: string | null;
  to: string | null;
};

export type PairSignals = {
  name: number;
  email: number;
  domain: number;
  phone: number;
};

export type DuplicatePair = {
  objectType: "contact" | "company";
  a: string;
  b: string;
  confidence: number;
  reasons: string[];
  signals: PairSignals;
};

export type MergeProposal = {
  objectType: "contact" | "company";
  survivorId: string;
  duplicateIds: string[];
  propertyChanges: FieldChange[];
  merges: Array<{
    duplicateId: string;
    confidence: number;
    reasons: string[];
    contributedChanges: FieldChange[];
  }>;
};
