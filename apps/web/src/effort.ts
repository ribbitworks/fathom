// SPDX-License-Identifier: Apache-2.0

// Effort on screen: the conversions between its units, as the server keeps them for all of Fathom,
// each unit as a column offers it, and the hours behind an amount shown, in words.

import {
  type EffortConversions,
  type EffortUnit,
  effortConversionsSchema,
  effortUnits,
  type Field,
  monthsInQuarter,
} from "@fathom/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, forbidden, freshFor, getJson } from "./api.ts";
import { decimal } from "./numbers.ts";
import { type ColumnUnit, unitAmountWords } from "./table-view.ts";

export const effortConversionsQuery = queryOptions({
  queryKey: ["effort-conversions"],
  queryFn: async (): Promise<EffortConversions | null> => {
    try {
      return await getJson("/api/effort-conversions", effortConversionsSchema);
    } catch (error) {
      // Held as an answer, since a query with no data loads afresh for each new reader, which would
      // replace what the page shows.
      if (error instanceof ApiError && error.status === forbidden) return null;
      throw error;
    }
  },
});

// Whether any of the columns given is an Effort column, which needs the conversions to be shown in
// units other than hours.
export const holdsEffort = (
  fields: readonly Pick<Field, "type">[] | undefined,
): boolean => fields?.some(({ type }) => type === "effort") === true;

// The conversions the Effort columns among those given are shown in other units by, read only where
// there is one, or always where a page shows effort of its own. A role the server refuses them is
// shown effort in hours alone; any other failure is one the page says it couldn't load. A table
// already drawn never waits or fails, so gaining its first Effort column, which shows in hours until
// the conversions are read, loses nothing being typed.
export function useEffortConversions(
  fields: readonly Pick<Field, "type">[] | undefined,
  {
    always = false,
    table = "",
    read = true,
  }: {
    always?: boolean;
    // The table the columns are on, where the page shows one of several.
    table?: string;
    // Unless read, the conversions are taken as last read.
    read?: boolean;
  } = {},
): {
  conversions: EffortConversions | undefined;
  loading: boolean;
  failed: boolean;
  retry: () => void;
} {
  const needed = always || holdsEffort(fields);
  const query = useQuery({
    ...effortConversionsQuery,
    enabled: read && needed,
    staleTime: freshFor,
  });
  // The query is shared, so another reader's load or failure counts here only where needed.
  const missing = needed && query.data === undefined;
  const [drawnTable, setDrawnTable] = useState<string>();
  const drawn = fields !== undefined && (drawnTable === table || !missing);
  const nowDrawn = drawn ? table : undefined;
  if (nowDrawn !== drawnTable) setDrawnTable(nowDrawn);
  const holdsUp = missing && !drawn;
  return {
    conversions: query.data ?? undefined,
    loading: holdsUp && query.isPending,
    failed: holdsUp && query.isError,
    // Only a failed read is read again, since a refetch reads even where nothing needs them.
    retry: () => {
      if (query.isError) void query.refetch();
    },
  };
}

export const unitWords: Readonly<Record<EffortUnit, Omit<ColumnUnit, "key">>> =
  {
    hours: { label: "Hours", code: "h", name: "hours", one: "hour" },
    "person-days": {
      label: "Person-days",
      code: "PD",
      name: "person-days",
      one: "person-day",
    },
    "person-weeks": {
      label: "Person-weeks",
      code: "PW",
      name: "person-weeks",
      one: "person-week",
    },
    "person-months": {
      label: "Person-months",
      code: "PM",
      name: "person-months",
      one: "person-month",
    },
    "person-quarters": {
      label: "Person-quarters",
      code: "PQ",
      name: "person-quarters",
      one: "person-quarter",
    },
  };

type EffortColumnUnit = ColumnUnit & { key: EffortUnit };

const columnUnit = (unit: EffortUnit): EffortColumnUnit => ({
  key: unit,
  // The unit is one of the typed units, each a key of the table.
  // eslint-disable-next-line security/detect-object-injection
  ...unitWords[unit],
});

const [firstUnit, ...laterUnits] = effortUnits;

// Each unit of effort as a column offers it, in order, hours first.
export const effortColumnUnits: readonly [
  EffortColumnUnit,
  ...EffortColumnUnit[],
] = [columnUnit(firstUnit), ...laterUnits.map(columnUnit)];

// A unit's name in a column's menu, with the conversions behind it, such as Person-weeks (8h / PD,
// 5 days / PW), so the reader knows what an amount stands for.
export function unitLabel(
  unit: EffortColumnUnit,
  { hoursPerDay, daysPerWeek, daysPerMonth }: EffortConversions,
): string {
  const [hours] = effortColumnUnits;
  const dayCode = unitWords["person-days"].code;
  if (unit.key === hours.key) return unit.label;
  const inHours = unitAmountWords(decimal(hoursPerDay), hoursPerDay, hours);
  if (unit.key === "person-days") return `${unit.label} (${inHours})`;
  const days =
    unit.key === "person-weeks"
      ? daysPerWeek
      : daysPerMonth * (unit.key === "person-quarters" ? monthsInQuarter : 1);
  return `${unit.label} (${decimal(hoursPerDay)}${hours.code} / ${dayCode}, ${decimal(days)} ${days === 1 ? "day" : "days"} / ${unit.code})`;
}

// The hours behind an amount shown, in words, such as 316 hours, saying so when the amount shown
// was rounded up from them, such as 1 hour, rounded up.
export const hoursWords = (hours: number, roundedUp: boolean) =>
  `${unitAmountWords(decimal(hours), hours, effortColumnUnits[0])}${roundedUp ? ", rounded up" : ""}`;
