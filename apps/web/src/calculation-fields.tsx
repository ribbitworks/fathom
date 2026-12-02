// SPDX-License-Identifier: Apache-2.0

// A calculated column's Start, and the Add or End after it, in the column's dialog. Each is one of
// the table's columns, under their type's heading, or a value of its own: a fixed date or Today, or
// a fixed duration typed as a Duration cell's is. Today comes last, after the date columns.

import {
  type Calculation,
  type DaySource,
  durationRefusalWords,
  durationText,
  type Field,
  type LengthSource,
  mostSensitive,
  parseDuration,
  type Tier,
} from "@fathom/shared";
import { Select, TextInput } from "@mantine/core";
import { DayInput } from "./day-input.tsx";
import { wholeList } from "./theme.ts";

// What each field holds: a column's identifier, or "day", "today" or "length" for a value of its
// own, with the day or length typed for it.
export interface CalculationPicks {
  start: string;
  startDay: string | undefined;
  second: string;
  secondDay: string | undefined;
  length: string;
}

export const noPicks: CalculationPicks = {
  start: "",
  startDay: undefined,
  second: "",
  secondDay: undefined,
  length: "",
};

const fixedDay = "day";
const today = "today";
const fixedLength = "length";

const dayPick = (source: DaySource): [string, string | undefined] =>
  "column" in source
    ? [source.column, undefined]
    : "day" in source
      ? [fixedDay, source.day]
      : [today, undefined];

// What a column's calculation shows in the fields, or none for one without. A column the fields
// don't offer, as the reader isn't sent it, is left to be chosen again.
export function picksOf(
  calculation: Calculation | null | undefined,
  fields: readonly Field[],
): CalculationPicks {
  if (calculation === null || calculation === undefined) return noPicks;
  const offered = (pick: string) =>
    [fixedDay, today, fixedLength].includes(pick) ||
    fields.some(({ id }) => id === pick)
      ? pick
      : "";
  const [start, startDay] = dayPick(calculation.start);
  const picks = { ...noPicks, start: offered(start), startDay };
  if ("end" in calculation) {
    const [second, secondDay] = dayPick(calculation.end);
    return { ...picks, second: offered(second), secondDay };
  }
  const { add } = calculation;
  return "column" in add
    ? { ...picks, second: offered(add.column) }
    : { ...picks, second: fixedLength, length: durationText(add.length) };
}

const daySource = (
  pick: string,
  day: string | undefined,
): DaySource | undefined => {
  if (pick === today) return { today: true };
  if (pick === fixedDay) return day === undefined ? undefined : { day };
  return pick === "" ? undefined : { column: pick };
};

const typedLength = (typed: string) => parseDuration(typed, "d");

const lengthSource = (picks: CalculationPicks): LengthSource | undefined => {
  if (picks.second !== fixedLength) {
    return picks.second === "" ? undefined : { column: picks.second };
  }
  const read = typedLength(picks.length);
  return "duration" in read ? { length: read.duration } : undefined;
};

// The calculation the fields give a column of the type, or none while one is missing or refused.
export function calculationFrom(
  type: "calculated_date" | "calculated_duration",
  picks: CalculationPicks,
): Calculation | undefined {
  const start = daySource(picks.start, picks.startDay);
  if (start === undefined) return undefined;
  if (type === "calculated_date") {
    const add = lengthSource(picks);
    return add === undefined ? undefined : { start, add };
  }
  const end = daySource(picks.second, picks.secondDay);
  return end === undefined ? undefined : { start, end };
}

// The columns picked, whose classes the calculated column's must be at least as strict as.
export const columnsPicked = (picks: CalculationPicks): string[] =>
  [picks.start, picks.second].filter(
    (pick) => ![fixedDay, today, fixedLength, ""].includes(pick),
  );

// The class a calculated column takes as columns are picked: its own, or the strictest of theirs
// where that is stricter, since it shows their values.
export const classWithPicks = (
  own: Tier,
  picks: CalculationPicks,
  fields: readonly Field[],
): Tier =>
  mostSensitive([
    own,
    ...fields.flatMap(({ id, visibility }) =>
      columnsPicked(picks).includes(id) && visibility !== null
        ? [visibility]
        : [],
    ),
  ]);

// What the fields hold once the type changes between Calculated date and Calculated duration: the
// Start, but no longer an Add or End, which differ between them.
export const forOtherType = (picks: CalculationPicks): CalculationPicks => ({
  ...noPicks,
  start: picks.start,
  startDay: picks.startDay,
});

// What is wrong with a fixed duration typed, if anything.
export function lengthProblem(typed: string): string | undefined {
  if (typed.trim() === "") return "Duration needed";
  const read = typedLength(typed);
  return "refused" in read
    ? durationRefusalWords(read.refused, "Duration")
    : undefined;
}

const columnsOf = (
  fields: readonly Field[],
  type: "date" | "duration",
  heading: string,
) => {
  const items = fields
    .filter((field) => field.type === type && field.draft?.action !== "deleted")
    .map(({ id, name }) => ({ value: id, label: name }));
  return items.length === 0 ? [] : [{ group: heading, items }];
};

export function CalculationFields({
  type,
  fields,
  picks,
  tried,
  onPicks,
}: {
  type: "calculated_date" | "calculated_duration";
  // The table's other columns, whose Date and Duration columns are offered.
  fields: readonly Field[];
  picks: CalculationPicks;
  // Whether the dialog was submitted, so a missing field is named.
  tried: boolean;
  onPicks: (picks: CalculationPicks) => void;
}) {
  const days = [
    ...columnsOf(fields, "date", "Date columns"),
    { value: fixedDay, label: "A fixed date" },
    { value: today, label: "Today" },
  ];
  const adds = type === "calculated_date";
  const secondLabel = adds ? "Add" : "End";
  const needed = (pick: string, label: string) =>
    tried && pick === "" ? `${label} needed` : undefined;
  return (
    <>
      <Select
        {...wholeList}
        // A choice once made can only be changed for another, so each is always one.
        allowDeselect={false}
        label="Start"
        data={days}
        value={picks.start === "" ? null : picks.start}
        error={needed(picks.start, "Start")}
        onChange={(value) => {
          onPicks({ ...picks, start: String(value) });
        }}
      />
      {picks.start === fixedDay && (
        <DayInput
          label="Start date"
          value={picks.startDay}
          shown={tried}
          onChange={(day) => {
            onPicks({ ...picks, startDay: day });
          }}
        />
      )}
      <Select
        {...wholeList}
        allowDeselect={false}
        label={secondLabel}
        data={
          adds
            ? [
                ...columnsOf(fields, "duration", "Duration columns"),
                { value: fixedLength, label: "A fixed duration" },
              ]
            : days
        }
        value={picks.second === "" ? null : picks.second}
        error={needed(picks.second, secondLabel)}
        onChange={(value) => {
          onPicks({ ...picks, second: String(value) });
        }}
      />
      {picks.second === fixedDay && (
        <DayInput
          label="End date"
          value={picks.secondDay}
          shown={tried}
          onChange={(day) => {
            onPicks({ ...picks, secondDay: day });
          }}
        />
      )}
      {adds && picks.second === fixedLength && (
        <TextInput
          label="Duration"
          autoComplete="off"
          value={picks.length}
          error={tried ? lengthProblem(picks.length) : undefined}
          onChange={(event) => {
            onPicks({ ...picks, length: event.currentTarget.value });
          }}
        />
      )}
    </>
  );
}
