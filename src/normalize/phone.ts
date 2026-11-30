import { getCountries, parsePhoneNumberFromString } from "libphonenumber-js";
import type { CountryCode } from "libphonenumber-js";
import { blankToNull } from "../text.js";

const KNOWN_COUNTRIES = new Set<string>(getCountries());

export function toCountryCode(value: string | null | undefined): CountryCode | undefined {
  if (!value) return undefined;
  const upper = value.trim().toUpperCase();
  if (!KNOWN_COUNTRIES.has(upper)) return undefined;
  return upper as CountryCode;
}

export function normalizePhone(
  value: string | null | undefined,
  defaultCountry: CountryCode | undefined,
): string | null {
  const cleaned = blankToNull(value ?? null);
  if (!cleaned) return null;
  const prepared = cleaned.replace(/^tel:/i, "").trim();
  try {
    const parsed = parsePhoneNumberFromString(prepared, defaultCountry);
    if (!parsed || !parsed.isPossible()) return null;
    return parsed.format("E.164");
  } catch {
    return null;
  }
}
