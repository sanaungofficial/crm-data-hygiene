import type { DuplicatePair, NormalizedCompany, NormalizedContact } from "../types.js";
import { pairKey } from "../text.js";
import { scoreCompanyPair, scoreContactPair } from "./score.js";
import { soundex } from "./string-metrics.js";

function addKey(index: Map<string, string[]>, key: string, id: string): void {
  const bucket = index.get(key);
  if (bucket) bucket.push(id);
  else index.set(key, [id]);
}

function candidateIds(index: Map<string, string[]>, keys: string[]): Set<string> {
  const ids = new Set<string>();
  for (const key of keys) {
    const bucket = index.get(key);
    if (!bucket) continue;
    for (const id of bucket) ids.add(id);
  }
  return ids;
}

function contactBlockKeys(record: NormalizedContact): string[] {
  const keys: string[] = [];
  for (const emailKey of record.emailKeys) keys.push(`email:${emailKey}`);
  for (const phone of record.phones) keys.push(`phone:${phone}`);
  const last = record.lastName?.toLowerCase() ?? "";
  const initial = record.firstName?.charAt(0).toLowerCase() ?? "";
  if (last) {
    keys.push(`name:${last}:${initial}`);
    const coded = soundex(last);
    if (coded) keys.push(`soundex:${coded}:${initial}`);
  }
  if (record.companyDomain && last) keys.push(`domain:${record.companyDomain}:${soundex(last) || last}`);
  return keys;
}

function domainNearKeys(domain: string): string[] {
  const keys = new Set<string>([`domain:${domain}`]);
  // Single-character deletions share a key with a domain one edit away, which is the company near-domain rule.
  if (domain.length >= 8) {
    keys.add(`domain-near:${domain}`);
    for (let index = 0; index < domain.length; index += 1) {
      keys.add(`domain-near:${domain.slice(0, index)}${domain.slice(index + 1)}`);
    }
  }
  return [...keys];
}

function companyBlockKeys(record: NormalizedCompany): string[] {
  const keys: string[] = [];
  if (record.domain) keys.push(...domainNearKeys(record.domain));
  if (record.matchName) {
    keys.push(`name:${record.matchName}`);
    const compact = record.matchName.replace(/ /g, "");
    if (compact.length >= 4) keys.push(`prefix:${compact.slice(0, 8)}`);
  }
  if (record.phone) keys.push(`phone:${record.phone}`);
  return keys;
}

function pairsFromIndex<T extends { id: string }>(
  records: T[],
  blockKeys: (record: T) => string[],
  score: (left: T, right: T) => { confidence: number; reasons: string[]; signals: DuplicatePair["signals"] },
  objectType: DuplicatePair["objectType"],
  threshold: number,
): DuplicatePair[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const index = new Map<string, string[]>();
  for (const record of records) {
    for (const key of blockKeys(record)) addKey(index, key, record.id);
  }

  const seen = new Set<string>();
  const pairs: DuplicatePair[] = [];
  for (const record of records) {
    const others = candidateIds(index, blockKeys(record));
    for (const otherId of others) {
      if (otherId === record.id) continue;
      const key = pairKey(record.id, otherId);
      if (seen.has(key)) continue;
      seen.add(key);
      const other = byId.get(otherId);
      if (!other) continue;
      const scored = score(record, other);
      if (scored.reasons.length === 0 || scored.confidence < threshold) continue;
      const [a, b] = record.id < otherId ? [record.id, otherId] : [otherId, record.id];
      pairs.push({
        objectType,
        a,
        b,
        confidence: scored.confidence,
        reasons: scored.reasons,
        signals: scored.signals,
      });
    }
  }

  pairs.sort((left, right) => {
    if (right.confidence !== left.confidence) return right.confidence - left.confidence;
    const leftKey = pairKey(left.a, left.b);
    const rightKey = pairKey(right.a, right.b);
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });
  return pairs;
}

export function findContactDuplicates(records: NormalizedContact[], threshold: number): DuplicatePair[] {
  return pairsFromIndex(records, contactBlockKeys, scoreContactPair, "contact", threshold);
}

export function findCompanyDuplicates(records: NormalizedCompany[], threshold: number): DuplicatePair[] {
  return pairsFromIndex(records, companyBlockKeys, scoreCompanyPair, "company", threshold);
}
