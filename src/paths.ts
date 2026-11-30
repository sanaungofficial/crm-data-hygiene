import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

export function labeledDatasetPath(): string {
  return resolve(packageRoot(), "fixtures", "labeled-dataset.json");
}
