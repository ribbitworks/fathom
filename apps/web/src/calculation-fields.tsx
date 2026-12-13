// SPDX-License-Identifier: Apache-2.0

// A calculated column's Start, and the Add or End after it, in the column's dialog: a column, a
// fixed value, or Today, last.

import {
  builtInDayOf,
  builtInDays,
  type CalculatedType,
  type Calculation,
  type DataClasses,
  type DaySource,
  durationRefusalWords,
  durationText,
  type Field,
  type LengthSource,
  mostSensitive,
  type Permission,
  seesClass,
  parseDuration,
  type Tier,
  typedNumber,
} from "@fathom/shared";
import {
  type ComboboxItem,
  type ComboboxItemGroup,
  Input,
  Select,
} from "@mantine/core";
import { DayInput } from "./day-input.tsx";
import {
  chooseLengthUnit,
  readLength,
  splitLength,
  type TypedLength,
  typeLength,
  unitsOffered,
} from "./duration-cells.ts";
import { UnitField } from "./unit-field.tsx";
import { wholeList } from "./theme.ts";

// What each field holds: a column's identifier, or "day", "today", "length" or "people" for a value
// of its own, with the day, length or number of people typed for it. A team size's or end date's
// Effort and Team size are a column's identifier, or for Team size "people".
export interface CalculationPicks {
  start: string;
  startDay: string | undefined;
  second: string;
  secondDay: string | undefined;
  length: TypedLength;
  effort: string;
  team: string;
  people: string;
}

// One of a table's own dates a calculation may use, such as People's Start, with its class.
export interface OwnDay {
  value: string;
  label: string;
  tier: Tier;
}

// People's own Start and End, named as their columns are, each in its detail's class, those of a
// class the reader sees.
export const peopleOwnDays = (
  dataClasses: DataClasses,
  permissions: readonly Permission[],
): OwnDay[] =>
  builtInDays
    .map((key) => builtInDayOf(key, dataClasses))
    .filter(({ tier }) => seesClass(permissions, tier))
    .map(({ key, name, tier }) => ({ value: key, label: name, tier }));

export const noPicks: CalculationPicks = {
  start: "",
  startDay: undefined,
  second: "",
  secondDay: undefined,
  length: { text: "", unit: "d" },
  effort: "",
  team: "",
  people: "",
};

export const fixedDayPick = "day";
export const todayPick = "today";
const fixedLengthPick = "length";
export const fixedPeoplePick = "people";

const dayPick = (source: DaySource): [string, string | undefined] =>
  "column" in source
    ? [source.column, undefined]
    : "day" in source
      ? [fixedDayPick, source.day]
      : [todayPick, undefined];

// What a column's calculation shows in the fields, or none for one without. A column the fields
// don't offer, as the reader isn't sent it, is left to be chosen again. A table's own columns are
// those offered beside its added ones, such as People's own dates or a feature's Start cycle.
export function picksOf(
  calculation: Calculation | null | undefined,
  fields: readonly Field[],
  ownDays: readonly Pick<OwnDay, "value">[],
): CalculationPicks {
  if (calculation === null || calculation === undefined) return noPicks;
  const offered = (pick: string) =>
    [fixedDayPick, todayPick, fixedLengthPick, fixedPeoplePick].includes(
      pick,
    ) ||
    [
      ...fields.map(({ id }) => id),
      ...ownDays.map(({ value }) => value),
    ].includes(pick)
      ? pick
      : "";
  const [start, startDay] = dayPick(calculation.start);
  const picks = { ...noPicks, start: offered(start), startDay };
  if ("effort" in calculation) {
    const effort = offered(calculation.effort.column);
    if ("end" in calculation) {
      const [second, secondDay] = dayPick(calculation.end);
      return { ...picks, second: offered(second), secondDay, effort };
    }
    const { team } = calculation;
    return "column" in team
      ? { ...picks, effort, team: offered(team.column) }
      : {
          ...picks,
          effort,
          team: fixedPeoplePick,
          people: String(team.people),
        };
  }
  if ("end" in calculation) {
    const [second, secondDay] = dayPick(calculation.end);
    return { ...picks, second: offered(second), secondDay };
  }
  const { add } = calculation;
  return "column" in add
    ? { ...picks, second: offered(add.column) }
    : {
        ...picks,
        second: fixedLengthPick,
        length: splitLength(durationText(add.length), add.length.unit),
      };
}

export const daySource = (
  pick: string,
  day: string | undefined,
): DaySource | undefined => {
  if (pick === todayPick) return { today: true };
  if (pick === fixedDayPick) return day === undefined ? undefined : { day };
  return pick === "" ? undefined : { column: pick };
};

const lengthSource = (picks: CalculationPicks): LengthSource | undefined => {
  if (picks.second !== fixedLengthPick) {
    return picks.second === "" ? undefined : { column: picks.second };
  }
  const length = readLength(picks.length);
  return length === undefined ? undefined : { length };
};

// The number of people typed for a fixed team, or none while it isn't a number above 0.
export const peopleTyped = (typed: string): number | undefined => {
  const people = typedNumber(typed);
  return people !== undefined && people > 0 ? people : undefined;
};

// The calculation the fields give a column of the type, or none while one is missing or refused.
export function calculationFrom(
  type: CalculatedType,
  picks: CalculationPicks,
): Calculation | undefined {
  const start = daySource(picks.start, picks.startDay);
  if (start === undefined) return undefined;
  if (type === "calculated_team_size" || type === "calculated_end_date") {
    if (picks.effort === "") return undefined;
    const effort = { column: picks.effort };
    if (type === "calculated_team_size") {
      const end = daySource(picks.second, picks.secondDay);
      return end === undefined ? undefined : { start, end, effort };
    }
    if (picks.team !== fixedPeoplePick) {
      return picks.team === ""
        ? undefined
        : { start, effort, team: { column: picks.team } };
    }
    const people = peopleTyped(picks.people);
    return people === undefined
      ? undefined
      : { start, effort, team: { people } };
  }
  if (type === "calculated_date") {
    const add = lengthSource(picks);
    return add === undefined ? undefined : { start, add };
  }
  const end = daySource(picks.second, picks.secondDay);
  return end === undefined ? undefined : { start, end };
}

// The columns picked, whose classes the calculated column's must be at least as strict as.
export const columnsPicked = (picks: CalculationPicks): string[] =>
  [picks.start, picks.second, picks.effort, picks.team].filter(
    (pick) =>
      ![fixedDayPick, todayPick, fixedLengthPick, fixedPeoplePick, ""].includes(
        pick,
      ),
  );

// The class a calculated column takes as columns are picked: its own, or the strictest of theirs,
// People's own dates among them, where that is stricter, since it shows their values.
export const classWithPicks = (
  own: Tier,
  picks: CalculationPicks,
  fields: readonly Field[],
  ownDays: readonly OwnDay[],
): Tier =>
  mostSensitive([
    own,
    ...[
      ...fields.flatMap(({ id, visibility }) =>
        visibility === null ? [] : [{ id, tier: visibility }],
      ),
      ...ownDays.map(({ value, tier }) => ({ id: value, tier })),
    ].flatMap(({ id, tier }) =>
      columnsPicked(picks).includes(id) ? [tier] : [],
    ),
  ]);

// What the fields hold once the type changes between calculated types: the Start, but no longer the
// rest, which differ between them.
export const forOtherType = (picks: CalculationPicks): CalculationPicks => ({
  ...noPicks,
  start: picks.start,
  startDay: picks.startDay,
});

// What is wrong with a fixed duration typed, if anything.
export function lengthProblem(typed: string): string | undefined {
  if (typed.trim() === "") return "Duration needed";
  const read = parseDuration(typed, "d");
  return "refused" in read
    ? durationRefusalWords(read.refused, "Duration")
    : undefined;
}

// A list's columns under their heading, or nothing without any. Each keeps only its value and label,
// as a group of its own would otherwise be read into it.
export const grouped = (
  heading: string,
  items: readonly { value: string; label: string }[],
) =>
  items.length === 0
    ? []
    : [
        {
          group: heading,
          items: items.map(({ value, label }) => ({ value, label })),
        },
      ];

const columnsOf = (
  fields: readonly Field[],
  type: "date" | "duration",
  heading: string,
  own: readonly OwnDay[] = [],
) =>
  grouped(heading, [
    ...own,
    ...fields
      .filter(
        (field) => field.type === type && field.draft?.action !== "deleted",
      )
      .map(({ id, name }) => ({ value: id, label: name })),
  ]);

// What a field left empty says once the dialog is submitted, such as Start needed.
export const neededWords = (tried: boolean, pick: string, label: string) =>
  tried && pick === "" ? `${label} needed` : undefined;

// The choices of a day a calculation starts or ends on: columns in groups, then A fixed date and
// Today alone.
export type DayChoices = readonly (
  ComboboxItem | ComboboxItemGroup<ComboboxItem>
)[];

// The values of the columns in groups of choices, such as a dialog's Date columns.
export const columnValues = (choices: DayChoices): ReadonlySet<string> =>
  new Set(
    choices.flatMap((choice) =>
      "group" in choice ? choice.items.map(({ value }) => value) : [],
    ),
  );

// A single day can't be both a Start and an End, but a span, such as a cycle, can.
export const withoutChosen = (
  data: DayChoices,
  chosen: string | undefined,
  own: string,
  singleDays: ReadonlySet<string>,
): DayChoices =>
  chosen === undefined || chosen === own || !singleDays.has(chosen)
    ? data
    : data.flatMap((choice): DayChoices => {
        if (!("group" in choice)) return [choice];
        const items = choice.items.filter(({ value }) => value !== chosen);
        return items.length === 0 ? [] : [{ ...choice, items }];
      });

// A day a calculation starts or ends on, chosen from the list given, and for A fixed date the date
// typed under it.
export function DayField({
  label,
  data,
  chosenElsewhere,
  singleDays,
  pick,
  day,
  tried,
  onPick,
  onDay,
}: {
  label: string;
  data: DayChoices;
  // The column chosen in the other field, not offered here too if it is one of the single days.
  chosenElsewhere?: string | undefined;
  singleDays: ReadonlySet<string>;
  pick: string;
  day: string | undefined;
  // Whether the dialog was submitted, so a missing field is named.
  tried: boolean;
  onPick: (pick: string) => void;
  onDay: (day: string | undefined) => void;
}) {
  return (
    <>
      <Select
        {...wholeList}
        // A choice once made can only be changed for another, so each is always one.
        allowDeselect={false}
        label={label}
        data={withoutChosen(data, chosenElsewhere, pick, singleDays)}
        value={pick === "" ? null : pick}
        error={neededWords(tried, pick, label)}
        onChange={(value) => {
          onPick(String(value));
        }}
      />
      {pick === fixedDayPick && (
        <DayInput
          label={`${label} date`}
          value={day}
          shown={tried}
          onChange={onDay}
        />
      )}
    </>
  );
}

export function CalculationFields({
  type,
  fields,
  ownDays,
  picks,
  tried,
  onPicks,
}: {
  type: Extract<CalculatedType, "calculated_date" | "calculated_duration">;
  // The table's other columns, whose Date and Duration columns are offered, and its own dates.
  fields: readonly Field[];
  ownDays: readonly OwnDay[];
  picks: CalculationPicks;
  // Whether the dialog was submitted, so a missing field is named.
  tried: boolean;
  onPicks: (picks: CalculationPicks) => void;
}) {
  const dateColumns = columnsOf(fields, "date", "Date columns", ownDays);
  const singleDays = columnValues(dateColumns);
  const days: DayChoices = [
    ...dateColumns,
    { value: fixedDayPick, label: "A fixed date" },
    { value: todayPick, label: "Today" },
  ];
  const adds = type === "calculated_date";
  const secondLabel = adds ? "Add" : "End";
  const lengthError = tried ? lengthProblem(picks.length.text) : undefined;
  return (
    <>
      <DayField
        label="Start"
        data={days}
        chosenElsewhere={adds ? undefined : picks.second}
        singleDays={singleDays}
        pick={picks.start}
        day={picks.startDay}
        tried={tried}
        onPick={(start) => {
          onPicks({ ...picks, start });
        }}
        onDay={(startDay) => {
          onPicks({ ...picks, startDay });
        }}
      />
      {adds ? (
        <Select
          {...wholeList}
          allowDeselect={false}
          label={secondLabel}
          data={[
            ...columnsOf(fields, "duration", "Duration columns"),
            { value: fixedLengthPick, label: "A fixed duration" },
          ]}
          value={picks.second === "" ? null : picks.second}
          error={neededWords(tried, picks.second, secondLabel)}
          onChange={(value) => {
            onPicks({ ...picks, second: String(value) });
          }}
        />
      ) : (
        <DayField
          label="End"
          data={days}
          chosenElsewhere={picks.start}
          singleDays={singleDays}
          pick={picks.second}
          day={picks.secondDay}
          tried={tried}
          onPick={(second) => {
            onPicks({ ...picks, second });
          }}
          onDay={(secondDay) => {
            onPicks({ ...picks, secondDay });
          }}
        />
      )}
      {adds && picks.second === fixedLengthPick && (
        // The label and any problem are the wrapper's, so the menu lines up with the field.
        <Input.Wrapper label="Duration" error={lengthError}>
          <UnitField
            label="Duration"
            unit={picks.length.unit}
            units={unitsOffered}
            // The browser's own list would take Enter as adding the column.
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                event.target instanceof HTMLSelectElement
              ) {
                event.preventDefault();
              }
            }}
            onUnit={(unit) => {
              onPicks({
                ...picks,
                length: chooseLengthUnit(picks.length, unit),
              });
            }}
            field={
              <Input
                autoComplete="off"
                value={picks.length.text}
                error={lengthError !== undefined}
                onChange={(event) => {
                  onPicks({
                    ...picks,
                    length: typeLength(
                      event.currentTarget.value,
                      picks.length.unit,
                    ),
                  });
                }}
              />
            }
          />
        </Input.Wrapper>
      )}
    </>
  );
}
