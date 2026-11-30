import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { loadConfig, parseConfig } from "../src/config.js";
import { loadLabeledDataset } from "../src/evaluate/dataset.js";
import { evaluateLabeledDataset } from "../src/evaluate/run.js";
import { labeledDatasetPath } from "../src/paths.js";

const BANNED = ["demo", "test set", "sample", "mock", "synthetic", "fictional", "fake", "toy", "dummy", "placeholder"];

describe("cli", () => {
  it("prints help and refuses evaluate --apply", async () => {
    let help = "";
    const helpCode = await main(["help"], {
      stdout: (message) => {
        help += message;
      },
      stderr: () => undefined,
    });
    expect(helpCode).toBe(0);
    expect(help).toContain("Dry-run is the default");
    let error = "";
    const code = await main(["evaluate", "--apply"], {
      stdout: () => undefined,
      stderr: (message) => {
        error += message;
      },
    });
    expect(code).toBe(1);
    expect(error).toContain("dry-run");
  });

  it("returns exit code 2 when a pull has no token", async () => {
    const previous = process.env.HUBSPOT_ACCESS_TOKEN;
    delete process.env.HUBSPOT_ACCESS_TOKEN;
    let error = "";
    const code = await main(["pull"], {
      stdout: () => undefined,
      stderr: (message) => {
        error += message;
      },
    });
    if (previous === undefined) delete process.env.HUBSPOT_ACCESS_TOKEN;
    else process.env.HUBSPOT_ACCESS_TOKEN = previous;
    expect(code).toBe(2);
    expect(error).toContain("HUBSPOT_ACCESS_TOKEN");
  });

  it("evaluates the labeled dataset and writes the audit log", async () => {
    const directory = mkdtempSync(join(tmpdir(), "crm-eval-"));
    let output = "";
    const code = await main(["evaluate", "--audit-dir", directory, "--run-id", "cli-evaluate"], {
      stdout: (message) => {
        output += message;
      },
      stderr: (message) => {
        output += message;
      },
    });
    expect(code).toBe(0);
    const report = evaluateLabeledDataset(loadLabeledDataset(), loadConfig());
    for (const line of report.lines) expect(output).toContain(line);
    const csv = readFileSync(join(directory, "cli-evaluate.csv"), "utf8");
    expect(csv).toContain("merge_proposed");
    expect(labeledDatasetPath().endsWith("fixtures/labeled-dataset.json")).toBe(true);
  });
});

describe("measured results", () => {
  it("publishes the precision and recall produced for the labeled dataset", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const report = evaluateLabeledDataset(loadLabeledDataset(), loadConfig());
    const header = `labeled_dataset contacts=${report.contactRecords} companies=${report.companyRecords} threshold=${report.threshold.toFixed(2)}`;
    expect(readme).toContain(header);
    for (const line of report.lines) expect(readme).toContain(line);
  });
});

describe("config", () => {
  it("rejects a threshold outside 0 to 1", () => {
    expect(() => parseConfig({ dedupe: { threshold: 2 } })).toThrow(/threshold/);
  });
});

describe("user-facing wording", () => {
  it("keeps banned wording out of the README, config, help, and labeled dataset", async () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const config = readFileSync(new URL("../crm-hygiene.config.json", import.meta.url), "utf8");
    const env = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
    const dataset = readFileSync(new URL("../fixtures/labeled-dataset.json", import.meta.url), "utf8");
    let help = "";
    await main(["help"], {
      stdout: (message) => {
        help += message;
      },
      stderr: () => undefined,
    });
    const haystack = [readme, config, env, dataset, help].join("\n").toLowerCase();
    for (const word of BANNED) {
      expect(haystack.includes(word), word).toBe(false);
    }
    expect(readme.toLowerCase()).toContain("labeled dataset");
  });
});
