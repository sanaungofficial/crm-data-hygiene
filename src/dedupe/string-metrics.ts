export function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    const leftChar = left.charCodeAt(i - 1);
    for (let j = 1; j <= right.length; j += 1) {
      const cost = leftChar === right.charCodeAt(j - 1) ? 0 : 1;
      const insert = (current[j - 1] ?? 0) + 1;
      const remove = (previous[j] ?? 0) + 1;
      const replace = (previous[j - 1] ?? 0) + cost;
      current[j] = Math.min(insert, remove, replace);
    }
    previous = current;
  }
  return previous[right.length] ?? Math.max(left.length, right.length);
}

export function jaroWinkler(left: string, right: string): number {
  if (left === right) return 1;
  if (left.length === 0 || right.length === 0) return 0;

  const matchDistance = Math.max(0, Math.floor(Math.max(left.length, right.length) / 2) - 1);
  const leftMatches = new Array<boolean>(left.length).fill(false);
  const rightMatches = new Array<boolean>(right.length).fill(false);
  let matches = 0;

  for (let i = 0; i < left.length; i += 1) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, right.length);
    for (let j = start; j < end; j += 1) {
      if (rightMatches[j]) continue;
      if (left[i] !== right[j]) continue;
      leftMatches[i] = true;
      rightMatches[j] = true;
      matches += 1;
      break;
    }
  }

  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < left.length; i += 1) {
    if (!leftMatches[i]) continue;
    while (!rightMatches[k]) k += 1;
    if (left[i] !== right[k]) transpositions += 1;
    k += 1;
  }

  const jaro =
    (matches / left.length + matches / right.length + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  const prefixLimit = Math.min(4, left.length, right.length);
  while (prefix < prefixLimit && left[prefix] === right[prefix]) prefix += 1;
  return jaro + prefix * 0.1 * (1 - jaro);
}

const SOUNDEX_MAP: Readonly<Record<string, string>> = {
  b: "1",
  f: "1",
  p: "1",
  v: "1",
  c: "2",
  g: "2",
  j: "2",
  k: "2",
  q: "2",
  s: "2",
  x: "2",
  z: "2",
  d: "3",
  t: "3",
  l: "4",
  m: "5",
  n: "5",
  r: "6",
};

export function soundex(value: string): string {
  const letters = value.toLowerCase().replace(/[^a-z]/g, "");
  if (!letters) return "";
  const first = letters[0];
  if (!first) return "";
  let code = first.toUpperCase();
  let previous = SOUNDEX_MAP[first] ?? "";
  for (let i = 1; i < letters.length && code.length < 4; i += 1) {
    const char = letters[i];
    if (!char) continue;
    const mapped = SOUNDEX_MAP[char] ?? "";
    if (!mapped) {
      previous = "";
      continue;
    }
    if (mapped !== previous) code += mapped;
    previous = mapped;
  }
  return code.padEnd(4, "0");
}

export function sortTokens(value: string): string {
  return value.split(" ").filter(Boolean).sort().join(" ");
}
