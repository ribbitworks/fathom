// SPDX-License-Identifier: Apache-2.0

// An allocation's details, beside Capacity's Allocations: who and what it allocates, and its months,
// each run with its share, with Change and End under them; and End's form, asking for the last
// month alone.

import { ListActions } from "./short-list.tsx";
import {
  addToMonth,
  type AllocationMonths,
  changedSpans,
  type MonthSpan,
} from "@fathom/shared";
import { Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import type { Refusal } from "./api.ts";
import { formatMonth, formatMonthRange } from "./day-formats.ts";
import { MonthInput, monthNeeded } from "./day-input.tsx";
import { focusSoon } from "./focus.ts";
import { NewRecordPanel } from "./new-record-panel.tsx";
import { RecordPanel, RecordSection } from "./record-details.tsx";
import { Row, textRow } from "./record-detail-row.tsx";
import { noOthers } from "./record-table.ts";
import {
  DraftedItem,
  EmptyLive,
  EmptySide,
  MarkedItem,
  useBesideLive,
  useDraftView,
} from "./status-mark.tsx";
import { recordTableClasses } from "./page-styles.ts";
import type { DraftLike } from "./draft-marks.ts";
import type { Phrase } from "./phrase.tsx";

export type AllocationRun = MonthSpan & { percentage: number };

// An allocation's runs of months, from its first month on.
export const allocationRuns = (months: AllocationMonths): AllocationRun[] =>
  // A stop only ends the run before it, since against no allocation it changes nothing.
  changedSpans({}, months).filter(
    (run): run is AllocationRun => run.percentage !== null,
  );

// The run Change opens on, and the month it opens from: the run in force this month, from this
// month, or the next one, from its first; or, for an allocation that has ended, its last, as it was.
export function changeRun(
  runs: readonly AllocationRun[],
  currentMonth: string,
): { run: AllocationRun; from: string } | undefined {
  const current = runs.find(({ to }) => to === undefined || to >= currentMonth);
  if (current !== undefined) {
    return {
      run: current,
      from: current.from < currentMonth ? currentMonth : current.from,
    };
  }
  const last = runs.at(-1);
  return last && { run: last, from: last.from };
}

// Whether two runs of months share a month, either running on without end.
const overlap = (one: MonthSpan, other: MonthSpan) =>
  (one.to === undefined || other.from <= one.to) &&
  (other.to === undefined || one.from <= other.to);

// Whether a draft's change to some months touches a run: in months they share, or by stopping the run
// where it ends.
const touches = (
  run: MonthSpan,
  change: MonthSpan & { percentage: number | null },
) =>
  overlap(run, change) ||
  (change.percentage === null &&
    run.to !== undefined &&
    addToMonth(run.to, 1) === change.from);

// A run in words, such as "Nov 2026 to Jan 2027, 50%" or "From Nov 2026, 50%".
export const runWords = ({ from, to, percentage }: AllocationRun): string =>
  `${
    to === undefined ? `From ${formatMonth(from)}` : formatMonthRange(from, to)
  }, ${String(percentage)}%`;

// A run as a phrase, its percentage and months set apart, such as "50% from Dec 2026" or "25% in
// Mar 2027"; a run a draft stops reads as 0%.
export const runPhrase = ({
  from,
  to,
  percentage,
}: MonthSpan & { percentage: number | null }): Phrase => [
  { value: `${String(percentage ?? 0)}%` },
  ...(from === to
    ? [" in ", { value: formatMonth(from) }]
    : [
        " from ",
        { value: formatMonth(from) },
        ...(to === undefined ? [] : [" to ", { value: formatMonth(to) }]),
      ]),
];

// The ids of the buttons opening Change and End, which focus goes back to once they close.
export const changeButtonId = (id: string) => `${id}-change`;
export const endButtonId = (id: string) => `${id}-end`;

export function AllocationDetails({
  id,
  allocationId,
  title,
  person,
  work,
  team,
  months,
  live,
  before,
  draft,
  drafted,
  narrow,
  changes,
  saving,
  onChange,
  onEnd,
  onClose,
}: {
  id: string;
  allocationId: string;
  // The person and the work, such as "Amara Okafor: Usage Alerts".
  title: string;
  person: string;
  work: string;
  team: string | undefined;
  // The months as the Draft view shows them, and as they are live where a draft changes them.
  months: AllocationMonths;
  live: AllocationMonths | undefined;
  // The months the draft changes, the live ones or those of the draft a private change takes back.
  before: AllocationMonths;
  draft: DraftLike | undefined;
  // The months the draft gives, whichever months the Draft view shows.
  drafted: AllocationMonths | undefined;
  narrow: boolean;
  // Whether it can be changed and ended, as work that can be allocated.
  changes: boolean;
  // Whether a change is saving, which Change and End wait for.
  saving: boolean;
  onChange: () => void;
  onEnd: () => void;
  onClose: () => void;
}) {
  const runs = allocationRuns(months);
  const liveRuns = live === undefined ? [] : allocationRuns(live);
  const changed =
    draft === undefined || drafted === undefined
      ? []
      : changedSpans(before, drafted);
  const touched = (run: AllocationRun) =>
    changed.some((span) => touches(run, span));
  const bold = useBesideLive();
  // Under Live only, nothing beside an allocation a draft adds says what is live, so it says None.
  const noneLive = useDraftView() === "live" && runs.length === 0;
  return (
    <RecordPanel
      id={id}
      titleId={`${id}-title`}
      recordId={allocationId}
      title={title}
      narrow={narrow}
      draft={draft}
      onClose={onClose}
    >
      <RecordSection id={`${id}-details`} title="Details">
        <Row column={textRow("person", "Person")} value={person} />
        <Row column={textRow("work", "Work")} value={work} />
        {team !== undefined && (
          <Row column={textRow("team", "Feature team")} value={team} />
        )}
      </RecordSection>
      <RecordSection
        id={`${id}-months`}
        title="Months"
        body={
          <Stack gap="xs" align="flex-start">
            <Stack gap={2}>
              {runs.length === 0 && changed.length === 0 && (
                <Text component="span" c="dimmed">
                  None
                </Text>
              )}
              {runs.map((run) => (
                <div key={run.from}>
                  {/* A run the draft changes is marked with its dot, in bold beside live. */}
                  {touched(run) ? (
                    <DraftedItem draft={draft}>
                      <Text
                        component="span"
                        className={
                          bold ? recordTableClasses.changedValue : undefined
                        }
                      >
                        {runWords(run)}
                      </Text>
                    </DraftedItem>
                  ) : (
                    <Text component="span">{runWords(run)}</Text>
                  )}
                </div>
              ))}
              {/* Months a draft takes off or adds, with no run to mark, are its dot alone. */}
              {changed.length > 0 && !runs.some(touched) && (
                <div>
                  <DraftedItem draft={draft}>
                    {noneLive ? (
                      <Text component="span" c="dimmed">
                        None
                      </Text>
                    ) : (
                      <EmptySide />
                    )}
                  </DraftedItem>
                </div>
              )}
            </Stack>
            {live !== undefined && (
              <div>
                <MarkedItem tone="live">
                  {liveRuns.length === 0 ? (
                    <EmptySide />
                  ) : (
                    <Text component="span" size="sm" c="dimmed">
                      Live: {liveRuns.map(runWords).join("; ")}
                    </Text>
                  )}
                </MarkedItem>
                {liveRuns.length === 0 && <EmptyLive />}
              </div>
            )}
            {changes && runs.length > 0 && (
              <ListActions
                actions={[
                  {
                    label: "Change",
                    id: changeButtonId(id),
                    disabled: saving,
                    onClick: onChange,
                  },
                  {
                    label: "End",
                    id: endButtonId(id),
                    disabled: saving,
                    onClick: onEnd,
                  },
                ]}
              />
            )}
          </Stack>
        }
      />
    </RecordPanel>
  );
}

export function EndAllocationPanel({
  panelId,
  from,
  subtitle,
  narrow,
  saving,
  onEntered,
  onEnd,
  onCancel,
}: {
  panelId: string;
  // The month it opens on, such as the current one.
  from: string;
  subtitle: string;
  narrow: boolean;
  saving: boolean;
  // Told whether the month has changed, so leaving the form may ask first.
  onEntered: (entered: boolean) => void;
  // Saves the end, as a stop from the month after the last, given what to do with a refusal.
  onEnd: (stopFrom: string, refused: (refusal: Refusal) => boolean) => void;
  onCancel: () => void;
}) {
  const [last, setLast] = useState<string | undefined>(from);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const changed = last !== from;
  useEffect(() => {
    onEntered(changed);
  }, [changed, onEntered]);
  useEffect(() => {
    focusSoon(`${panelId}-last`);
  }, [panelId]);
  return (
    <NewRecordPanel
      panelId={panelId}
      title="End allocation"
      subtitle={subtitle}
      action="End"
      narrow={narrow}
      saving={saving}
      table={{
        recordProblem: () => undefined,
        request: () => last,
      }}
      columns={[]}
      shown={[]}
      kind="allocation"
      values={{}}
      others={noOthers}
      unfinished={false}
      withRefused={() => {
        setTried(true);
        return last === undefined
          ? [{ column: "last", message: monthNeeded }]
          : [];
      }}
      onRefused={() => undefined}
      // Only once a whole month is typed, which withRefused asks for first.
      onAdd={(month = from) => {
        setProblem(undefined);
        // The server refuses only a month outside employment, which is this one.
        onEnd(addToMonth(month, 1), ({ reason }) => {
          setProblem(reason);
          focusSoon(`${panelId}-last`);
          return true;
        });
      }}
      onCancel={onCancel}
    >
      <MonthInput
        id={`${panelId}-last`}
        label="Last month"
        value={last}
        shown={tried}
        problem={problem}
        onChange={(month) => {
          setLast(month);
          setProblem(undefined);
        }}
      />
    </NewRecordPanel>
  );
}
