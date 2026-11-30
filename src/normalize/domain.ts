import { blankToNull, collapseWhitespace } from "../text.js";
import { isFreemailDomain, normalizeEmail } from "./email.js";

const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

export function normalizeDomain(value: string | null | undefined): string | null {
  const cleaned = blankToNull(value ?? null);
  if (!cleaned) return null;

  const email = normalizeEmail(cleaned);
  let host = email ? email.domain : collapseWhitespace(cleaned).toLowerCase();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  host = host.split("/")[0]?.split("?")[0]?.split("#")[0] ?? host;
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  if (host.includes(":")) host = host.split(":")[0] ?? host;
  if (!DOMAIN_PATTERN.test(host)) return null;
  if (isFreemailDomain(host)) return null;
  return host;
}

export function firstCompanyDomain(values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const domain = normalizeDomain(value);
    if (domain) return domain;
  }
  return null;
}
