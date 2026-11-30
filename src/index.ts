export { createAuditLog, formatChanges } from "./audit/log.js";
export type { AuditEvent, AuditLog } from "./audit/log.js";
export { main } from "./cli.js";
export { accessToken, defaultConfig, loadConfig, parseConfig } from "./config.js";
export type { AppConfig } from "./config.js";
export { findCompanyDuplicates, findContactDuplicates } from "./dedupe/find.js";
export {
  COMPANY_PHONE_CONFIDENCE,
  CONTACT_WEIGHTS,
  DEFAULT_THRESHOLD,
  EXACT_COMPANY_DOMAIN_CONFIDENCE,
  EXACT_EMAIL_CONFIDENCE,
  EXACT_NAME_AND_DOMAIN_CONFIDENCE,
  EXACT_PHONE_CONFIDENCE,
  NEAR_COMPANY_DOMAIN_CONFIDENCE,
  scoreCompanyPair,
  scoreContactPair,
} from "./dedupe/score.js";
export { jaroWinkler, levenshtein, soundex } from "./dedupe/string-metrics.js";
export { loadLabeledDataset, parseLabeledDataset } from "./evaluate/dataset.js";
export type { LabeledDataset } from "./evaluate/dataset.js";
export { formatMetricsLine, measurePairs } from "./evaluate/metrics.js";
export type { PairMetrics } from "./evaluate/metrics.js";
export { evaluateLabeledDataset } from "./evaluate/run.js";
export type { EvaluationReport } from "./evaluate/run.js";
export { HubSpotApiError, createHubSpotClient } from "./hubspot/client.js";
export type { HubSpotClient } from "./hubspot/client.js";
export { applyProposals } from "./merge/apply.js";
export { proposeCompanyMerges, proposeContactMerges } from "./merge/propose.js";
export { normalizeCompany, normalizeContact } from "./normalize/record.js";
export { labeledDatasetPath, packageRoot } from "./paths.js";
export { runPipeline } from "./pipeline.js";
export type { PipelineResult } from "./pipeline.js";
export type {
  CompanyRecord,
  ContactRecord,
  DuplicatePair,
  FieldChange,
  MergeProposal,
  NormalizedCompany,
  NormalizedContact,
  RunMode,
} from "./types.js";
