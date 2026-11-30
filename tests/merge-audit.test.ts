import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createAuditLog } from "../src/audit/log.js";
import { defaultConfig } from "../src/config.js";
import { loadLabeledDataset } from "../src/evaluate/dataset.js";
import type { HubSpotClient } from "../src/hubspot/client.js";
import { proposeContactMerges } from "../src/merge/propose.js";
import { findContactDuplicates } from "../src/dedupe/find.js";
import { normalizeContact } from "../src/normalize/record.js";
import { runPipeline } from "../src/pipeline.js";
import type { CompanyRecord, ContactRecord } from "../src/types.js";

function company(partial: Partial<CompanyRecord> & Pick<CompanyRecord, "id">): CompanyRecord {
  return {
    name: null,
    domain: null,
    phone: null,
    website: null,
    city: null,
    state: null,
    country: "US",
    updatedAt: null,
    ...partial,
  };
}

function contact(partial: Partial<ContactRecord> & Pick<ContactRecord, "id">): ContactRecord {
  return {
    firstName: null,
    lastName: null,
    email: null,
    additionalEmails: [],
    phone: null,
    mobilePhone: null,
    jobTitle: null,
    companyName: null,
    companyDomain: null,
    website: null,
    city: null,
    state: null,
    country: "US",
    updatedAt: null,
    ...partial,
  };
}

describe("merge proposals", () => {
  it("keeps the more complete, then more recently updated, record", () => {
    const records = [
      contact({
        id: "older",
        firstName: "Rita",
        lastName: "Patel",
        email: "rita.patel@lumenfield.org",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
      contact({
        id: "newer",
        firstName: "Rita",
        lastName: "Patel",
        email: "rita.patel@lumenfield.org",
        phone: "617-555-0199",
        updatedAt: "2026-04-01T00:00:00.000Z",
      }),
    ].map((record) => normalizeContact(record, { defaultCountry: "US" }));
    const pairs = findContactDuplicates(records, 0.85);
    const [proposal] = proposeContactMerges(records, pairs);
    expect(proposal?.survivorId).toBe("newer");
    expect(proposal?.duplicateIds).toEqual(["older"]);
  });

  it("fills an empty survivor field from the duplicate without replacing a filled field", () => {
    const records = [
      contact({
        id: "survivor",
        firstName: "Casey",
        lastName: "Nguyen",
        email: "casey.nguyen@harborlane.com",
        companyName: "Harbor Lane",
        companyDomain: "harborlane.com",
        jobTitle: "Head of Client Experience",
        city: "Brooklyn",
        state: "NY",
        updatedAt: "2026-05-01T00:00:00.000Z",
      }),
      contact({
        id: "duplicate",
        firstName: "Casey",
        lastName: "Nguyen",
        email: "casey.nguyen@harborlne.com",
        companyName: "Harbor Lane",
        companyDomain: "harborlne.com",
        phone: "718-555-0142",
        jobTitle: "Coach",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ].map((record) => normalizeContact(record, { defaultCountry: "US" }));
    const pairs = findContactDuplicates(records, 0.85);
    const [proposal] = proposeContactMerges(records, pairs);
    expect(proposal?.survivorId).toBe("survivor");
    const phone = proposal?.propertyChanges.find((change) => change.field === "phone");
    expect(phone?.to).toBe("+17185550142");
    expect(proposal?.propertyChanges.find((change) => change.field === "jobtitle")?.to).not.toBe("Coach");
  });
});

describe("audit log", () => {
  it("writes JSON lines and a CSV summary for a dry-run", async () => {
    const directory = mkdtempSync(join(tmpdir(), "crm-audit-"));
    const audit = createAuditLog({
      directory,
      runId: "dry-run-check",
      now: () => new Date("2026-05-01T00:00:00.000Z"),
    });
    const dataset = loadLabeledDataset();
    const result = await runPipeline({
      contacts: dataset.contacts,
      companies: dataset.companies,
      config: defaultConfig(),
      mode: "dry-run",
      audit,
    });
    audit.close();
    const jsonl = readFileSync(audit.jsonlPath, "utf8").trim().split("\n");
    const csv = readFileSync(audit.csvPath, "utf8");
    expect(jsonl.length).toBe(audit.events.length);
    expect(jsonl.every((line) => line.startsWith("{"))).toBe(true);
    expect(csv.split("\n")[0]).toContain("confidence");
    expect(csv).toContain("merge_proposed");
    expect(result.proposals.length).toBeGreaterThan(0);
    expect(result.applied).toBe(0);
    const proposed = audit.events.filter((event) => event.action === "merge_proposed");
    expect(proposed.length).toBe(result.contactPairs.length + result.companyPairs.length);
  });

  it("escapes commas and quotes in the CSV summary", () => {
    const directory = mkdtempSync(join(tmpdir(), "crm-audit-csv-"));
    const audit = createAuditLog({ directory, runId: "csv-check", now: () => new Date("2026-05-01T00:00:00.000Z") });
    audit.write({
      action: "merge_proposed",
      mode: "dry-run",
      objectType: "contact",
      status: "proposed",
      recordId: "b",
      survivorId: "a",
      duplicateId: "b",
      confidence: 0.95,
      reasons: ["exact_phone"],
      changes: [{ field: "jobtitle", from: 'Director, "Partnerships"', to: "Director of Partnerships" }],
      message: "line one",
    });
    audit.close();
    const csv = readFileSync(audit.csvPath, "utf8");
    expect(csv).toContain('"jobtitle: Director, ""Partnerships"" -> Director of Partnerships"');
  });

  it("still records a company correction when a contact with the same id is in a merge cluster", async () => {
    const directory = mkdtempSync(join(tmpdir(), "crm-audit-overlap-"));
    const audit = createAuditLog({
      directory,
      runId: "overlap",
      now: () => new Date("2026-05-01T00:00:00.000Z"),
    });
    await runPipeline({
      contacts: [
        contact({
          id: "1",
          firstName: "Jordan",
          lastName: "Hale",
          email: "jordan.hale@northline.co",
          country: "US",
        }),
        contact({
          id: "2",
          firstName: "Jordan",
          lastName: "Hale",
          email: "Jordan.Hale@Northline.co",
          country: "USA",
        }),
      ],
      companies: [
        company({
          id: "1",
          name: "Northline Studio",
          domain: "northline.co",
          state: "California",
          country: "United States",
        }),
      ],
      config: defaultConfig(),
      mode: "dry-run",
      audit,
    });
    audit.close();
    const companyNormalize = audit.events.find(
      (event) => event.action === "normalize" && event.objectType === "company" && event.recordId === "1",
    );
    expect(companyNormalize?.changes.some((change) => change.field === "state" && change.to === "CA")).toBe(true);
  });
});

describe("apply mode", () => {
  it("patches the survivor and merges the duplicate, and a dry-run does neither", async () => {
    const calls: Array<{ url: string; method: string; body: unknown }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method: init?.method ?? "GET", body });
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    };
    const { createHubSpotClient } = await import("../src/hubspot/client.js");
    const client: HubSpotClient = createHubSpotClient({ token: "pat-test-token", fetchImpl, sleep: async () => undefined });
    const contacts = [
      contact({
        id: "10",
        firstName: "jordan",
        lastName: "Hale",
        email: "Jordan.Hale@Northline.co",
        phone: "(415) 555-0101",
        country: "US",
        state: "California",
        updatedAt: "2026-02-02T00:00:00.000Z",
      }),
      contact({
        id: "11",
        firstName: "Jordan",
        lastName: "Hale",
        email: "jordan.hale@northline.co",
        country: "USA",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ];
    const directory = mkdtempSync(join(tmpdir(), "crm-apply-"));
    const audit = createAuditLog({ directory, runId: "apply-check", now: () => new Date("2026-05-01T00:00:00.000Z") });
    const applied = await runPipeline({
      contacts,
      companies: [],
      config: defaultConfig(),
      mode: "apply",
      audit,
      client,
    });
    audit.close();
    expect(applied.applied).toBe(1);
    expect(applied.failed).toBe(0);
    const patch = calls.find((call) => call.method === "PATCH");
    const merge = calls.find((call) => call.method === "POST" && call.url.endsWith("/merge"));
    expect(patch?.url).toContain("/crm/v3/objects/contacts/10");
    expect(patch?.body).toMatchObject({ properties: { email: "jordan.hale@northline.co", phone: "+14155550101" } });
    expect(merge?.body).toEqual({ primaryObjectId: "10", objectIdToMerge: "11" });
    expect(audit.events.some((event) => event.action === "merge_applied")).toBe(true);

    const dryDirectory = mkdtempSync(join(tmpdir(), "crm-dry-"));
    const dryAudit = createAuditLog({ directory: dryDirectory, runId: "dry", now: () => new Date("2026-05-01T00:00:00.000Z") });
    const before = calls.length;
    await runPipeline({
      contacts,
      companies: [],
      config: defaultConfig(),
      mode: "dry-run",
      audit: dryAudit,
    });
    dryAudit.close();
    expect(calls.length).toBe(before);
    expect(dryAudit.events.some((event) => event.action === "merge_proposed")).toBe(true);
  });
});
