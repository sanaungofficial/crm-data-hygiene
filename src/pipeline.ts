import type { AuditLog } from "./audit/log.js";
import type { AppConfig } from "./config.js";
import { findCompanyDuplicates, findContactDuplicates } from "./dedupe/find.js";
import type { HubSpotClient } from "./hubspot/client.js";
import { applyProposals } from "./merge/apply.js";
import { proposeCompanyMerges, proposeContactMerges } from "./merge/propose.js";
import { companyNormalizationChanges, contactNormalizationChanges, normalizeCompany, normalizeContact } from "./normalize/record.js";
import type { CompanyRecord, ContactRecord, DuplicatePair, MergeProposal, NormalizedCompany, NormalizedContact, RunMode } from "./types.js";

export type PipelineResult = {
  contacts: NormalizedContact[];
  companies: NormalizedCompany[];
  contactPairs: DuplicatePair[];
  companyPairs: DuplicatePair[];
  proposals: MergeProposal[];
  applied: number;
  failed: number;
};

export async function runPipeline(options: {
  contacts: ContactRecord[];
  companies: CompanyRecord[];
  config: AppConfig;
  mode: RunMode;
  audit: AuditLog;
  client?: HubSpotClient;
}): Promise<PipelineResult> {
  const { config, mode, audit } = options;
  if (mode === "apply" && !options.client) {
    throw new Error("Apply mode requires a HubSpot client");
  }

  const contacts = options.contacts
    .map((record) => normalizeContact(record, config.normalization))
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  const companies = options.companies
    .map((record) => normalizeCompany(record, config.normalization))
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));

  const contactPairs = findContactDuplicates(contacts, config.dedupe.threshold);
  const companyPairs = findCompanyDuplicates(companies, config.dedupe.threshold);
  const proposals = [
    ...proposeContactMerges(contacts, contactPairs),
    ...proposeCompanyMerges(companies, companyPairs),
  ];
  const clustered = new Set<string>();
  for (const proposal of proposals) {
    clustered.add(`${proposal.objectType}:${proposal.survivorId}`);
    for (const duplicateId of proposal.duplicateIds) clustered.add(`${proposal.objectType}:${duplicateId}`);
  }

  for (const contact of contacts) {
    if (clustered.has(`contact:${contact.id}`)) continue;
    const changes = contactNormalizationChanges(contact);
    if (changes.length === 0) continue;
    audit.write({
      action: "normalize",
      mode,
      objectType: "contact",
      status: "recorded",
      recordId: contact.id,
      survivorId: null,
      duplicateId: null,
      confidence: null,
      reasons: [],
      changes,
      message: "Calculated correction. HubSpot is updated only for a merge survivor.",
    });
  }
  for (const company of companies) {
    if (clustered.has(`company:${company.id}`)) continue;
    const changes = companyNormalizationChanges(company);
    if (changes.length === 0) continue;
    audit.write({
      action: "normalize",
      mode,
      objectType: "company",
      status: "recorded",
      recordId: company.id,
      survivorId: null,
      duplicateId: null,
      confidence: null,
      reasons: [],
      changes,
      message: "Calculated correction. HubSpot is updated only for a merge survivor.",
    });
  }

  const applyResult = await applyProposals({
    proposals,
    mode,
    audit,
    ...(options.client ? { client: options.client } : {}),
  });

  return {
    contacts,
    companies,
    contactPairs,
    companyPairs,
    proposals,
    applied: applyResult.applied,
    failed: applyResult.failed,
  };
}
