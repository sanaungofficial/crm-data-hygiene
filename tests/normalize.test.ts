import { describe, expect, it } from "vitest";
import { normalizeDomain } from "../src/normalize/domain.js";
import { emailMatchKey, normalizeEmail } from "../src/normalize/email.js";
import { normalizeLocation } from "../src/normalize/location.js";
import { normalizePersonName } from "../src/normalize/name.js";
import { normalizePhone, toCountryCode } from "../src/normalize/phone.js";
import { normalizeCompanyName } from "../src/normalize/company-name.js";
import { normalizeJobTitle } from "../src/normalize/title.js";

describe("person names", () => {
  it("trims, drops honorifics, and title-cases", () => {
    const name = normalizePersonName("  dr. jordan   hale ", null);
    expect(name.firstName).toBe("Jordan");
    expect(name.lastName).toBe("Hale");
    expect(name.fullName).toBe("Jordan Hale");
  });

  it("keeps particles lower case and formats Mc and apostrophes", () => {
    expect(normalizePersonName("Ludwig", "van Beethoven").lastName).toBe("van Beethoven");
    expect(normalizePersonName("Mary", "mcdonald").lastName).toBe("McDonald");
    expect(normalizePersonName("Mary", "o'brien").lastName).toBe("O'Brien");
  });

  it("expands an unambiguous nickname only on the match name", () => {
    const name = normalizePersonName("Sam", "Okonkwo");
    expect(name.firstName).toBe("Sam");
    expect(name.matchName).toBe("samuel okonkwo");
    expect(normalizePersonName("Samira", "Okonkwo").matchName).toBe("samira okonkwo");
  });

  it("drops a generational suffix from the match name", () => {
    expect(normalizePersonName("Jordan", "Hale Jr.").lastName).toBe("Hale");
  });
});

describe("emails", () => {
  it("lowercases and folds gmail dots, googlemail, and plus tags into one key", () => {
    expect(emailMatchKey("Alex.Morgan+news@GoogleMail.com")).toBe("alexmorgan@gmail.com");
    expect(normalizeEmail(" Jordan.Hale@Northline.co ")?.email).toBe("jordan.hale@northline.co");
  });

  it("reads an address wrapped in a display name", () => {
    expect(normalizeEmail("Jordan Hale <jordan.hale@northline.co>")?.email).toBe("jordan.hale@northline.co");
  });

  it("rejects a value that is not an address", () => {
    expect(normalizeEmail("not an email")).toBeNull();
  });
});

describe("phones", () => {
  it("writes US and UK numbers as E.164", () => {
    const us = toCountryCode("US");
    const gb = toCountryCode("GB");
    expect(normalizePhone("(415) 555-0101", us)).toBe("+14155550101");
    expect(normalizePhone("+1 415 555 0101", us)).toBe("+14155550101");
    expect(normalizePhone("020 7946 0958", gb)).toBe("+442079460958");
    expect(normalizePhone("+44 20 7946 0958", us)).toBe("+442079460958");
  });

  it("leaves a value that cannot be dialed empty", () => {
    expect(normalizePhone("call the front desk", toCountryCode("US"))).toBeNull();
  });
});

describe("domains, titles, and locations", () => {
  it("strips scheme, www, and path from a domain", () => {
    expect(normalizeDomain("https://www.Northline.co/about")).toBe("northline.co");
    expect(normalizeDomain("WWW.LUMENFIELD.ORG")).toBe("lumenfield.org");
    expect(normalizeDomain("gmail.com")).toBeNull();
  });

  it("expands title abbreviations", () => {
    expect(normalizeJobTitle("VP of Coaching")).toBe("Vice President of Coaching");
    expect(normalizeJobTitle("Sr. Career Coach")).toBe("Senior Career Coach");
  });

  it("strips a trailing legal suffix from a company name", () => {
    expect(normalizeCompanyName("Pine and Co").matchName).toBe("pine and");
    expect(normalizeCompanyName("Bright Path Collective").matchName).toBe("bright path collective");
  });

  it("maps country and state aliases", () => {
    const us = normalizeLocation({ city: "oakland", state: "California", country: "U.S.A." });
    expect(us.countryCode).toBe("US");
    expect(us.stateCode).toBe("CA");
    expect(us.city).toBe("Oakland");
    const uk = normalizeLocation({ city: "London", state: null, country: "UK" });
    expect(uk.countryCode).toBe("GB");
    const dc = normalizeLocation({ city: "Washington", state: "District of Columbia", country: "United States" });
    expect(dc.stateCode).toBe("DC");
  });

  it("infers the United States only when the country is blank", () => {
    const inferred = normalizeLocation({ city: "Oakland", state: "CA", country: null });
    expect(inferred.countryCode).toBe("US");
    expect(inferred.stateCode).toBe("CA");
    const supplied = normalizeLocation({ city: "Belem", state: "PA", country: "Brasil" });
    expect(supplied.countryCode).toBeNull();
    expect(supplied.countryName).toBe("Brasil");
    expect(supplied.stateCode).toBeNull();
  });
});
