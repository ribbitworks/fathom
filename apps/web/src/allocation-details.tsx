// SPDX-License-Identifier: Apache-2.0

// An allocation's details, beside Capacity's Allocations: who and what it allocates, and its months,
// each run with its share, with Change and End under them; and End's form, asking for the last
// month alone.

import {
  addToMonth,
  type AllocationMonths,
  changedSpans,
  type MonthSpan,
} from "@fathom/shared";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import type { Refusal } from "./api.ts";
import { formatMonth } from "./day-formats.ts";
import { MonthInput, monthNeeded } from "./day-input.tsx";
import { focusSoon } from "./focus.ts";
import { NewRecordPanel } from "./new-record-panel.tsx";
import { RecordPanel, RecordSection } from "./record-details.tsx";
import { Row, textRow } from "./record-detail-row.tsx";
import { noOthers } from "./record-table.ts";
import { DraftedItem, MarkedItem } from "./status-mark.tsx";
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

// A run in words, such as "Nov 2026 to Jan 2027, 50%" or "From Nov 2026, 50%".
export const runWords = ({ from, to, percentage }: AllocationRun): string =>
  `${
    to === undefined
      ? `From ${formatMonth(from)}`
      : from === to
        ? formatMonth(from)
        : `${formatMonth(from)} to ${formatMonth(to)}`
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
  draft,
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
  draft: DraftLike | undefined;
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
  // The months a draft changes, where it changes the live ones.
  const changed = live === undefined ? [] : changedSpans(live, months);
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
              {runs.length === 0 ? (
                <div>
                  <DraftedItem draft={draft}>
                    <Text component="span" c="dimmed">
                      None
                    </Text>
                  </DraftedItem>
                </div>
              ) : (
                runs.map((run) => (
                  <div key={run.from}>
                    {/* A run holding months the draft changes is marked with its dot, in bold. */}
                    {changed.some((span) => overlap(run, span)) ? (
                      <DraftedItem draft={draft}>
                        <Text
                          component="span"
                          className={recordTableClasses.changedValue}
                        >
                          {runWords(run)}
                        </Text>
                      </DraftedItem>
                    ) : (
                      <Text component="span">{runWords(run)}</Text>
                    )}
                  </div>
                ))
              )}
            </Stack>
            {live !== undefined && (
              <div>
                <MarkedItem tone="live">
                  <Text component="span" size="sm" c="dimmed">
                    Live: {liveRuns.map(runWords).join("; ") || "None"}
                  </Text>
                </MarkedItem>
              </div>
            )}
            {changes && runs.length > 0 && (
              <Group gap="xs">
                <Button
                  id={changeButtonId(id)}
                  variant="default"
                  disabled={saving}
                  onClick={onChange}
                >
                  Change
                </Button>
                <Button
                  id={endButtonId(id)}
                  variant="default"
                  disabled={saving}
                  onClick={onEnd}
                >
                  End
                </Button>
              </Group>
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
