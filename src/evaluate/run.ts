import type { AppConfig } from "../config.js";
import { defaultConfig } from "../config.js";
import { findCompanyDuplicates, findContactDuplicates } from "../dedupe/find.js";
import { normalizeCompany, normalizeContact } from "../normalize/record.js";
import { formatMetricsLine, measurePairs } from "./metrics.js";
import type { PairMetrics } from "./metrics.js";
import type { LabeledDataset } from "./dataset.js";

export type EvaluationReport = {
  contacts: PairMetrics;
  companies: PairMetrics;
  overall: PairMetrics;
  lines: string[];
  threshold: number;
  contactRecords: number;
  companyRecords: number;
};

export function evaluateLabeledDataset(dataset: LabeledDataset, config: AppConfig = defaultConfig()): EvaluationReport {
  const contacts = dataset.contacts.map((record) => normalizeContact(record, config.normalization));
  const companies = dataset.companies.map((record) => normalizeCompany(record, config.normalization));
  const contactPairs = findContactDuplicates(contacts, config.dedupe.threshold);
  const companyPairs = findCompanyDuplicates(companies, config.dedupe.threshold);
  const contactsMetrics = measurePairs(contactPairs, dataset.duplicatePairs.contacts);
  const companiesMetrics = measurePairs(companyPairs, dataset.duplicatePairs.companies);
  const overall = measurePairs(
    [
      ...contactPairs.map((pair) => ({ a: `contact:${pair.a}`, b: `contact:${pair.b}` })),
      ...companyPairs.map((pair) => ({ a: `company:${pair.a}`, b: `company:${pair.b}` })),
    ],
    [
      ...dataset.duplicatePairs.contacts.map(([left, right]) => [`contact:${left}`, `contact:${right}`] as [string, string]),
      ...dataset.duplicatePairs.companies.map(([left, right]) => [`company:${left}`, `company:${right}`] as [string, string]),
    ],
  );
  const lines = [
    formatMetricsLine("contacts", contactsMetrics),
    formatMetricsLine("companies", companiesMetrics),
    formatMetricsLine("overall", overall),
  ];
  return {
    contacts: contactsMetrics,
    companies: companiesMetrics,
    overall,
    lines,
    threshold: config.dedupe.threshold,
    contactRecords: contacts.length,
    companyRecords: companies.length,
  };
}
