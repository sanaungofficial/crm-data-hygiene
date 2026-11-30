import { describe, expect, it } from "vitest";
import { defaultConfig } from "../src/config.js";
import { findCompanyDuplicates, findContactDuplicates } from "../src/dedupe/find.js";
import { scoreCompanyPair, scoreContactPair } from "../src/dedupe/score.js";
import { jaroWinkler, levenshtein, soundex } from "../src/dedupe/string-metrics.js";
import { loadLabeledDataset } from "../src/evaluate/dataset.js";
import { evaluateLabeledDataset } from "../src/evaluate/run.js";
import { normalizeCompany, normalizeContact } from "../src/normalize/record.js";
import { pairKey } from "../src/text.js";
import type { CompanyRecord, ContactRecord } from "../src/types.js";

const options = { defaultCountry: "US" };

function contact(partial: Partial<ContactRecord> & Pick<ContactRecord, "id">): ContactRecord {
  return {
    firstName: null,
    lastName: null,
    email: null,
    additionalEmails: [],
    phone: null,
    mobilePhone: null,
    jobTitle: null,
    companyName: null,
    companyDomain: null,
    website: null,
    city: null,
    state: null,
    country: "US",
    updatedAt: null,
    ...partial,
  };
}

function company(partial: Partial<CompanyRecord> & Pick<CompanyRecord, "id">): CompanyRecord {
  return {
    name: null,
    domain: null,
    phone: null,
    website: null,
    city: null,
    state: null,
    country: "US",
    updatedAt: null,
    ...partial,
  };
}

describe("string metrics", () => {
  it("measures edits, winkler similarity, and soundex", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("harborlane.com", "harborlne.com")).toBe(1);
    expect(jaroWinkler("jordan hale", "jordan hale")).toBe(1);
    expect(jaroWinkler("jordan hale", "jordan haley")).toBeGreaterThan(0.9);
    expect(soundex("Hale")).toBe("H400");
    expect(soundex("Haley")).toBe("H400");
    expect(soundex("Shah")).toBe("S000");
  });
});

describe("pair scoring", () => {
  it("scores an exact email above a similar name that shares nothing else", () => {
    const left = normalizeContact(
      contact({ id: "a", firstName: "Jordan", lastName: "Hale", email: "Jordan.Hale@Northline.co" }),
      options,
    );
    const right = normalizeContact(
      contact({ id: "b", firstName: "jordan", lastName: "Hale", email: "jordan.hale@northline.co" }),
      options,
    );
    const near = normalizeContact(
      contact({
        id: "c",
        firstName: "Jordan",
        lastName: "Haley",
        email: "jordan.haley@southline.co",
        companyDomain: "southline.co",
        phone: "214-555-0160",
      }),
      options,
    );
    expect(scoreContactPair(left, right).confidence).toBe(0.99);
    expect(scoreContactPair(left, right).reasons).toContain("exact_email");
    expect(scoreContactPair(left, near).confidence).toBeLessThan(0.85);
    expect(scoreContactPair(left, near).reasons).toEqual([]);
  });

  it("does not treat a shared office line as a duplicate when the names differ", () => {
    const left = normalizeContact(
      contact({ id: "a", firstName: "Jordan", lastName: "Hale", phone: "415-555-0100" }),
      options,
    );
    const right = normalizeContact(
      contact({ id: "b", firstName: "Priya", lastName: "Shah", phone: "(415) 555-0100" }),
      options,
    );
    expect(scoreContactPair(left, right).reasons).not.toContain("exact_phone");
    expect(scoreContactPair(left, right).confidence).toBeLessThan(0.85);
  });

  it("matches a one-character domain typo when the person name is the same", () => {
    const left = normalizeContact(
      contact({
        id: "a",
        firstName: "Casey",
        lastName: "Nguyen",
        email: "casey.nguyen@harborlane.com",
        companyDomain: "harborlane.com",
      }),
      options,
    );
    const right = normalizeContact(
      contact({
        id: "b",
        firstName: "Casey",
        lastName: "Nguyen",
        email: "casey.nguyen@harborlne.com",
        companyDomain: "harborlne.com",
      }),
      options,
    );
    const score = scoreContactPair(left, right);
    expect(score.confidence).toBeGreaterThanOrEqual(0.85);
    expect(score.reasons).toContain("fuzzy_name_and_email");
  });

  it("finds a company pair when the name and the domain each differ by one character", () => {
    const left = normalizeCompany(
      company({ id: "a", name: "Northline Careers", domain: "northlinecareers.com" }),
      options,
    );
    const right = normalizeCompany(
      company({ id: "b", name: "Northlne Careers", domain: "northlnecareers.com" }),
      options,
    );
    const score = scoreCompanyPair(left, right);
    expect(score.confidence).toBeGreaterThanOrEqual(0.85);
    const found = findCompanyDuplicates([left, right], 0.85);
    expect(found.map((pair) => pairKey(pair.a, pair.b))).toEqual([pairKey("a", "b")]);
  });

  it("keeps two companies with a shared name stem and different domains apart", () => {
    const lane = normalizeCompany(company({ id: "a", name: "Harbor Lane", domain: "harborlane.com" }), options);
    const labs = normalizeCompany(company({ id: "b", name: "Harbor Lane Labs", domain: "harborlanelabs.com" }), options);
    const oak = normalizeCompany(company({ id: "c", name: "Red Oak Careers", domain: "redoakcareers.com" }), options);
    const consulting = normalizeCompany(
      company({ id: "d", name: "Red Oak Consulting", domain: "redoakconsulting.com" }),
      options,
    );
    expect(scoreCompanyPair(lane, labs).confidence).toBeLessThan(0.85);
    expect(scoreCompanyPair(oak, consulting).confidence).toBeLessThan(0.85);
  });
});

describe("labeled dataset", () => {
  const dataset = loadLabeledDataset();

  it("predicts the labeled duplicate pairs and no others", () => {
    const report = evaluateLabeledDataset(dataset, defaultConfig());
    expect(report.contacts.falsePositiveKeys).toEqual([]);
    expect(report.contacts.falseNegativeKeys).toEqual([]);
    expect(report.companies.falsePositiveKeys).toEqual([]);
    expect(report.companies.falseNegativeKeys).toEqual([]);
    expect(report.overall.falsePositiveKeys).toEqual([]);
    expect(report.overall.falseNegativeKeys).toEqual([]);
  });

  it("lowers recall when the threshold keeps only exact email matches", () => {
    const config = defaultConfig();
    config.dedupe.threshold = 0.99;
    const strict = evaluateLabeledDataset(dataset, config);
    const standard = evaluateLabeledDataset(dataset, defaultConfig());
    expect(strict.overall.precision).toBe(1);
    expect(strict.overall.recall).toBeLessThan(standard.overall.recall);
    expect(strict.overall.truePositives).toBeLessThan(standard.overall.truePositives);
  });

  it("still finds an exact email pair through the block index", () => {
    const contacts = dataset.contacts.map((record) => normalizeContact(record, options));
    const pairs = findContactDuplicates(contacts, 0.85);
    expect(pairs.map((pair) => pairKey(pair.a, pair.b))).toContain(pairKey("c13", "c14"));
    const companies = dataset.companies.map((record) => normalizeCompany(record, options));
    const companyPairs = findCompanyDuplicates(companies, 0.85);
    expect(companyPairs.map((pair) => pairKey(pair.a, pair.b))).toContain(pairKey("co05", "co06"));
  });
});
