import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_THRESHOLD } from "./dedupe/score.js";
import { packageRoot } from "./paths.js";

export type AppConfig = {
  hubspot: {
    accessTokenEnv: string;
    baseUrl: string;
    pageSize: number;
    maxPages: number;
  };
  normalization: {
    defaultCountry: string;
  };
  dedupe: {
    threshold: number;
  };
  audit: {
    directory: string;
  };
  paths: {
    contacts: string;
    companies: string;
  };
};

export function defaultConfig(): AppConfig {
  return {
    hubspot: {
      accessTokenEnv: "HUBSPOT_ACCESS_TOKEN",
      baseUrl: "https://api.hubapi.com",
      pageSize: 100,
      maxPages: 2000,
    },
    normalization: {
      defaultCountry: "US",
    },
    dedupe: {
      threshold: DEFAULT_THRESHOLD,
    },
    audit: {
      directory: "audit",
    },
    paths: {
      contacts: "data/contacts.json",
      companies: "data/companies.json",
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string, fallback: string): string {
  const value = source[key];
  if (value == null) return fallback;
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Config ${key} must be a non-empty string`);
  }
  return value.trim();
}

function readNumber(source: Record<string, unknown>, key: string, fallback: number, min: number, max: number): number {
  const value = source[key];
  if (value == null) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Config ${key} must be a number from ${min} to ${max}`);
  }
  return value;
}

export function parseConfig(value: unknown): AppConfig {
  const base = defaultConfig();
  if (value == null) return base;
  if (!isRecord(value)) throw new Error("Config must be a JSON object");

  const hubspot = isRecord(value.hubspot) ? value.hubspot : {};
  const normalization = isRecord(value.normalization) ? value.normalization : {};
  const dedupe = isRecord(value.dedupe) ? value.dedupe : {};
  const audit = isRecord(value.audit) ? value.audit : {};
  const paths = isRecord(value.paths) ? value.paths : {};
  const country = readString(normalization, "defaultCountry", base.normalization.defaultCountry).toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw new Error("Config normalization.defaultCountry must be a two-letter country code");
  }

  return {
    hubspot: {
      accessTokenEnv: readString(hubspot, "accessTokenEnv", base.hubspot.accessTokenEnv),
      baseUrl: readString(hubspot, "baseUrl", base.hubspot.baseUrl).replace(/\/$/, ""),
      pageSize: readNumber(hubspot, "pageSize", base.hubspot.pageSize, 1, 100),
      maxPages: readNumber(hubspot, "maxPages", base.hubspot.maxPages, 1, 100000),
    },
    normalization: { defaultCountry: country },
    dedupe: {
      threshold: readNumber(dedupe, "threshold", base.dedupe.threshold, 0, 1),
    },
    audit: {
      directory: readString(audit, "directory", base.audit.directory),
    },
    paths: {
      contacts: readString(paths, "contacts", base.paths.contacts),
      companies: readString(paths, "companies", base.paths.companies),
    },
  };
}

export function loadConfig(path?: string): AppConfig {
  const candidates = [
    path,
    resolve(process.cwd(), "crm-hygiene.config.json"),
    resolve(packageRoot(), "crm-hygiene.config.json"),
  ].filter((candidate): candidate is string => Boolean(candidate));

  const selected = path ? candidates[0] : candidates.find((candidate) => existsSync(candidate));
  if (path && (!selected || !existsSync(selected))) {
    throw new Error(`Config file not found: ${path}`);
  }
  if (!selected || !existsSync(selected)) return defaultConfig();
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(selected, "utf8")) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read config ${selected}: ${message}`);
  }
  return parseConfig(parsed);
}

export function accessToken(config: AppConfig, env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env[config.hubspot.accessTokenEnv];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
