import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { CompanyRecord, ContactRecord } from "../types.js";
import { blankToNull } from "../text.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return blankToNull(value);
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(optionalString).filter((item): item is string => item !== null);
}

function requireId(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} is missing an id`);
  }
  return value.trim();
}

export function parseContact(value: unknown, label = "Contact"): ContactRecord {
  if (!isRecord(value)) throw new Error(`${label} must be an object`);
  return {
    id: requireId(value.id, label),
    firstName: optionalString(value.firstName),
    lastName: optionalString(value.lastName),
    email: optionalString(value.email),
    additionalEmails: stringList(value.additionalEmails),
    phone: optionalString(value.phone),
    mobilePhone: optionalString(value.mobilePhone),
    jobTitle: optionalString(value.jobTitle),
    companyName: optionalString(value.companyName),
    companyDomain: optionalString(value.companyDomain),
    website: optionalString(value.website),
    city: optionalString(value.city),
    state: optionalString(value.state),
    country: optionalString(value.country),
    updatedAt: optionalString(value.updatedAt),
  };
}

export function parseCompany(value: unknown, label = "Company"): CompanyRecord {
  if (!isRecord(value)) throw new Error(`${label} must be an object`);
  return {
    id: requireId(value.id, label),
    name: optionalString(value.name),
    domain: optionalString(value.domain),
    phone: optionalString(value.phone),
    website: optionalString(value.website),
    city: optionalString(value.city),
    state: optionalString(value.state),
    country: optionalString(value.country),
    updatedAt: optionalString(value.updatedAt),
  };
}

export function readJsonFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read ${path}: ${message}`);
  }
}

export function readContactFile(path: string): ContactRecord[] {
  const parsed = readJsonFile(path);
  const rows = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.contacts) ? parsed.contacts : null;
  if (!rows) throw new Error(`${path} must be a JSON array of contacts or an object with a contacts array`);
  const contacts = rows.map((row, index) => parseContact(row, `Contact ${index + 1} in ${path}`));
  assertUniqueIds(contacts.map((contact) => contact.id), path);
  return contacts;
}

export function readCompanyFile(path: string): CompanyRecord[] {
  const parsed = readJsonFile(path);
  const rows = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.companies) ? parsed.companies : null;
  if (!rows) throw new Error(`${path} must be a JSON array of companies or an object with a companies array`);
  const companies = rows.map((row, index) => parseCompany(row, `Company ${index + 1} in ${path}`));
  assertUniqueIds(companies.map((company) => company.id), path);
  return companies;
}

function assertUniqueIds(ids: string[], path: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`Duplicate record id ${id} in ${path}`);
    seen.add(id);
  }
}

export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
