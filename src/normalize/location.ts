import { AU_REGIONS, CA_REGIONS, COUNTRIES, lookupGeo, US_STATES } from "./geo-data.js";
import type { GeoName } from "./geo-data.js";
import { blankToNull, titleCaseWords } from "../text.js";

export type NormalizedLocation = {
  city: string | null;
  stateCode: string | null;
  stateName: string | null;
  countryCode: string | null;
  countryName: string | null;
};

function regionResult(match: GeoName | null, raw: string | null): {
  stateCode: string | null;
  stateName: string | null;
} {
  if (match) return { stateCode: match.code, stateName: match.name };
  return { stateCode: null, stateName: raw ? titleCaseWords(raw) : null };
}

export function normalizeLocation(input: {
  city: string | null;
  state: string | null;
  country: string | null;
}): NormalizedLocation {
  const cityRaw = blankToNull(input.city);
  const stateRaw = blankToNull(input.state);
  const countryRaw = blankToNull(input.country);
  let country = lookupGeo(COUNTRIES, countryRaw);
  const usState = lookupGeo(US_STATES, stateRaw);

  // A blank country can be inferred from a US state. An unrecognized country stays as given.
  if (!country && !countryRaw && usState) {
    country = lookupGeo(COUNTRIES, "US");
  }

  let region: { stateCode: string | null; stateName: string | null };
  if (country?.code === "US") {
    region = regionResult(usState, stateRaw);
  } else if (country?.code === "CA") {
    region = regionResult(lookupGeo(CA_REGIONS, stateRaw), stateRaw);
  } else if (country?.code === "AU") {
    region = regionResult(lookupGeo(AU_REGIONS, stateRaw), stateRaw);
  } else {
    region = regionResult(null, stateRaw);
  }

  return {
    city: cityRaw ? titleCaseWords(cityRaw) : null,
    stateCode: region.stateCode,
    stateName: region.stateName,
    countryCode: country?.code ?? null,
    countryName: country?.name ?? (countryRaw ? titleCaseWords(countryRaw) : null),
  };
}
