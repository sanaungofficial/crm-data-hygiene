import { readJsonFile, parseCompany, parseContact } from "../io/records.js";
import { labeledDatasetPath } from "../paths.js";
import type { CompanyRecord, ContactRecord } from "../types.js";
import { pairKey } from "../text.js";

export type LabeledDataset = {
  description: string;
  contacts: ContactRecord[];
  companies: CompanyRecord[];
  duplicatePairs: {
    contacts: Array<[string, string]>;
    companies: Array<[string, string]>;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePairs(value: unknown, ids: Set<string>, label: string): Array<[string, string]> {
  if (!Array.isArray(value)) throw new Error(`${label} pairs must be an array`);
  const pairs: Array<[string, string]> = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) {
      throw new Error(`${label} pairs must be two-id arrays`);
    }
    const left = entry[0];
    const right = entry[1];
    if (typeof left !== "string" || typeof right !== "string") {
      throw new Error(`${label} pair ids must be strings`);
    }
    if (!ids.has(left) || !ids.has(right)) {
      throw new Error(`${label} pair references an unknown id: ${left}, ${right}`);
    }
    if (left === right) throw new Error(`${label} pair repeats ${left}`);
    const key = pairKey(left, right);
    if (seen.has(key)) throw new Error(`${label} pair is repeated: ${key}`);
    seen.add(key);
    pairs.push([left, right]);
  }
  return pairs;
}

export function parseLabeledDataset(value: unknown): LabeledDataset {
  if (!isRecord(value)) throw new Error("Labeled dataset must be a JSON object");
  if (!Array.isArray(value.contacts) || !Array.isArray(value.companies)) {
    throw new Error("Labeled dataset must include contacts and companies arrays");
  }
  const contacts = value.contacts.map((row, index) => parseContact(row, `Labeled contact ${index + 1}`));
  const companies = value.companies.map((row, index) => parseCompany(row, `Labeled company ${index + 1}`));
  const contactIds = new Set(contacts.map((contact) => contact.id));
  const companyIds = new Set(companies.map((company) => company.id));
  if (contactIds.size !== contacts.length) throw new Error("Labeled contacts contain a repeated id");
  if (companyIds.size !== companies.length) throw new Error("Labeled companies contain a repeated id");
  if (!isRecord(value.duplicatePairs)) throw new Error("Labeled dataset must include duplicatePairs");
  const description = typeof value.description === "string" ? value.description : "";
  return {
    description,
    contacts,
    companies,
    duplicatePairs: {
      contacts: parsePairs(value.duplicatePairs.contacts, contactIds, "Contact"),
      companies: parsePairs(value.duplicatePairs.companies, companyIds, "Company"),
    },
  };
}

export function loadLabeledDataset(path = labeledDatasetPath()): LabeledDataset {
  return parseLabeledDataset(readJsonFile(path));
}
