import type { CompanyRecord, ContactRecord, FieldChange, NormalizedCompany, NormalizedContact } from "../types.js";
import { blankToNull } from "../text.js";
import { normalizeCompanyName } from "./company-name.js";
import { firstCompanyDomain } from "./domain.js";
import { isFreemailDomain, normalizeEmailList } from "./email.js";
import { normalizeLocation } from "./location.js";
import { normalizePersonName } from "./name.js";
import { normalizePhone, toCountryCode } from "./phone.js";
import { normalizeJobTitle } from "./title.js";

export type NormalizeOptions = {
  defaultCountry: string;
};

function changed(field: string, from: string | null, to: string | null): FieldChange | null {
  const left = blankToNull(from);
  const right = blankToNull(to);
  if (left === right) return null;
  if (right === null) return null;
  return { field, from: left, to: right };
}

function pushChange(changes: FieldChange[], change: FieldChange | null): void {
  if (change) changes.push(change);
}

export function normalizeContact(record: ContactRecord, options: NormalizeOptions): NormalizedContact {
  const location = normalizeLocation({
    city: record.city,
    state: record.state,
    country: record.country,
  });
  const countryForPhone = toCountryCode(location.countryCode) ?? toCountryCode(options.defaultCountry);
  const name = normalizePersonName(record.firstName, record.lastName);
  const emailList = normalizeEmailList([record.email, ...record.additionalEmails]);
  const phone = normalizePhone(record.phone, countryForPhone);
  const mobilePhone = normalizePhone(record.mobilePhone, countryForPhone);
  const phones = phone === mobilePhone ? [phone].filter((value): value is string => value !== null) : [phone, mobilePhone].filter((value): value is string => value !== null);
  const emailDomains = emailList.emails
    .map((email) => email.slice(email.lastIndexOf("@") + 1))
    .filter((domain) => !isFreemailDomain(domain));
  const companyDomain = firstCompanyDomain([record.companyDomain, record.website, ...emailDomains]);
  const companyName = normalizeCompanyName(record.companyName);

  return {
    id: record.id,
    source: record,
    firstName: name.firstName,
    lastName: name.lastName,
    fullName: name.fullName,
    matchName: name.matchName,
    emails: emailList.emails,
    emailKeys: emailList.keys,
    primaryEmail: emailList.emails[0] ?? null,
    phone,
    mobilePhone,
    phones,
    jobTitle: normalizeJobTitle(record.jobTitle),
    companyName: companyName.name,
    companyDomain,
    city: location.city,
    stateCode: location.stateCode,
    stateName: location.stateName,
    countryCode: location.countryCode,
    countryName: location.countryName,
    updatedAt: record.updatedAt,
  };
}

export function normalizeCompany(record: CompanyRecord, options: NormalizeOptions): NormalizedCompany {
  const location = normalizeLocation({
    city: record.city,
    state: record.state,
    country: record.country,
  });
  const countryForPhone = toCountryCode(location.countryCode) ?? toCountryCode(options.defaultCountry);
  const name = normalizeCompanyName(record.name);
  return {
    id: record.id,
    source: record,
    name: name.name,
    matchName: name.matchName,
    domain: firstCompanyDomain([record.domain, record.website]),
    phone: normalizePhone(record.phone, countryForPhone),
    city: location.city,
    stateCode: location.stateCode,
    stateName: location.stateName,
    countryCode: location.countryCode,
    countryName: location.countryName,
    updatedAt: record.updatedAt,
  };
}

export function contactNormalizedPropertyValues(record: NormalizedContact): Record<string, string | null> {
  return {
    firstname: record.firstName,
    lastname: record.lastName,
    email: record.primaryEmail,
    phone: record.phone,
    mobilephone: record.mobilePhone,
    jobtitle: record.jobTitle,
    company: record.companyName,
    city: record.city,
    state: record.stateCode ?? record.stateName,
    country: record.countryCode ?? record.countryName,
  };
}

export function contactSourcePropertyValues(record: ContactRecord): Record<string, string | null> {
  return {
    firstname: record.firstName,
    lastname: record.lastName,
    email: record.email,
    phone: record.phone,
    mobilephone: record.mobilePhone,
    jobtitle: record.jobTitle,
    company: record.companyName,
    city: record.city,
    state: record.state,
    country: record.country,
  };
}

export function companyNormalizedPropertyValues(record: NormalizedCompany): Record<string, string | null> {
  return {
    name: record.name,
    domain: record.domain,
    phone: record.phone,
    city: record.city,
    state: record.stateCode ?? record.stateName,
    country: record.countryCode ?? record.countryName,
  };
}

export function companySourcePropertyValues(record: CompanyRecord): Record<string, string | null> {
  return {
    name: record.name,
    domain: record.domain,
    phone: record.phone,
    city: record.city,
    state: record.state,
    country: record.country,
  };
}

export function diffProperties(
  from: Record<string, string | null>,
  to: Record<string, string | null>,
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const field of Object.keys(to)) {
    pushChange(changes, changed(field, from[field] ?? null, to[field] ?? null));
  }
  return changes;
}

export function contactNormalizationChanges(record: NormalizedContact): FieldChange[] {
  return diffProperties(contactSourcePropertyValues(record.source), contactNormalizedPropertyValues(record));
}

export function companyNormalizationChanges(record: NormalizedCompany): FieldChange[] {
  return diffProperties(companySourcePropertyValues(record.source), companyNormalizedPropertyValues(record));
}

export function fillEmptyProperties(
  base: Record<string, string | null>,
  incoming: Record<string, string | null>,
): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const [field, value] of Object.entries(incoming)) {
    if (blankToNull(base[field] ?? null)) continue;
    pushChange(changes, changed(field, null, value));
  }
  return changes;
}

export function applyFieldChanges(
  base: Record<string, string | null>,
  changes: FieldChange[],
): Record<string, string | null> {
  const next = { ...base };
  for (const change of changes) {
    next[change.field] = change.to;
  }
  return next;
}

export function changesToProperties(changes: FieldChange[]): Record<string, string> {
  const properties: Record<string, string> = {};
  for (const change of changes) {
    if (change.to) properties[change.field] = change.to;
  }
  return properties;
}
