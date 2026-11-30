import type { CompanyRecord, ContactRecord } from "../types.js";
import { blankToNull } from "../text.js";

type HubSpotObject = {
  id?: string | number;
  updatedAt?: string;
  properties?: Record<string, string | null | undefined>;
};

function property(object: HubSpotObject, key: string): string | null {
  return blankToNull(object.properties?.[key] ?? null);
}

function additionalEmails(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(/[;,]/)
    .map((item) => blankToNull(item))
    .filter((item): item is string => item !== null);
}

export function mapContact(object: HubSpotObject): ContactRecord {
  const id = object.id == null ? "" : String(object.id);
  if (!id) throw new Error("HubSpot contact is missing an id");
  return {
    id,
    firstName: property(object, "firstname"),
    lastName: property(object, "lastname"),
    email: property(object, "email"),
    additionalEmails: additionalEmails(property(object, "hs_additional_emails")),
    phone: property(object, "phone"),
    mobilePhone: property(object, "mobilephone"),
    jobTitle: property(object, "jobtitle"),
    companyName: property(object, "company"),
    companyDomain: null,
    website: property(object, "website"),
    city: property(object, "city"),
    state: property(object, "state"),
    country: property(object, "country"),
    updatedAt: object.updatedAt ?? null,
  };
}

export function mapCompany(object: HubSpotObject): CompanyRecord {
  const id = object.id == null ? "" : String(object.id);
  if (!id) throw new Error("HubSpot company is missing an id");
  return {
    id,
    name: property(object, "name"),
    domain: property(object, "domain"),
    phone: property(object, "phone"),
    website: property(object, "website"),
    city: property(object, "city"),
    state: property(object, "state"),
    country: property(object, "country"),
    updatedAt: object.updatedAt ?? null,
  };
}
