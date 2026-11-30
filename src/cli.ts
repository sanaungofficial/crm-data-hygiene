#!/usr/bin/env node

import { accessToken, loadConfig } from "./config.js";
import type { AppConfig } from "./config.js";
import { createAuditLog } from "./audit/log.js";
import { loadLabeledDataset } from "./evaluate/dataset.js";
import { evaluateLabeledDataset } from "./evaluate/run.js";
import { createHubSpotClient } from "./hubspot/client.js";
import { readCompanyFile, readContactFile, writeJson } from "./io/records.js";
import { companyNormalizationChanges, contactNormalizationChanges, normalizeCompany, normalizeContact } from "./normalize/record.js";
import { labeledDatasetPath } from "./paths.js";
import { runPipeline } from "./pipeline.js";
import type { CompanyRecord, ContactRecord, RunMode } from "./types.js";

type Io = {
  stdout: (message: string) => void;
  stderr: (message: string) => void;
};

type Flags = Map<string, string | true>;

const HELP = `Clearpath Careers CRM data hygiene

Normalize HubSpot contacts and companies, find duplicate records, and propose merges.
Dry-run is the default. --apply sends the survivor update and the merge to HubSpot.

Usage:
  crm-hygiene run [--source files|hubspot] [--apply] [--config path] [--audit-dir path]
  crm-hygiene pull [--out-dir path] [--config path]
  crm-hygiene normalize --contacts file --companies file [--out-dir path]
  crm-hygiene dedupe --contacts file --companies file [--out path]
  crm-hygiene merge --contacts file --companies file [--apply]
  crm-hygiene evaluate [--dataset path] [--audit-dir path]

Environment:
  HUBSPOT_ACCESS_TOKEN   Private app token used by pull and --apply.

evaluate reads the labeled dataset, writes a dry-run audit log, and prints precision and recall.
It does not call HubSpot.
`;

function parseArgs(argv: string[]): { command: string; flags: Flags } {
  const [command = "help", ...rest] = argv;
  const flags: Flags = new Map();
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token) continue;
    if (!token.startsWith("--")) throw new Error(`Unexpected argument: ${token}`);
    const body = token.slice(2);
    const eq = body.indexOf("=");
    if (eq >= 0) {
      flags.set(body.slice(0, eq), body.slice(eq + 1));
      continue;
    }
    const next = rest[index + 1];
    if (next && !next.startsWith("--")) {
      flags.set(body, next);
      index += 1;
    } else {
      flags.set(body, true);
    }
  }
  return { command, flags };
}

function flagString(flags: Flags, key: string): string | undefined {
  const value = flags.get(key);
  if (typeof value === "string") return value;
  return undefined;
}

function modeFromFlags(flags: Flags): RunMode {
  return flags.get("apply") === true || flags.get("apply") === "true" ? "apply" : "dry-run";
}

function resolveConfig(flags: Flags): AppConfig {
  return loadConfig(flagString(flags, "config"));
}

function requireToken(config: AppConfig): string {
  const token = accessToken(config);
  if (!token) {
    const error = new Error(
      `Set ${config.hubspot.accessTokenEnv} to a HubSpot private app token before pulling records or applying merges.`,
    );
    (error as Error & { exitCode?: number }).exitCode = 2;
    throw error;
  }
  return token;
}

function clientFor(config: AppConfig, token: string) {
  return createHubSpotClient({
    token,
    baseUrl: config.hubspot.baseUrl,
    pageSize: config.hubspot.pageSize,
    maxPages: config.hubspot.maxPages,
  });
}

function loadInputs(flags: Flags, config: AppConfig): { contacts: ContactRecord[]; companies: CompanyRecord[] } {
  const contactsPath = flagString(flags, "contacts") ?? config.paths.contacts;
  const companiesPath = flagString(flags, "companies") ?? config.paths.companies;
  return {
    contacts: readContactFile(contactsPath),
    companies: readCompanyFile(companiesPath),
  };
}

function printSummary(
  io: Io,
  result: {
    contacts: unknown[];
    companies: unknown[];
    contactPairs: unknown[];
    companyPairs: unknown[];
    proposals: Array<{ merges: unknown[] }>;
    applied: number;
    failed: number;
  },
  mode: RunMode,
  auditPaths: { jsonlPath: string; csvPath: string },
): void {
  const merges = result.proposals.reduce((sum, proposal) => sum + proposal.merges.length, 0);
  io.stdout(
    [
      `records contacts=${result.contacts.length} companies=${result.companies.length}`,
      `duplicate_pairs contacts=${result.contactPairs.length} companies=${result.companyPairs.length}`,
      `merge_proposals=${merges} mode=${mode} applied=${result.applied} failed=${result.failed}`,
      `audit_jsonl=${auditPaths.jsonlPath}`,
      `audit_csv=${auditPaths.csvPath}`,
    ].join("\n") + "\n",
  );
}

async function commandRun(flags: Flags, io: Io): Promise<number> {
  const config = resolveConfig(flags);
  const mode = modeFromFlags(flags);
  const source = flagString(flags, "source") ?? "files";
  if (source !== "files" && source !== "hubspot") {
    throw new Error("--source must be files or hubspot");
  }
  const auditDir = flagString(flags, "audit-dir") ?? config.audit.directory;
  const audit = createAuditLog({ directory: auditDir, runId: flagString(flags, "run-id") });
  try {
    let contacts: ContactRecord[];
    let companies: CompanyRecord[];
    let client = undefined;
    if (source === "hubspot") {
      const token = requireToken(config);
      client = clientFor(config, token);
      contacts = await client.listContacts();
      companies = await client.listCompanies();
    } else {
      ({ contacts, companies } = loadInputs(flags, config));
      if (mode === "apply") {
        const token = requireToken(config);
        client = clientFor(config, token);
      }
    }
    const result = await runPipeline({
      contacts,
      companies,
      config,
      mode,
      audit,
      ...(client ? { client } : {}),
    });
    printSummary(io, result, mode, audit);
    return result.failed > 0 ? 1 : 0;
  } finally {
    audit.close();
  }
}

async function commandPull(flags: Flags, io: Io): Promise<number> {
  const config = resolveConfig(flags);
  const token = requireToken(config);
  const client = clientFor(config, token);
  const outDir = flagString(flags, "out-dir");
  const contactsPath = outDir ? `${outDir.replace(/\/$/, "")}/contacts.json` : config.paths.contacts;
  const companiesPath = outDir ? `${outDir.replace(/\/$/, "")}/companies.json` : config.paths.companies;
  const contacts = await client.listContacts();
  const companies = await client.listCompanies();
  writeJson(contactsPath, contacts);
  writeJson(companiesPath, companies);
  io.stdout(`wrote contacts=${contacts.length} path=${contactsPath}\nwrote companies=${companies.length} path=${companiesPath}\n`);
  return 0;
}

async function commandNormalize(flags: Flags, io: Io): Promise<number> {
  const config = resolveConfig(flags);
  const inputs = loadInputs(flags, config);
  const audit = createAuditLog({
    directory: flagString(flags, "audit-dir") ?? config.audit.directory,
    runId: flagString(flags, "run-id"),
  });
  try {
    const contacts = inputs.contacts.map((record) => normalizeContact(record, config.normalization));
    const companies = inputs.companies.map((record) => normalizeCompany(record, config.normalization));
    let corrections = 0;
    for (const contact of contacts) {
      const changes = contactNormalizationChanges(contact);
      if (changes.length === 0) continue;
      corrections += 1;
      audit.write({
        action: "normalize",
        mode: "dry-run",
        objectType: "contact",
        status: "recorded",
        recordId: contact.id,
        survivorId: null,
        duplicateId: null,
        confidence: null,
        reasons: [],
        changes,
        message: "Calculated correction. This command does not call HubSpot.",
      });
    }
    for (const company of companies) {
      const changes = companyNormalizationChanges(company);
      if (changes.length === 0) continue;
      corrections += 1;
      audit.write({
        action: "normalize",
        mode: "dry-run",
        objectType: "company",
        status: "recorded",
        recordId: company.id,
        survivorId: null,
        duplicateId: null,
        confidence: null,
        reasons: [],
        changes,
        message: "Calculated correction. This command does not call HubSpot.",
      });
    }
    const outDir = flagString(flags, "out-dir");
    if (outDir) {
      const root = outDir.replace(/\/$/, "");
      writeJson(`${root}/normalized-contacts.json`, contacts);
      writeJson(`${root}/normalized-companies.json`, companies);
    }
    io.stdout(
      `normalized contacts=${contacts.length} companies=${companies.length} records_with_corrections=${corrections}\naudit_jsonl=${audit.jsonlPath}\naudit_csv=${audit.csvPath}\n`,
    );
    return 0;
  } finally {
    audit.close();
  }
}

async function commandDedupe(flags: Flags, io: Io): Promise<number> {
  const config = resolveConfig(flags);
  const inputs = loadInputs(flags, config);
  const audit = createAuditLog({
    directory: flagString(flags, "audit-dir") ?? config.audit.directory,
    runId: flagString(flags, "run-id"),
  });
  try {
    const result = await runPipeline({ ...inputs, config, mode: "dry-run", audit });
    const out = flagString(flags, "out");
    if (out) {
      writeJson(out, { contacts: result.contactPairs, companies: result.companyPairs });
    }
    printSummary(io, result, "dry-run", audit);
    return 0;
  } finally {
    audit.close();
  }
}

async function commandMerge(flags: Flags, io: Io): Promise<number> {
  return commandRun(flags, io);
}

async function commandEvaluate(flags: Flags, io: Io): Promise<number> {
  if (flags.has("apply")) {
    throw new Error("evaluate always stays in dry-run and does not call HubSpot");
  }
  const config = resolveConfig(flags);
  const datasetPath = flagString(flags, "dataset") ?? labeledDatasetPath();
  const dataset = loadLabeledDataset(datasetPath);
  const audit = createAuditLog({
    directory: flagString(flags, "audit-dir") ?? config.audit.directory,
    runId: flagString(flags, "run-id") ?? "evaluate",
  });
  try {
    const result = await runPipeline({
      contacts: dataset.contacts,
      companies: dataset.companies,
      config,
      mode: "dry-run",
      audit,
    });
    const report = evaluateLabeledDataset(dataset, config);
    io.stdout(
      [
        `labeled_dataset contacts=${report.contactRecords} companies=${report.companyRecords} threshold=${report.threshold.toFixed(2)}`,
        ...report.lines,
        `audit_jsonl=${audit.jsonlPath}`,
        `audit_csv=${audit.csvPath}`,
        `merge_proposals=${result.proposals.reduce((sum, proposal) => sum + proposal.merges.length, 0)}`,
      ].join("\n") + "\n",
    );
    return 0;
  } finally {
    audit.close();
  }
}

export async function main(argv: string[], io: Io = { stdout: (message) => process.stdout.write(message), stderr: (message) => process.stderr.write(message) }): Promise<number> {
  try {
    const { command, flags } = parseArgs(argv);
    switch (command) {
      case "help":
      case "--help":
      case "-h":
        io.stdout(HELP);
        return 0;
      case "run":
        return await commandRun(flags, io);
      case "pull":
        return await commandPull(flags, io);
      case "normalize":
        return await commandNormalize(flags, io);
      case "dedupe":
        return await commandDedupe(flags, io);
      case "merge":
        return await commandMerge(flags, io);
      case "evaluate":
        return await commandEvaluate(flags, io);
      default:
        io.stderr(`Unknown command: ${command}\n${HELP}`);
        return 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`${message}\n`);
    const exitCode = error instanceof Error && "exitCode" in error && typeof error.exitCode === "number" ? error.exitCode : 1;
    return exitCode;
  }
}

const invokedDirectly = process.argv[1] && (process.argv[1].endsWith("/cli.js") || process.argv[1].endsWith("/cli.ts") || process.argv[1].endsWith("\\cli.js") || process.argv[1].endsWith("\\cli.ts"));

if (invokedDirectly) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
