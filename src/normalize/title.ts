import { blankToNull, collapseWhitespace, titleCaseWords } from "../text.js";

const ABBREVIATIONS: Readonly<Record<string, string>> = {
  vp: "vice president",
  svp: "senior vice president",
  evp: "executive vice president",
  avp: "assistant vice president",
  ceo: "chief executive officer",
  coo: "chief operating officer",
  cfo: "chief financial officer",
  cto: "chief technology officer",
  cmo: "chief marketing officer",
  chro: "chief human resources officer",
  sr: "senior",
  jr: "junior",
  mgr: "manager",
  dir: "director",
  hr: "human resources",
  asst: "assistant",
  exec: "executive",
  eng: "engineer",
  acct: "account",
};

export function normalizeJobTitle(value: string | null | undefined): string | null {
  const cleaned = blankToNull(value ?? null);
  if (!cleaned) return null;
  const spaced = collapseWhitespace(cleaned.replace(/&/g, " and ").replace(/[/,|]+/g, " ").replace(/\./g, " "));
  const expanded = spaced
    .split(" ")
    .filter(Boolean)
    .flatMap((token) => {
      const replacement = ABBREVIATIONS[token.toLowerCase()];
      return replacement ? replacement.split(" ") : [token];
    })
    .join(" ");
  return titleCaseWords(expanded);
}
