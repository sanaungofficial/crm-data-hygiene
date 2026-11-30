import type { CompanyRecord, ContactRecord } from "../types.js";
import { mapCompany, mapContact } from "./map.js";

export class HubSpotApiError extends Error {
  readonly status: number;
  readonly correlationId: string | null;

  constructor(status: number, message: string, correlationId: string | null) {
    super(`HubSpot API ${status}: ${message}`);
    this.name = "HubSpotApiError";
    this.status = status;
    this.correlationId = correlationId;
  }
}

export type HubSpotClient = {
  listContacts(): Promise<ContactRecord[]>;
  listCompanies(): Promise<CompanyRecord[]>;
  updateContact(id: string, properties: Record<string, string>): Promise<void>;
  updateCompany(id: string, properties: Record<string, string>): Promise<void>;
  mergeContacts(primaryId: string, duplicateId: string): Promise<void>;
  mergeCompanies(primaryId: string, duplicateId: string): Promise<void>;
};

type FetchImpl = typeof fetch;

type Page<T> = {
  results?: T[];
  paging?: { next?: { after?: string } };
};

const CONTACT_PROPERTIES = [
  "firstname",
  "lastname",
  "email",
  "hs_additional_emails",
  "phone",
  "mobilephone",
  "jobtitle",
  "company",
  "website",
  "city",
  "state",
  "country",
];

const COMPANY_PROPERTIES = ["name", "domain", "phone", "website", "city", "state", "country"];

function redact(message: string, token: string): string {
  if (!token) return message;
  return message.split(token).join("[redacted]");
}

async function readError(response: Response, token: string): Promise<HubSpotApiError> {
  let message = response.statusText || "Request failed";
  let correlationId: string | null = response.headers.get("x-hubspot-correlation-id");
  try {
    const body = (await response.json()) as { message?: string; correlationId?: string };
    if (body.message) message = body.message;
    if (body.correlationId) correlationId = body.correlationId;
  } catch {
    // The body was not JSON. Keep the status text.
  }
  return new HubSpotApiError(response.status, redact(message, token), correlationId);
}

export function createHubSpotClient(options: {
  token: string;
  baseUrl?: string;
  pageSize?: number;
  maxPages?: number;
  fetchImpl?: FetchImpl;
  sleep?: (ms: number) => Promise<void>;
}): HubSpotClient {
  const token = options.token.trim();
  const baseUrl = (options.baseUrl ?? "https://api.hubapi.com").replace(/\/$/, "");
  const pageSize = options.pageSize ?? 100;
  const maxPages = options.maxPages ?? 2000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  async function request(path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Accept", "application/json");
    let lastError: HubSpotApiError | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetchImpl(`${baseUrl}${path}`, { ...init, headers });
      if (response.status === 429 || response.status >= 500) {
        lastError = await readError(response, token);
        if (attempt === 3) break;
        const retryAfter = Number(response.headers.get("retry-after"));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
        await sleep(wait);
        continue;
      }
      if (!response.ok) throw await readError(response, token);
      return response;
    }
    throw lastError ?? new HubSpotApiError(599, "HubSpot request failed", null);
  }

  async function listObjects<TRaw>(
    objectType: "contacts" | "companies",
    properties: string[],
    map: (raw: TRaw) => ContactRecord | CompanyRecord,
  ): Promise<Array<ContactRecord | CompanyRecord>> {
    const records: Array<ContactRecord | CompanyRecord> = [];
    const seenCursors = new Set<string>();
    let after: string | undefined;
    for (let page = 0; page < maxPages; page += 1) {
      const params = new URLSearchParams({
        limit: String(pageSize),
        properties: properties.join(","),
        archived: "false",
      });
      if (after) params.set("after", after);
      const response = await request(`/crm/v3/objects/${objectType}?${params.toString()}`, { method: "GET" });
      const body = (await response.json()) as Page<TRaw>;
      for (const item of body.results ?? []) records.push(map(item));
      const next = body.paging?.next?.after;
      if (!next) return records;
      if (seenCursors.has(next)) {
        throw new HubSpotApiError(500, "HubSpot pagination cursor repeated", null);
      }
      seenCursors.add(next);
      after = next;
    }
    throw new HubSpotApiError(500, "HubSpot pagination exceeded max pages", null);
  }

  async function updateObject(objectType: "contacts" | "companies", id: string, properties: Record<string, string>): Promise<void> {
    if (Object.keys(properties).length === 0) return;
    await request(`/crm/v3/objects/${objectType}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ properties }),
    });
  }

  async function mergeObject(objectType: "contacts" | "companies", primaryId: string, duplicateId: string): Promise<void> {
    await request(`/crm/v3/objects/${objectType}/merge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ primaryObjectId: primaryId, objectIdToMerge: duplicateId }),
    });
  }

  return {
    listContacts() {
      return listObjects("contacts", CONTACT_PROPERTIES, (raw) => mapContact(raw as Parameters<typeof mapContact>[0])) as Promise<
        ContactRecord[]
      >;
    },
    listCompanies() {
      return listObjects("companies", COMPANY_PROPERTIES, (raw) => mapCompany(raw as Parameters<typeof mapCompany>[0])) as Promise<
        CompanyRecord[]
      >;
    },
    updateContact(id, properties) {
      return updateObject("contacts", id, properties);
    },
    updateCompany(id, properties) {
      return updateObject("companies", id, properties);
    },
    mergeContacts(primaryId, duplicateId) {
      return mergeObject("contacts", primaryId, duplicateId);
    },
    mergeCompanies(primaryId, duplicateId) {
      return mergeObject("companies", primaryId, duplicateId);
    },
  };
}
