// SPDX-License-Identifier: Apache-2.0

// A feature's or activity's hours on Allocations grouped by what each is allocated to: its effort,
// the hours its allocations give it over its span, what remains, and its team size against the
// people allocated.

import {
  type AllocatedFeature,
  type Allocation,
  hoursAllocated,
  isForecast,
  type Meaning,
  monthsBetween,
  peopleAllocated,
  remainingHours,
  type Show,
  type TeamGap,
  teamGap,
  type WorkEffort,
} from "@fathom/shared";
import { Text, VisuallyHidden } from "@mantine/core";
import { formatMonthRange } from "./day-formats.ts";
import { takenBackIn } from "./draft-marks.ts";
import { decimal, percentage, tenths } from "./numbers.ts";
import { recordTableClasses } from "./page-styles.ts";
import { spanEndWords, teamSizeTip } from "./planning-columns.tsx";
import { lengthWords } from "./schedules.ts";
import { tipAttribute } from "./table-tips.tsx";

// The percentages an allocation gives by month as the Draft menu shows them: as drafted, but for a
// rejected draft, while drafts show, and as approved otherwise.
function monthsShown(allocation: Allocation, show: Show) {
  const { draft } = allocation;
  if (show !== "drafts" || draft === undefined || takenBackIn(draft, show)) {
    return allocation.months;
  }
  return draft.action === "deleted" ? {} : draft.months;
}

// The months a work's allocations are counted over: from its span's first month, or each
// allocation's own first month without one, to its last month.
export interface Counted {
  from: string | null;
  to: string;
}

// The hours a feature's or activity's allocations give it, after focus, over the months counted, so
// they don't depend on how far the grid reaches.
export const allocatedHours = (
  allocations: readonly Allocation[],
  workId: string,
  counted: Counted,
  show: Show,
): number =>
  allocations.reduce((total, allocation) => {
    if (
      (allocation.featureId ?? allocation.activityId) !== workId ||
      allocation.hours === undefined
    ) {
      return total;
    }
    const percentages = monthsShown(allocation, show);
    const first = counted.from ?? Object.keys(percentages).sort().at(0);
    return first === undefined
      ? total
      : total +
          hoursAllocated(
            percentages,
            allocation.hours,
            monthsBetween(first, counted.to),
          );
  }, 0);

// A work's estimate, the hours it needs, its span and its team size, as the Draft menu shows them.
export const effortShown = (
  effort: NonNullable<AllocatedFeature["effort"]>,
  show: Show,
): WorkEffort =>
  show === "drafts" && effort.drafted !== undefined
    ? effort.drafted
    : effort.live;

// The months a work's allocations are counted over, as shown: its span, or each allocation's first
// month to its last month, or to the current month for work with no dates.
export function countedOver(
  effort: NonNullable<AllocatedFeature["effort"]>,
  show: Show,
  currentMonth: string,
): Counted {
  const { firstMonth, lastMonth } = effortShown(effort, show);
  return lastMonth === null
    ? { from: null, to: currentMonth }
    : { from: firstMonth, to: lastMonth };
}

// What Allocated was counted over, such as Apr 2027 to Sep 2027: its Start cycle, 27.2, to its
// Target cycle, 27.3.
function countedTip({ firstMonth, lastMonth, ends }: WorkEffort): string {
  if (ends === null || firstMonth === null || lastMonth === null) {
    return "From each allocation's first month to the work's end, or through this month without one";
  }
  const start = spanEndWords(ends.start);
  const end = spanEndWords(ends.end);
  // A cycle's name ends with a comma before what follows, as in its Start cycle, 27.2, to its...
  const pause = "cycle" in ends.start ? "," : "";
  const from =
    start === end ? `its ${end}` : `its ${start}${pause} to its ${end}`;
  return `${formatMonthRange(firstMonth, lastMonth)}: ${from}`;
}

const hours = (value: number) => `${decimal(value)} h`;

// How far a work's people fall short of its team size or go over it, as its label and figure, with
// both numbers in its tip: Short −0.4, Team size 2.9, 2.5 allocated.
export const gapWords = (gap: TeamGap, team: number, people: number) => ({
  label: "short" in gap ? "Short" : "Over",
  figure:
    "short" in gap ? `\u2212${tenths(gap.short)}` : `+${tenths(gap.over)}`,
  tip: `Team size ${tenths(team)}, ${tenths(people)} allocated`,
});

// Team size, the people allocated over the span, and how far they fall short of it or go over it,
// in red, for forecast work; none without a team size.
function TeamFacts({
  effort,
  allocated,
  meaning,
  monthHours,
}: {
  effort: WorkEffort;
  allocated: number;
  meaning: Meaning | null;
  monthHours: number | undefined;
}) {
  const { team, ends, firstMonth, lastMonth } = effort;
  if (
    team === null ||
    firstMonth === null ||
    lastMonth === null ||
    monthHours === undefined
  ) {
    return null;
  }
  const months = monthsBetween(firstMonth, lastMonth).length;
  const people = peopleAllocated(allocated, months, monthHours);
  if (people === undefined) return null;
  const gap = isForecast(meaning) ? teamGap(team.people, people) : undefined;
  const endsWith =
    ends === null || ends.end.field === "targetCycle"
      ? undefined
      : spanEndWords(ends.end);
  // Each tip is read aloud too, as only one tip shows on focus.
  const teamTip = teamSizeTip(team, endsWith);
  const peopleTip = `${hours(allocated)} \u00f7 (${lengthWords(months, "months")} \u00d7 ${hours(monthHours)})`;
  const gapShown =
    gap === undefined ? undefined : gapWords(gap, team.people, people);
  return (
    <>
      {"\u00a0· "}
      <span
        className={recordTableClasses.recordGroupFact}
        {...{ [tipAttribute]: teamTip }}
      >
        Team size {tenths(team.people)}
        <VisuallyHidden>{`, ${teamTip}`}</VisuallyHidden>
      </span>
      {"\u00a0· "}
      <span
        className={recordTableClasses.recordGroupFact}
        {...{ [tipAttribute]: peopleTip }}
      >
        Allocated {tenths(people)} {people === 1 ? "person" : "people"}
        <VisuallyHidden>{`, ${peopleTip}`}</VisuallyHidden>
      </span>
      {gap !== undefined && gapShown !== undefined && (
        <>
          {" "}
          <Text
            component="span"
            inherit
            c="red"
            className={recordTableClasses.recordGroupFact}
            {...{ [tipAttribute]: gapShown.tip }}
            data-gap={"short" in gap ? "short" : "over"}
          >
            {`${gapShown.label} ${gapShown.figure}`}
            <VisuallyHidden>{`, ${gapShown.tip.toLowerCase()}`}</VisuallyHidden>
          </Text>
        </>
      )}
    </>
  );
}

// After a feature's or activity's heading: Effort · Allocated · Remaining, then its team size against
// the people allocated. Remaining past what it needs reads in red with a minus sign, and None for
// done or cancelled work. Work with no estimate shows Allocated alone, and work the reader can't
// read none of it.
export function WorkFacts({
  work,
  allocated,
  show,
  bufferPercent = 0,
  monthHours,
}: {
  work: Pick<AllocatedFeature, "effort" | "unseen" | "meaning">;
  allocated: number;
  show: Show;
  // The planning settings' Default buffer, which the hours remaining include, named in their tip.
  bufferPercent?: number | undefined;
  // The hours a whole month gives, which the people allocated are worked out from.
  monthHours?: number | undefined;
}) {
  if (work.unseen === true || work.effort === undefined) return null;
  const effort = effortShown(work.effort, show);
  const { estimate, needed } = effort;
  const remaining = isForecast(work.meaning)
    ? remainingHours(needed, allocated)
    : undefined;
  // Only a figure remaining includes the buffer; read aloud too, as only one tip shows on focus.
  const bufferTip =
    remaining !== undefined && bufferPercent > 0
      ? `Includes a ${percentage(bufferPercent)} buffer`
      : undefined;
  const allocatedFact = (
    <span
      className={recordTableClasses.recordGroupFact}
      {...{
        [tipAttribute]: countedTip(effort),
      }}
    >
      Allocated {hours(allocated)}
    </span>
  );
  if (estimate === null) {
    return (
      <Text component="span" fz="sm" c="dimmed">
        {allocatedFact}
      </Text>
    );
  }
  return (
    <Text component="span" fz="sm" c="dimmed">
      <span className={recordTableClasses.recordGroupFact}>
        Effort {hours(estimate)}
      </span>
      {"\u00a0· "}
      {allocatedFact}
      {"\u00a0· "}
      <span
        className={recordTableClasses.recordGroupFact}
        {...(bufferTip === undefined ? {} : { [tipAttribute]: bufferTip })}
      >
        Remaining{" "}
        {remaining === undefined ? (
          "None"
        ) : remaining < 0 ? (
          <Text component="span" inherit c="red" data-over>
            {`\u2212${hours(-remaining)}`}
          </Text>
        ) : (
          hours(remaining)
        )}
        {bufferTip !== undefined && (
          <VisuallyHidden>{`, ${bufferTip.toLowerCase()}`}</VisuallyHidden>
        )}
      </span>
      <TeamFacts
        effort={effort}
        allocated={allocated}
        meaning={work.meaning}
        monthHours={monthHours}
      />
    </Text>
  );
}
