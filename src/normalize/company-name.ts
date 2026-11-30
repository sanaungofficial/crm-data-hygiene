import { blankToNull, collapseWhitespace, titleCaseWords } from "../text.js";

const LEGAL_SUFFIXES = new Set([
  "incorporated",
  "corporation",
  "company",
  "limited",
  "inc",
  "llc",
  "llp",
  "ltd",
  "plc",
  "corp",
  "co",
  "gmbh",
  "sarl",
  "sa",
  "ag",
]);

export type CompanyName = {
  name: string | null;
  matchName: string | null;
};

export function normalizeCompanyName(value: string | null | undefined): CompanyName {
  const cleaned = blankToNull(value ?? null);
  if (!cleaned) return { name: null, matchName: null };
  const tokens = collapseWhitespace(cleaned.replace(/&/g, " and ").replace(/[.,/]+/g, " "))
    .split(" ")
    .map((token) => token.toLowerCase())
    .filter(Boolean);
  while (tokens.length > 1) {
    const tail = tokens[tokens.length - 1];
    if (!tail || !LEGAL_SUFFIXES.has(tail)) break;
    tokens.pop();
  }
  const matchName = tokens.join(" ");
  return {
    name: titleCaseWords(matchName),
    matchName: matchName.length > 0 ? matchName : null,
  };
}
