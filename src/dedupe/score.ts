import type { NormalizedCompany, NormalizedContact, PairSignals } from "../types.js";
import { clamp01, round4 } from "../text.js";
import { jaroWinkler, levenshtein, sortTokens } from "./string-metrics.js";

export const DEFAULT_THRESHOLD = 0.85;
export const CONTACT_WEIGHTS = { name: 0.45, email: 0.4, domain: 0.15 } as const;
export const EXACT_EMAIL_CONFIDENCE = 0.99;
export const EXACT_PHONE_CONFIDENCE = 0.95;
export const EXACT_NAME_AND_DOMAIN_CONFIDENCE = 0.93;
export const EXACT_COMPANY_DOMAIN_CONFIDENCE = 0.97;
export const NEAR_COMPANY_DOMAIN_CONFIDENCE = 0.92;
export const COMPANY_PHONE_CONFIDENCE = 0.94;

export type PairScore = {
  confidence: number;
  reasons: string[];
  signals: PairSignals;
};

function personNameSimilarity(left: string | null, right: string | null): number {
  if (!left || !right) return 0;
  return Math.max(jaroWinkler(left, right), jaroWinkler(sortTokens(left), sortTokens(right)));
}

function companyNameSimilarity(left: string | null, right: string | null): number {
  if (!left || !right) return 0;
  const compactLeft = left.replace(/ /g, "");
  const compactRight = right.replace(/ /g, "");
  return Math.max(jaroWinkler(left, right), jaroWinkler(compactLeft, compactRight));
}

function emailSimilarity(leftEmails: string[], rightEmails: string[], leftKeys: string[], rightKeys: string[]): number {
  if (leftKeys.some((key) => rightKeys.includes(key))) return 1;
  let best = 0;
  for (const left of leftEmails) {
    for (const right of rightEmails) {
      const leftDomain = left.slice(left.lastIndexOf("@") + 1);
      const rightDomain = right.slice(right.lastIndexOf("@") + 1);
      if (leftDomain !== rightDomain && levenshtein(leftDomain, rightDomain) > 1) continue;
      const distance = levenshtein(left, right);
      if (distance > 2) continue;
      const similarity = 1 - distance / Math.max(left.length, right.length);
      if (similarity > best) best = similarity;
    }
  }
  return best;
}

function domainSimilarity(left: string | null, right: string | null): number {
  if (!left || !right) return 0;
  if (left === right) return 1;
  const distance = levenshtein(left, right);
  const shortest = Math.min(left.length, right.length);
  if (distance <= 2 && shortest >= 8) {
    return 1 - distance / Math.max(left.length, right.length);
  }
  return 0;
}

function phonesOverlap(left: string[], right: string[]): boolean {
  return left.some((phone) => right.includes(phone));
}

/**
 * A strong name on its own stays below the default threshold.
 * Email, phone, or a company domain has to corroborate it.
 */
export function scoreContactPair(left: NormalizedContact, right: NormalizedContact): PairScore {
  const name = round4(personNameSimilarity(left.matchName, right.matchName));
  const email = round4(emailSimilarity(left.emails, right.emails, left.emailKeys, right.emailKeys));
  const domain = round4(domainSimilarity(left.companyDomain, right.companyDomain));
  const phone = phonesOverlap(left.phones, right.phones) ? 1 : 0;
  const reasons: string[] = [];
  let confidence = 0;

  if (left.emailKeys.some((key) => right.emailKeys.includes(key))) {
    confidence = EXACT_EMAIL_CONFIDENCE;
    reasons.push("exact_email");
  }
  if (phone === 1 && name >= 0.88) {
    confidence = Math.max(confidence, EXACT_PHONE_CONFIDENCE);
    reasons.push("exact_phone");
  }
  if (name >= 0.999 && domain >= 0.999) {
    confidence = Math.max(confidence, EXACT_NAME_AND_DOMAIN_CONFIDENCE);
    reasons.push("exact_name_and_domain");
  }

  if (reasons.length === 0) {
    const fuzzy =
      CONTACT_WEIGHTS.name * name + CONTACT_WEIGHTS.email * email + CONTACT_WEIGHTS.domain * domain;
    const strongName = name >= 0.92;
    const strongEmail = email >= 0.8;
    const strongDomain = domain >= 0.8;
    if ((strongName && strongEmail) || (strongName && strongDomain && email >= 0.5)) {
      confidence = fuzzy;
      reasons.push(strongEmail ? "fuzzy_name_and_email" : "fuzzy_name_domain_and_email");
    }
  }

  return {
    confidence: round4(clamp01(confidence)),
    reasons,
    signals: { name, email, domain, phone },
  };
}

export function scoreCompanyPair(left: NormalizedCompany, right: NormalizedCompany): PairScore {
  const name = round4(companyNameSimilarity(left.matchName, right.matchName));
  const domain = round4(domainSimilarity(left.domain, right.domain));
  const phone = left.phone && right.phone && left.phone === right.phone ? 1 : 0;
  const reasons: string[] = [];
  let confidence = 0;

  if (left.domain && right.domain && left.domain === right.domain) {
    confidence = EXACT_COMPANY_DOMAIN_CONFIDENCE;
    reasons.push("exact_domain");
  }

  const domainDistance = left.domain && right.domain ? levenshtein(left.domain, right.domain) : 99;
  if (reasons.length === 0 && name >= 0.97 && domain >= 0.9 && domainDistance <= 1) {
    confidence = NEAR_COMPANY_DOMAIN_CONFIDENCE;
    reasons.push("exact_name_near_domain");
  }

  if (phone === 1 && name >= 0.92) {
    confidence = Math.max(confidence, COMPANY_PHONE_CONFIDENCE);
    reasons.push("exact_phone");
  }

  return {
    confidence: round4(clamp01(confidence)),
    reasons,
    signals: { name, email: 0, domain, phone },
  };
}
