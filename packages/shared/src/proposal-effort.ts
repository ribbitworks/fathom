// SPDX-License-Identifier: Apache-2.0

// A proposal's features' total effort, which stands in for an Effort nobody typed, and is shown
// beside a typed one.

import { totalEffortHours } from "./effort.ts";

// The features whose efforts add up, with each one's, those with none left out, and their total,
// none when none has one.
export interface FeaturesEffort {
  hours: number | undefined;
  parts: { name: string; hours: number }[];
}

export function featuresEffort(
  featureIds: readonly string[],
  featuresById: ReadonlyMap<
    string,
    { name: string; estimateHours: number | null }
  >,
): FeaturesEffort {
  const parts = featureIds.flatMap((id) => {
    const feature = featuresById.get(id);
    return typeof feature?.estimateHours === "number"
      ? [{ name: feature.name, hours: feature.estimateHours }]
      : [];
  });
  return { hours: totalEffortHours(parts.map(({ hours }) => hours)), parts };
}
