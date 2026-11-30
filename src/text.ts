export function collapseWhitespace(value: string): string {
  return value.replace(/[\u00a0\u2000-\u200b]/g, " ").trim().replace(/\s+/g, " ");
}

export function lettersOnly(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, "");
}

export function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const collapsed = collapseWhitespace(value);
  return collapsed.length === 0 ? null : collapsed;
}

const SMALL_WORDS = new Set(["of", "and", "the", "for", "in", "on", "at", "to", "a", "an"]);

export function titleCaseWords(value: string): string {
  const tokens = value.split(/(\s+|-|')/);
  let wordIndex = 0;
  return tokens
    .map((token) => {
      if (token.length === 0 || token === " " || token === "-" || token === "'") return token;
      if (/^\s+$/.test(token)) return token;
      const lower = token.toLowerCase();
      const isFirst = wordIndex === 0;
      wordIndex += 1;
      if (!isFirst && SMALL_WORDS.has(lower)) return lower;
      if (lower.startsWith("mc") && lower.length > 2 && /^mc[a-z]/.test(lower)) {
        return `Mc${lower.charAt(2).toUpperCase()}${lower.slice(3)}`;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
}

export function uniqueStrings(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function updatedAtMillis(value: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
