import { pairKey } from "../text.js";

export type PairMetrics = {
  labeledPairs: number;
  predictedPairs: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  falsePositiveKeys: string[];
  falseNegativeKeys: string[];
};

export function measurePairs(
  predicted: ReadonlyArray<{ a: string; b: string }>,
  labeled: ReadonlyArray<readonly [string, string]>,
): PairMetrics {
  const predictedKeys = new Set(predicted.map((pair) => pairKey(pair.a, pair.b)));
  const labeledKeys = new Set(labeled.map(([left, right]) => pairKey(left, right)));
  let truePositives = 0;
  const falsePositiveKeys: string[] = [];
  const falseNegativeKeys: string[] = [];
  for (const key of predictedKeys) {
    if (labeledKeys.has(key)) truePositives += 1;
    else falsePositiveKeys.push(key);
  }
  for (const key of labeledKeys) {
    if (!predictedKeys.has(key)) falseNegativeKeys.push(key);
  }
  falsePositiveKeys.sort();
  falseNegativeKeys.sort();
  const falsePositives = falsePositiveKeys.length;
  const falseNegatives = falseNegativeKeys.length;
  return {
    labeledPairs: labeledKeys.size,
    predictedPairs: predictedKeys.size,
    truePositives,
    falsePositives,
    falseNegatives,
    precision: predictedKeys.size === 0 ? 1 : truePositives / predictedKeys.size,
    recall: labeledKeys.size === 0 ? 1 : truePositives / labeledKeys.size,
    falsePositiveKeys,
    falseNegativeKeys,
  };
}

export function formatMetricsLine(label: string, metrics: PairMetrics): string {
  return [
    `${label}`,
    `precision=${metrics.precision.toFixed(4)}`,
    `recall=${metrics.recall.toFixed(4)}`,
    `tp=${metrics.truePositives}`,
    `fp=${metrics.falsePositives}`,
    `fn=${metrics.falseNegatives}`,
    `labeled=${metrics.labeledPairs}`,
    `predicted=${metrics.predictedPairs}`,
  ].join(" ");
}
