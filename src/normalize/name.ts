import { blankToNull, collapseWhitespace, titleCaseWords } from "../text.js";

const HONORIFICS = new Set([
  "mr",
  "mrs",
  "ms",
  "miss",
  "mx",
  "dr",
  "prof",
  "sir",
  "dame",
  "rev",
]);

const PARTICLES = new Set([
  "da",
  "de",
  "del",
  "della",
  "der",
  "den",
  "di",
  "van",
  "von",
  "la",
  "le",
  "ter",
  "ten",
  "op",
]);

const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "phd", "md", "esq"]);

/**
 * Unambiguous given-name expansions used only for matching.
 * Short names that map to more than one full name are omitted.
 */
const NICKNAMES: Readonly<Record<string, string>> = {
  bob: "robert",
  bobby: "robert",
  rob: "robert",
  robbie: "robert",
  sam: "samuel",
  sammy: "samuel",
  chris: "christopher",
  liz: "elizabeth",
  beth: "elizabeth",
  betty: "elizabeth",
  mike: "michael",
  mikey: "michael",
  kate: "katherine",
  katie: "katherine",
  kathy: "katherine",
  dan: "daniel",
  danny: "daniel",
  tom: "thomas",
  tommy: "thomas",
  bill: "william",
  billy: "william",
  will: "william",
  jim: "james",
  jimmy: "james",
  joe: "joseph",
  joey: "joseph",
  nick: "nicholas",
  dave: "david",
  andy: "andrew",
  jenny: "jennifer",
  jen: "jennifer",
  steve: "steven",
  matt: "matthew",
  pat: "patrick",
  tony: "anthony",
  rick: "richard",
  meg: "megan",
};

export type PersonName = {
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  matchName: string | null;
};

function stripHonorifics(tokens: string[]): string[] {
  const copy = [...tokens];
  while (copy.length > 0) {
    const head = copy[0];
    if (!head) break;
    const key = head.toLowerCase().replace(/\./g, "");
    if (!HONORIFICS.has(key)) break;
    copy.shift();
  }
  return copy;
}

function stripSuffixes(tokens: string[]): string[] {
  const copy = [...tokens];
  while (copy.length > 1) {
    const tail = copy[copy.length - 1];
    if (!tail) break;
    const key = tail.toLowerCase().replace(/\./g, "");
    if (!SUFFIXES.has(key)) break;
    copy.pop();
  }
  return copy;
}

function tokenize(value: string): string[] {
  return collapseWhitespace(value.replace(/[.,]/g, " "))
    .split(" ")
    .filter((token) => token.length > 0);
}

function displayToken(token: string, index: number): string {
  const lower = token.toLowerCase();
  if (index > 0 && PARTICLES.has(lower)) return lower;
  return titleCaseWords(lower);
}

function canonicalGivenName(firstName: string | null): string | null {
  if (!firstName) return null;
  const lower = firstName.toLowerCase();
  return NICKNAMES[lower] ?? lower;
}

export function normalizePersonName(
  firstInput: string | null,
  lastInput: string | null,
): PersonName {
  let firstTokens = firstInput ? stripHonorifics(tokenize(firstInput)) : [];
  let lastTokens = lastInput ? tokenize(lastInput) : [];

  if (firstTokens.length === 0 && lastTokens.length > 1 && lastTokens.some((token) => token.includes(","))) {
    const joined = lastTokens.join(" ").replace(/,/g, " ");
    const parts = tokenize(joined);
    if (parts.length >= 2) {
      lastTokens = [parts[0] ?? ""].filter(Boolean);
      firstTokens = parts.slice(1);
    }
  }

  if (firstTokens.length > 1 && lastTokens.length === 0) {
    const last = firstTokens[firstTokens.length - 1];
    firstTokens = firstTokens.slice(0, -1);
    lastTokens = last ? [last] : [];
  }

  lastTokens = stripSuffixes(lastTokens);
  firstTokens = stripHonorifics(firstTokens);

  const firstName = firstTokens.length
    ? firstTokens.map((token, index) => displayToken(token, index)).join(" ")
    : null;
  const lastName = lastTokens.length
    ? lastTokens.map((token, index) => displayToken(token, index === 0 && firstTokens.length === 0 ? 0 : index + 1)).join(" ")
    : null;

  const fullName = blankToNull([firstName, lastName].filter(Boolean).join(" "));
  const matchFirst = canonicalGivenName(firstName);
  const matchLast = lastName?.toLowerCase() ?? null;
  const matchName = blankToNull([matchFirst, matchLast].filter(Boolean).join(" "));

  return { firstName, lastName, fullName, matchName };
}
