// SPDX-License-Identifier: Apache-2.0

// A calculated column's cells, read only, worked out from the row's other columns: a Calculated
// date's day and a Calculated duration's span.

import {
  builtInColumnNames,
  type Calculation,
  calculatedDay,
  calculatedEndDay,
  calculatedSpan,
  calculatedTeamSize,
  columnsReached,
  columnsUsed,
  type DaySource,
  daysBetween,
  type DurationUnit,
  type Field,
  isAddedColumnId,
  isBuiltInDay,
  type TeamCalculation,
  type Weekday,
  workingDaysBetween,
} from "@fathom/shared";
import type { CellChange, CellSource } from "./cell-kinds.tsx";
import { formatDay } from "./day-formats.ts";
import { cellDraftOf, liveRowDraft } from "./grid-drafts.ts";
import { amountText } from "./duration-cells.ts";
import { decimal, decimalTo, percentage } from "./numbers.ts";
import { teamSizeTip } from "./planning-columns.tsx";
import type { CellRecord, Column } from "./record-table.ts";
import { FilledIn } from "./status-mark.tsx";
import { Tipped } from "./table-tips.tsx";
import {
  followedIn,
  rowInputsOf,
  teamInputsOf,
  type TeamSources,
} from "./team-inputs.ts";
import { theWorkingDays, today } from "./today.ts";

// A record's values as they are live: those its draft changes from the draft, and the rest as the
// record holds them, or the draft's alone without the record.
function liveSource(
  draft: { changed: readonly string[]; live: CellSource },
  record: CellSource | undefined,
): CellSource {
  if (record === undefined) return draft.live;
  const merged = <Value,>(
    held: Readonly<Record<string, Value>> = {},
    live: Readonly<Record<string, Value>> = {},
  ) =>
    Object.fromEntries([
      ...Object.entries(held).filter(
        ([column]) => !draft.changed.includes(column),
      ),
      ...Object.entries(live),
    ]);
  return {
    ...record,
    // The record's own values the draft changes, such as People's own dates, as they are live.
    ...Object.fromEntries(
      draft.changed
        .filter((key) => !isAddedColumnId(key))
        // eslint-disable-next-line security/detect-object-injection -- one of the record's own values
        .map((key) => [key, draft.live[key]]),
    ),
    days: merged(record.days, draft.live.days),
    durations: merged(record.durations, draft.live.durations),
    efforts: merged(record.efforts, draft.live.efforts),
    numbers: merged(record.numbers, draft.live.numbers),
    linked: merged(record.linked, draft.live.linked),
  };
}

// A column's name, People's own dates' as their columns are named, or none for one not sent.
const columnName = (column: string, fields: readonly Field[]) =>
  isBuiltInDay(column)
    ? builtInColumnNames.get(column)
    : fields.find(({ id }) => id === column)?.name;

// What a start or end is called: its column's name, its day, or Today.
const sourceName = (source: DaySource, fields: readonly Field[]): string => {
  if ("column" in source) return columnName(source.column, fields) ?? "";
  return "day" in source ? formatDay(source.day) : "Today";
};

// How a Calculated duration's cells show its span in a unit other than calendar days, where its
// size isn't fixed: working days, counted on the calendar.
export type SpanShown<Rec> = (
  record: Rec,
  unit: DurationUnit,
  places: number,
) => string | undefined;

// Each record's worked-out value, kept while it, today and the working days are the same, since a
// table asks for every cell's value, words and mark each time it draws.
function keptFor<Source extends object, Value>(
  work: (source: Source) => Value,
): (source: Source) => Value {
  const kept = new WeakMap<
    Source,
    { day: string; days: readonly Weekday[]; value: Value }
  >();
  return (source) => {
    const day = today();
    const days = theWorkingDays();
    const found = kept.get(source);
    if (found?.day === day && found.days === days) return found.value;
    const value = work(source);
    kept.set(source, { day, days, value });
    return value;
  };
}

// What a Calculated end date was worked out from, such as Apr 1, 2027 + Effort with a 10% buffer ÷
// (3 × 6.4 h a working day).
function endDayTip(end: NonNullable<ReturnType<typeof calculatedEndDay>>) {
  const effort =
    end.bufferPercent === 0
      ? "Effort"
      : `Effort with a ${percentage(end.bufferPercent)} buffer`;
  return `${formatDay(end.first)} + ${effort} ÷ (${decimal(end.people)} × ${decimal(end.hoursEach)} h a working day)`;
}

// A team size's or end date's cells, worked out from the row with the planning settings, each with a
// tip saying what it was worked out from.
function teamColumn<Rec extends CellRecord, Change extends CellChange>(
  calculated: Column<Rec, Change>,
  calculation: TeamCalculation,
  fields: readonly Field[],
  team: TeamSources,
): { worked: Column<Rec, Change>; shownOf: (source: CellSource) => string } {
  const worked = keptFor((source: CellSource) => {
    const inputs = teamInputsOf(source, fields, team);
    if ("team" in calculation) {
      const end = calculatedEndDay(calculation, inputs, today(), team.settings);
      return end === undefined
        ? undefined
        : { value: end.day, words: formatDay(end.day), tip: endDayTip(end) };
    }
    const size = calculatedTeamSize(
      calculation,
      inputs,
      today(),
      team.settings,
    );
    return size === undefined
      ? undefined
      : {
          value: size.people.toString(),
          words: decimalTo(size.people, 1),
          tip: teamSizeTip(size),
        };
  });
  const valueOf = (source: CellSource) => worked(source)?.value ?? "";
  const shown = (record: Rec) => {
    const found = worked(record);
    return found === undefined ? null : (
      <Tipped tip={found.tip}>{found.words}</Tipped>
    );
  };
  return {
    worked: {
      ...calculated,
      value: valueOf,
      live: (draft, record) => valueOf(liveSource(draft, record)),
      content: shown,
    },
    shownOf: valueOf,
  };
}

// A column of a calculated type, its cells worked out from those of the columns it uses, whose
// drafts mark it only where they change what it shows, and never changed. A team size's or end date's
// cells stay empty without the planning settings.
export function calculatedColumn<
  Rec extends CellRecord,
  Change extends CellChange,
>(
  column: Column<Rec, Change>,
  calculation: Calculation,
  fields: readonly Field[],
  team?: TeamSources,
): Column<Rec, Change> & { spanShown?: SpanShown<Rec> } {
  const { worked, shownOf } = workedOutColumn(
    column,
    calculation,
    fields,
    team,
  );
  // Compared with the record live as its Live row has it, without a published draft under a
  // private change too. Another record's draft, or a private discard of a published one, holds
  // values other than the record's, so it marks as the columns it follows do.
  const keepsLive = keptFor(
    (record: Rec) =>
      record.draft?.action === "changed" &&
      record.draft.takesBack !== true &&
      cellDraftOf(record.cellDrafts, worked) === undefined &&
      shownOf(record) ===
        shownOf(liveSource(liveRowDraft(record.draft), record)),
  );
  return { ...worked, keepsLive };
}

function workedOutColumn<Rec extends CellRecord, Change extends CellChange>(
  column: Column<Rec, Change>,
  calculation: Calculation,
  fields: readonly Field[],
  team?: TeamSources,
): {
  worked: Column<Rec, Change> & { spanShown?: SpanShown<Rec> };
  // What a record's cell shows, as one string to compare with its live one's.
  shownOf: (source: CellSource) => string;
} {
  const calculated = {
    ...column,
    readOnly: true,
    // Every column it works out from, through others, as a draft of any changes it.
    changesWith: columnsReached(columnsUsed(calculation), followedIn(fields)),
  };
  if ("effort" in calculation) {
    return team === undefined
      ? { worked: { ...calculated, value: () => "" }, shownOf: () => "" }
      : teamColumn(calculated, calculation, fields, team);
  }
  if ("add" in calculation) {
    const worked = keptFor((source: CellSource) =>
      calculatedDay(
        calculation,
        rowInputsOf(source),
        today(),
        theWorkingDays(),
      ),
    );
    const dayOf = (source: CellSource) => {
      const day = worked(source);
      return day !== undefined && "day" in day ? day.day : "";
    };
    const shown = (record: Rec) => {
      const day = worked(record);
      if (day === undefined) return "";
      if ("day" in day) return formatDay(day.day);
      const from = columnName(day.from, fields);
      if (from === undefined) return "";
      const { amount, unit } = day.offset;
      const sign = amount < 0 ? "−" : "+";
      return (
        <FilledIn>{`${from} ${sign} ${String(Math.abs(amount))} ${unit}`}</FilledIn>
      );
    };
    return {
      worked: {
        ...calculated,
        value: dayOf,
        live: (draft, record) => dayOf(liveSource(draft, record)),
        content: shown,
        liveContent: shown,
      },
      // A day, or the offset an empty one's stand-in shows.
      shownOf: (source) => JSON.stringify(worked(source) ?? null),
    };
  }
  const { start, end } = calculation;
  const span = keptFor((source: CellSource) =>
    calculatedSpan(calculation, rowInputsOf(source), today()),
  );
  const daysOf = (source: CellSource) => {
    const days = span(source);
    return typeof days === "object"
      ? `${String(daysBetween(days.start, days.end) + 1)} d`
      : "";
  };
  return {
    worked: {
      ...calculated,
      value: daysOf,
      live: (draft, record) => daysOf(liveSource(draft, record)),
      status: (record) =>
        span(record) === "reversed"
          ? {
              words: `${sourceName(end, fields)} is before ${sourceName(start, fields)}`,
            }
          : undefined,
      spanShown: (record, unit, places) => {
        const days = span(record);
        return unit === "wd" && typeof days === "object"
          ? amountText(
              workingDaysBetween(days.start, days.end, theWorkingDays()),
              "wd",
              places,
            )
          : undefined;
      },
    },
    // Its length in each unit, or its warning.
    shownOf: (source) => {
      const days = span(source);
      return typeof days === "object"
        ? `${daysOf(source)} ${String(workingDaysBetween(days.start, days.end, theWorkingDays()))} wd`
        : String(days);
    },
  };
}
