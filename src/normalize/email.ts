import { blankToNull, collapseWhitespace } from "../text.js";

export const FREEMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.ca",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "yandex.ru",
  "hey.com",
  "fastmail.com",
  "tutanota.com",
  "tuta.com",
  "duck.com",
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ParsedEmail = {
  email: string;
  key: string;
  domain: string;
  freemail: boolean;
};

export function isFreemailDomain(domain: string | null | undefined): boolean {
  if (!domain) return false;
  return FREEMAIL_DOMAINS.has(domain.toLowerCase());
}

function extractAddress(raw: string): string {
  const angle = raw.match(/<([^>]+)>/);
  return collapseWhitespace(angle?.[1] ?? raw).replace(/^mailto:/i, "");
}

export function emailMatchKey(email: string): string {
  const at = email.lastIndexOf("@");
  let local = email.slice(0, at).toLowerCase();
  let domain = email.slice(at + 1).toLowerCase();
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

export function normalizeEmail(value: string | null | undefined): ParsedEmail | null {
  const cleaned = blankToNull(value ?? null);
  if (!cleaned) return null;
  const email = extractAddress(cleaned).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) return null;
  const domain = email.slice(email.lastIndexOf("@") + 1);
  return {
    email,
    key: emailMatchKey(email),
    domain,
    freemail: isFreemailDomain(domain),
  };
}

export function normalizeEmailList(values: Array<string | null | undefined>): {
  emails: string[];
  keys: string[];
} {
  const emails: string[] = [];
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const parsed = normalizeEmail(value);
    if (!parsed || seen.has(parsed.key)) continue;
    seen.add(parsed.key);
    emails.push(parsed.email);
    keys.push(parsed.key);
  }
  return { emails, keys };
}
