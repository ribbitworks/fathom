// SPDX-License-Identifier: Apache-2.0

// A Calculated team size's or end date's fields in the column dialog: its Start, its End or Team
// size, and its Effort, each list grouped by the kind of column it offers.

import {
  type CalculatedType,
  type Field,
  holdsDays,
  leadsTo,
  lookupShowsSpan,
} from "@fathom/shared";
import { Select, TextInput } from "@mantine/core";
import {
  type CalculationPicks,
  DayField,
  type DayChoices,
  columnValues,
  fixedDayPick,
  fixedPeoplePick,
  grouped,
  neededWords,
  peopleTyped,
  todayPick,
} from "./calculation-fields.tsx";
import { useFieldsOf } from "./linkable-reads.ts";
import { followedIn } from "./team-inputs.ts";
import { wholeList } from "./theme.ts";

// A table's own column a team size or end date may work from, such as Start cycle, in the group its
// list names it under.
export interface OwnSpan {
  value: string;
  label: string;
  group: "Cycle columns" | "Month columns";
}

// What a table offers a team size or end date of its own: its cycles and months, and its own
// Effort, if it has one.
export interface TeamPlace {
  spans: readonly OwnSpan[];
  effort: { value: string; label: string } | undefined;
}

const named = (fields: readonly Field[]) =>
  fields.map(({ id, name }) => ({ value: id, label: name }));

const linkedTableOf = (lookup: Field, fields: readonly Field[]) =>
  fields.find(({ id }) => id === lookup.lookupVia)?.linkedTable ?? undefined;

// Whether a lookup shows a day, month or cycle of the records it links to, the linked tables'
// added columns given.
export const showsSpan = (
  lookup: Field,
  fields: readonly Field[],
  linkedFields: readonly Field[],
) =>
  lookupShowsSpan(
    linkedTableOf(lookup, fields),
    lookup.lookupShows,
    linkedFields.find(({ id }) => id === lookup.lookupShows)?.type,
  );

export function TeamFields({
  type,
  id,
  fields,
  place,
  picks,
  tried,
  onPicks,
}: {
  type: Extract<CalculatedType, "calculated_team_size" | "calculated_end_date">;
  // The column being changed, which no column it's offered may work from; none for a new one.
  id: string | undefined;
  // The table's columns, the one being changed among them.
  fields: readonly Field[];
  place: TeamPlace;
  picks: CalculationPicks;
  // Whether the dialog was submitted, so a missing field is named.
  tried: boolean;
  onPicks: (picks: CalculationPicks) => void;
}) {
  const live = fields.filter(
    (field) => field.id !== id && field.draft?.action !== "deleted",
  );
  const lookups = live.filter((field) => field.type === "lookup");
  const linkedFields = useFieldsOf([
    ...new Set(
      lookups.flatMap((lookup) => linkedTableOf(lookup, fields) ?? []),
    ),
  ]);
  // Never a column already working from this one, which would then work from itself.
  const offered = (field: Field) =>
    id === undefined || !leadsTo([field.id], followedIn(fields), id);
  const ofTypes = (...types: readonly string[]) =>
    named(live.filter((field) => types.includes(field.type) && offered(field)));
  const dateColumns = grouped(
    "Date columns",
    named(live.filter((field) => holdsDays(field.type) && offered(field))),
  );
  const singleDays = columnValues(dateColumns);
  const days: DayChoices = [
    ...(["Cycle columns", "Month columns"] as const).flatMap((group) =>
      grouped(
        group,
        place.spans.filter((span) => span.group === group),
      ),
    ),
    ...dateColumns,
    ...grouped(
      "Lookup columns",
      named(
        lookups.filter((lookup) => showsSpan(lookup, fields, linkedFields)),
      ),
    ),
    { value: fixedDayPick, label: "A fixed date" },
    { value: todayPick, label: "Today" },
  ];
  const peopleProblem =
    !tried || picks.team !== fixedPeoplePick
      ? undefined
      : picks.people.trim() === ""
        ? "People needed"
        : peopleTyped(picks.people) === undefined
          ? "People needs to be a number above 0"
          : undefined;
  return (
    <>
      <DayField
        label="Start"
        data={days}
        chosenElsewhere={
          type === "calculated_team_size" ? picks.second : undefined
        }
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
      {type === "calculated_team_size" && (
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
      <Select
        {...wholeList}
        allowDeselect={false}
        label="Effort"
        data={grouped("Effort columns", [
          ...(place.effort === undefined ? [] : [place.effort]),
          ...ofTypes("effort"),
        ])}
        value={picks.effort === "" ? null : picks.effort}
        error={neededWords(tried, picks.effort, "Effort")}
        onChange={(value) => {
          onPicks({ ...picks, effort: String(value) });
        }}
      />
      {type === "calculated_end_date" && (
        <>
          <Select
            {...wholeList}
            allowDeselect={false}
            label="Team size"
            data={[
              ...grouped("Number columns", ofTypes("number")),
              ...grouped(
                "Calculated team size",
                ofTypes("calculated_team_size"),
              ),
              { value: fixedPeoplePick, label: "A fixed number" },
            ]}
            value={picks.team === "" ? null : picks.team}
            error={neededWords(tried, picks.team, "Team size")}
            onChange={(value) => {
              onPicks({ ...picks, team: String(value) });
            }}
          />
          {picks.team === fixedPeoplePick && (
            <TextInput
              label="People"
              inputMode="decimal"
              autoComplete="off"
              value={picks.people}
              error={peopleProblem}
              onChange={(event) => {
                onPicks({ ...picks, people: event.currentTarget.value });
              }}
            />
          )}
        </>
      )}
    </>
  );
}
