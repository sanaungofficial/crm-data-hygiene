import type { AuditLog } from "../audit/log.js";
import { changesToProperties } from "../normalize/record.js";
import type { HubSpotClient } from "../hubspot/client.js";
import type { MergeProposal, RunMode } from "../types.js";

export type ApplyResult = {
  applied: number;
  failed: number;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function applyProposals(options: {
  proposals: MergeProposal[];
  mode: RunMode;
  client?: HubSpotClient;
  audit: AuditLog;
}): Promise<ApplyResult> {
  const { proposals, mode, client, audit } = options;
  let applied = 0;
  let failed = 0;

  for (const proposal of proposals) {
    if (mode === "dry-run") {
      audit.write({
        action: "properties_proposed",
        mode,
        objectType: proposal.objectType,
        status: "proposed",
        recordId: proposal.survivorId,
        survivorId: proposal.survivorId,
        duplicateId: null,
        confidence: null,
        reasons: [],
        changes: proposal.propertyChanges,
        message: "Survivor property patch held in dry-run",
      });
      for (const merge of proposal.merges) {
        audit.write({
          action: "merge_proposed",
          mode,
          objectType: proposal.objectType,
          status: "proposed",
          recordId: merge.duplicateId,
          survivorId: proposal.survivorId,
          duplicateId: merge.duplicateId,
          confidence: merge.confidence,
          reasons: merge.reasons,
          changes: merge.contributedChanges,
          message: "Merge held in dry-run",
        });
      }
      continue;
    }

    if (!client) throw new Error("Apply mode requires a HubSpot client");
    const properties = changesToProperties(proposal.propertyChanges);
    try {
      if (proposal.objectType === "contact") await client.updateContact(proposal.survivorId, properties);
      else await client.updateCompany(proposal.survivorId, properties);
      audit.write({
        action: "properties_applied",
        mode,
        objectType: proposal.objectType,
        status: "applied",
        recordId: proposal.survivorId,
        survivorId: proposal.survivorId,
        duplicateId: null,
        confidence: null,
        reasons: [],
        changes: proposal.propertyChanges,
        message: null,
      });
    } catch (error) {
      failed += proposal.merges.length;
      const message = errorMessage(error);
      audit.write({
        action: "properties_failed",
        mode,
        objectType: proposal.objectType,
        status: "failed",
        recordId: proposal.survivorId,
        survivorId: proposal.survivorId,
        duplicateId: null,
        confidence: null,
        reasons: [],
        changes: proposal.propertyChanges,
        message,
      });
      for (const merge of proposal.merges) {
        audit.write({
          action: "merge_failed",
          mode,
          objectType: proposal.objectType,
          status: "failed",
          recordId: merge.duplicateId,
          survivorId: proposal.survivorId,
          duplicateId: merge.duplicateId,
          confidence: merge.confidence,
          reasons: merge.reasons,
          changes: merge.contributedChanges,
          message: `Skipped because the survivor update failed: ${message}`,
        });
      }
      continue;
    }

    for (const merge of proposal.merges) {
      try {
        if (proposal.objectType === "contact") await client.mergeContacts(proposal.survivorId, merge.duplicateId);
        else await client.mergeCompanies(proposal.survivorId, merge.duplicateId);
        applied += 1;
        audit.write({
          action: "merge_applied",
          mode,
          objectType: proposal.objectType,
          status: "applied",
          recordId: merge.duplicateId,
          survivorId: proposal.survivorId,
          duplicateId: merge.duplicateId,
          confidence: merge.confidence,
          reasons: merge.reasons,
          changes: merge.contributedChanges,
          message: null,
        });
      } catch (error) {
        failed += 1;
        audit.write({
          action: "merge_failed",
          mode,
          objectType: proposal.objectType,
          status: "failed",
          recordId: merge.duplicateId,
          survivorId: proposal.survivorId,
          duplicateId: merge.duplicateId,
          confidence: merge.confidence,
          reasons: merge.reasons,
          changes: merge.contributedChanges,
          message: errorMessage(error),
        });
      }
    }
  }

  return { applied, failed };
}
