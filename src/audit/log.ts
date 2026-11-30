import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FieldChange, RunMode } from "../types.js";

export type AuditAction =
  | "normalize"
  | "properties_proposed"
  | "properties_applied"
  | "properties_failed"
  | "merge_proposed"
  | "merge_applied"
  | "merge_failed";

export type AuditStatus = "recorded" | "proposed" | "applied" | "failed";

export type AuditEvent = {
  runId: string;
  timestamp: string;
  action: AuditAction;
  mode: RunMode;
  objectType: "contact" | "company";
  status: AuditStatus;
  recordId: string;
  survivorId: string | null;
  duplicateId: string | null;
  confidence: number | null;
  reasons: string[];
  changes: FieldChange[];
  message: string | null;
};

export type AuditLog = {
  runId: string;
  jsonlPath: string;
  csvPath: string;
  events: AuditEvent[];
  write(event: Omit<AuditEvent, "runId" | "timestamp"> & { timestamp?: string }): AuditEvent;
  close(): void;
};

const CSV_HEADER = [
  "run_id",
  "timestamp",
  "action",
  "mode",
  "object_type",
  "status",
  "record_id",
  "survivor_id",
  "duplicate_id",
  "confidence",
  "reasons",
  "changes",
  "message",
];

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function formatChanges(changes: FieldChange[]): string {
  return changes
    .map((change) => `${change.field}: ${change.from ?? ""} -> ${change.to ?? ""}`)
    .join("; ");
}

function eventToCsv(event: AuditEvent): string {
  const cells = [
    event.runId,
    event.timestamp,
    event.action,
    event.mode,
    event.objectType,
    event.status,
    event.recordId,
    event.survivorId ?? "",
    event.duplicateId ?? "",
    event.confidence === null ? "" : event.confidence.toFixed(4),
    event.reasons.join("|"),
    formatChanges(event.changes),
    event.message ?? "",
  ];
  return cells.map(csvEscape).join(",");
}

export function createAuditLog(options: {
  directory: string;
  runId?: string;
  now?: () => Date;
}): AuditLog {
  const directory = resolve(options.directory);
  mkdirSync(directory, { recursive: true });
  const runId = options.runId ?? `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID().slice(0, 8)}`;
  const jsonlPath = resolve(directory, `${runId}.jsonl`);
  const csvPath = resolve(directory, `${runId}.csv`);
  const now = options.now ?? (() => new Date());
  const events: AuditEvent[] = [];
  writeFileSync(jsonlPath, "");

  function writeCsv(): void {
    const lines = [CSV_HEADER.join(","), ...events.map(eventToCsv)];
    writeFileSync(csvPath, `${lines.join("\n")}\n`);
  }

  return {
    runId,
    jsonlPath,
    csvPath,
    events,
    write(partial) {
      const event: AuditEvent = {
        runId,
        timestamp: partial.timestamp ?? now().toISOString(),
        action: partial.action,
        mode: partial.mode,
        objectType: partial.objectType,
        status: partial.status,
        recordId: partial.recordId,
        survivorId: partial.survivorId,
        duplicateId: partial.duplicateId,
        confidence: partial.confidence,
        reasons: partial.reasons,
        changes: partial.changes,
        message: partial.message,
      };
      events.push(event);
      appendFileSync(jsonlPath, `${JSON.stringify(event)}\n`);
      return event;
    },
    close() {
      writeCsv();
    },
  };
}
