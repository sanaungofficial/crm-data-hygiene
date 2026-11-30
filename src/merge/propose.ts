import type { DuplicatePair, MergeProposal, NormalizedCompany, NormalizedContact } from "../types.js";
import {
  applyFieldChanges,
  companyNormalizedPropertyValues,
  companySourcePropertyValues,
  contactNormalizedPropertyValues,
  contactSourcePropertyValues,
  diffProperties,
  fillEmptyProperties,
} from "../normalize/record.js";
import { pairKey, updatedAtMillis } from "../text.js";

class UnionFind {
  private parent = new Map<string, string>();

  add(id: string): void {
    if (!this.parent.has(id)) this.parent.set(id, id);
  }

  find(id: string): string {
    this.add(id);
    const current = this.parent.get(id);
    if (!current || current === id) return id;
    const root = this.find(current);
    this.parent.set(id, root);
    return root;
  }

  union(left: string, right: string): void {
    const leftRoot = this.find(left);
    const rightRoot = this.find(right);
    if (leftRoot === rightRoot) return;
    if (leftRoot < rightRoot) this.parent.set(rightRoot, leftRoot);
    else this.parent.set(leftRoot, rightRoot);
  }

  groups(): Map<string, string[]> {
    const grouped = new Map<string, string[]>();
    for (const id of this.parent.keys()) {
      const root = this.find(id);
      const list = grouped.get(root);
      if (list) list.push(id);
      else grouped.set(root, [id]);
    }
    return grouped;
  }
}

type Ranked = {
  id: string;
  completeness: number;
  updatedAt: number;
};

function rankScore(item: Ranked): number {
  return item.completeness;
}

function compareRank(left: Ranked, right: Ranked): number {
  if (rankScore(left) !== rankScore(right)) return rankScore(right) - rankScore(left);
  if (left.updatedAt !== right.updatedAt) return right.updatedAt - left.updatedAt;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function contactCompleteness(record: NormalizedContact): number {
  return [
    record.firstName,
    record.lastName,
    record.primaryEmail,
    record.phone,
    record.mobilePhone,
    record.jobTitle,
    record.companyName,
    record.companyDomain,
    record.city,
    record.stateCode ?? record.stateName,
    record.countryCode ?? record.countryName,
  ].filter((value) => value != null && value !== "").length;
}

function companyCompleteness(record: NormalizedCompany): number {
  return [
    record.name,
    record.domain,
    record.phone,
    record.city,
    record.stateCode ?? record.stateName,
    record.countryCode ?? record.countryName,
  ].filter((value) => value != null && value !== "").length;
}

function edgeLookup(pairs: DuplicatePair[]): Map<string, DuplicatePair> {
  return new Map(pairs.map((pair) => [pairKey(pair.a, pair.b), pair]));
}

function edgeFor(lookup: Map<string, DuplicatePair>, left: string, right: string): DuplicatePair | undefined {
  return lookup.get(pairKey(left, right));
}

function bestEdge(
  lookup: Map<string, DuplicatePair>,
  duplicateId: string,
  memberIds: string[],
): DuplicatePair | undefined {
  let best: DuplicatePair | undefined;
  for (const memberId of memberIds) {
    if (memberId === duplicateId) continue;
    const edge = edgeFor(lookup, duplicateId, memberId);
    if (!edge) continue;
    if (!best || edge.confidence > best.confidence) best = edge;
  }
  return best;
}

function proposeFromGroups<T extends { id: string }>(
  objectType: MergeProposal["objectType"],
  records: Map<string, T>,
  pairs: DuplicatePair[],
  rank: (record: T) => Ranked,
  sourceValues: (record: T) => Record<string, string | null>,
  normalizedValues: (record: T) => Record<string, string | null>,
): MergeProposal[] {
  const union = new UnionFind();
  for (const pair of pairs) {
    union.add(pair.a);
    union.add(pair.b);
    union.union(pair.a, pair.b);
  }
  const lookup = edgeLookup(pairs);
  const proposals: MergeProposal[] = [];

  for (const memberIds of union.groups().values()) {
    if (memberIds.length < 2) continue;
    const ranked = memberIds
      .map((id) => records.get(id))
      .filter((record): record is T => record !== undefined)
      .map((record) => rank(record))
      .sort(compareRank);
    const survivor = ranked[0];
    if (!survivor) continue;
    const survivorRecord = records.get(survivor.id);
    if (!survivorRecord) continue;

    let resolved = normalizedValues(survivorRecord);
    const merges: MergeProposal["merges"] = [];
    for (const item of ranked.slice(1)) {
      const duplicate = records.get(item.id);
      if (!duplicate) continue;
      const contributed = fillEmptyProperties(resolved, normalizedValues(duplicate));
      resolved = applyFieldChanges(resolved, contributed);
      const edge = edgeFor(lookup, survivor.id, duplicate.id) ?? bestEdge(lookup, duplicate.id, memberIds);
      merges.push({
        duplicateId: duplicate.id,
        confidence: edge?.confidence ?? 0,
        reasons: edge?.reasons ?? ["cluster"],
        contributedChanges: contributed,
      });
    }

    const propertyChanges = diffProperties(sourceValues(survivorRecord), resolved);
    proposals.push({
      objectType,
      survivorId: survivor.id,
      duplicateIds: merges.map((merge) => merge.duplicateId),
      propertyChanges,
      merges,
    });
  }

  proposals.sort((left, right) => (left.survivorId < right.survivorId ? -1 : left.survivorId > right.survivorId ? 1 : 0));
  return proposals;
}

export function proposeContactMerges(records: NormalizedContact[], pairs: DuplicatePair[]): MergeProposal[] {
  return proposeFromGroups(
    "contact",
    new Map(records.map((record) => [record.id, record])),
    pairs.filter((pair) => pair.objectType === "contact"),
    (record) => ({
      id: record.id,
      completeness: contactCompleteness(record),
      updatedAt: updatedAtMillis(record.updatedAt),
    }),
    (record) => contactSourcePropertyValues(record.source),
    contactNormalizedPropertyValues,
  );
}

export function proposeCompanyMerges(records: NormalizedCompany[], pairs: DuplicatePair[]): MergeProposal[] {
  return proposeFromGroups(
    "company",
    new Map(records.map((record) => [record.id, record])),
    pairs.filter((pair) => pair.objectType === "company"),
    (record) => ({
      id: record.id,
      completeness: companyCompleteness(record),
      updatedAt: updatedAtMillis(record.updatedAt),
    }),
    (record) => companySourcePropertyValues(record.source),
    companyNormalizedPropertyValues,
  );
}
