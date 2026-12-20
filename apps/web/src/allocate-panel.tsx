// SPDX-License-Identifier: Apache-2.0

// New allocation, beside Capacity's Allocations: someone's monthly share of a feature or an activity
// from a month on, saved as its draft. The work is picked from features and activities, grouped,
// each with its feature team, and an activity's release or project dimmed under it.

import {
  type AllocationChange,
  type AllocationMonths,
  allocationPercentages,
  changedSpans,
  lastBeforeFirst,
  withChange,
} from "@fathom/shared";
import { formatMonth } from "./day-formats.ts";
import {
  type ComboboxParsedItemGroup,
  type ComboboxParsedItem,
  Loader,
  SegmentedControl,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import type { Refusal } from "./api.ts";
import { OptionWords } from "./choice-picker.tsx";
import { composingWord } from "./composing.ts";
import { MonthInput, monthNeeded, monthProblem } from "./day-input.tsx";
import { focusSoon } from "./focus.ts";
import { matchingGroups } from "./matching-options.ts";
import { NewRecordPanel } from "./new-record-panel.tsx";
import { Row, textRow } from "./record-detail-row.tsx";
import classes from "./record-details.module.css";
import { noOthers } from "./record-table.ts";
import { type Editing, labelId } from "./record-editing.tsx";
import type { EmploymentAhead } from "./allocation-rows.ts";
import { notYetLive } from "./draft-marks.ts";

// A feature or an activity that can be allocated, as the picker offers it.
export interface WorkOption {
  value: string;
  label: string;
  description: string;
  group: "Features" | "Activities";
  kind: "featureId" | "activityId";
  team?: string | undefined;
}

interface Named {
  id: string;
  name: string;
}

interface PlanWork extends Named {
  featureTeamId: string | null;
  draft?: { action: string } | undefined;
}

// The features and activities that can be allocated, features first: every one but those only
// drafted to be added, which the server refuses. Each is described by its feature team, and an
// activity by its release or project first.
export function workOptions({
  features,
  activities,
  featureTeams,
  owners,
}: {
  features: readonly PlanWork[];
  activities: readonly (PlanWork & {
    releaseId: string | null;
    projectId: string | null;
  })[];
  featureTeams: readonly Named[];
  // Releases and projects, by ID.
  owners: readonly Named[];
}): WorkOption[] {
  const nameOf = (named: readonly Named[], id: string | null) =>
    named.find((each) => each.id === id)?.name;
  const live = <Work extends PlanWork>(works: readonly Work[]) =>
    works.filter((work) => !notYetLive(work.draft));
  const described = (...parts: (string | undefined)[]) =>
    parts.filter((part) => part !== undefined).join(", ");
  return [
    ...live(features).map((feature) => ({
      value: feature.id,
      label: feature.name,
      description: described(nameOf(featureTeams, feature.featureTeamId)),
      team: nameOf(featureTeams, feature.featureTeamId),
      group: "Features" as const,
      kind: "featureId" as const,
    })),
    ...live(activities).map((activity) => ({
      value: activity.id,
      label: activity.name,
      description: described(
        nameOf(owners, activity.releaseId ?? activity.projectId),
        nameOf(featureTeams, activity.featureTeamId),
      ),
      team: nameOf(featureTeams, activity.featureTeamId),
      group: "Activities" as const,
      kind: "activityId" as const,
    })),
  ];
}

// The words the form's fields are refused with.
export const workNeeded = "Work needed";

// The form's rows, drawn as every New form's are, each field open beside its label, naming its
// own problem under it.
const personRow = textRow("person", "Person");
const workRow = textRow("work", "Work");
const percentageRow = textRow("percentage", "Percentage");
const fromRow = textRow("from", "From");
const toRow = textRow("to", "To", { optional: true });

const field = (editor: ReactNode): Editing => ({
  scope: "new-record",
  open: true,
  editor,
  problem: undefined,
});

// Who is being allocated: a person or a planned hire, by name.
export interface Allocated {
  name: string;
  personId?: string | undefined;
  plannedHireId?: string | undefined;
}

interface Entered {
  work: string | null;
  percentage: number;
  from: string | undefined;
  to: string | undefined;
  // Whether a month is typed but not whole yet.
  typedFrom: boolean;
  typedTo: boolean;
}

type Field = "work" | "from" | "to";

// What the form's fields are refused with, as Add finds them.
type Refused = Partial<Record<Field, string>>;

// What each field shows under it, cleared once it changes.
type Problems = Partial<Record<Field, string | undefined>>;

// What the form holds, as the change it asks for, or why it can't be asked yet.
// Refuses work already allocated at the share asked, from the month its run starts, which adding it
// again would change nothing of.
export const alreadyAllocated = (
  work: string,
  percentage: number,
  from: string,
) =>
  `Already allocated to ${work} at ${String(percentage)}% from ${formatMonth(from)}`;

export function allocationRequest(
  allocated: Allocated,
  works: readonly WorkOption[],
  entered: Entered,
  // The months of the work the person already holds, as their drafts leave them, by work.
  held: ReadonlyMap<string, AllocationMonths> = new Map(),
): { change: AllocationChange } | { problems: Refused } {
  const work = works.find(({ value }) => value === entered.work);
  const problems: Refused = {
    ...(work === undefined ? { work: workNeeded } : {}),
    ...(entered.from === undefined
      ? { from: entered.typedFrom ? monthProblem : monthNeeded }
      : {}),
    ...(entered.typedTo && entered.to === undefined
      ? { to: monthProblem }
      : {}),
  };
  if (
    work === undefined ||
    entered.from === undefined ||
    problems.to !== undefined
  ) {
    return { problems };
  }
  if (entered.to !== undefined && entered.to < entered.from) {
    return { problems: { to: lastBeforeFirst } };
  }
  const change = {
    ...allocationIds(allocated, work),
    percentage: entered.percentage as AllocationChange["percentage"],
    from: entered.from,
    ...(entered.to === undefined ? {} : { to: entered.to }),
  };
  const months = held.get(work.value);
  if (
    months !== undefined &&
    changedSpans(months, withChange(months, change)).length === 0
  ) {
    // The run it's already in starts on the last month the allocation names up to the one asked.
    const since = Object.keys(months).reduce(
      (last, month) => (month <= change.from && month > last ? month : last),
      "",
    );
    return {
      problems: {
        work: alreadyAllocated(work.label, entered.percentage, since),
      },
    };
  }
  return { change };
}

// Whom and what an allocation change is for.
export const allocationIds = (
  allocated: Allocated,
  { kind, value }: Pick<WorkOption, "kind" | "value">,
) => ({
  ...(allocated.personId === undefined ? {} : { personId: allocated.personId }),
  ...(allocated.plannedHireId === undefined
    ? {}
    : { plannedHireId: allocated.plannedHireId }),
  [kind]: value,
});

// Whether anything has been entered beyond what the form opened with, so leaving it asks first.
export const enteredAny = (entered: Entered, opened: Entered): boolean =>
  entered.work !== opened.work ||
  entered.percentage !== opened.percentage ||
  entered.from !== opened.from ||
  entered.to !== opened.to ||
  entered.typedTo !== opened.typedTo;

const allPercent = 100;

// An allocation as Change opens on it: its work, the share and months of the run changed.
export interface Changing {
  work: string;
  percentage: number;
  to: string | undefined;
}

// A work option's words, as every list of choices draws them.
const describedOf = (value: string, works: readonly WorkOption[]) => {
  // Each option drawn is one of the works.
  const work = works.find((each) => each.value === value) as WorkOption;
  return { label: work.label, description: work.description || undefined };
};

// The work whose name or description holds the words typed, under its group's heading.
function filteredWork(
  options: ComboboxParsedItem[],
  search: string,
  works: readonly WorkOption[],
): ComboboxParsedItem[] {
  // The list is always of groups, as the form gives it.
  return matchingGroups(
    options as ComboboxParsedItemGroup[],
    search,
    ({ value }) => describedOf(value, works),
  );
}

// The work to allocate to as read: the list once read, or still loading, or not read for a failure.
// How many frames Enter waits for the list to be drawn.
const framesToWait = 10;

// Enter takes the match highlighted, or else the first, once the list is drawn, as a cell's picker
// does. The list highlights its first match as it opens, though the Select's own Enter then finds
// none, and none is highlighted before it's drawn, as straight after a paste.
function firstMatchOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  const listId = event.currentTarget.getAttribute("aria-controls");
  if (
    event.key !== "Enter" ||
    composingWord(event) ||
    listId === null ||
    event.currentTarget.value.trim() === ""
  )
    return;
  event.preventDefault();
  let framesLeft = framesToWait;
  const attempt = () => {
    const options = [
      ...document.querySelectorAll<HTMLElement>(
        `#${CSS.escape(listId)} [data-combobox-option]:not([data-combobox-disabled])`,
      ),
    ];
    const chosen =
      options.find((option) => option.hasAttribute("data-combobox-selected")) ??
      options[0];
    if (chosen !== undefined) chosen.click();
    else if (framesLeft > 0) {
      framesLeft -= 1;
      requestAnimationFrame(attempt);
    }
  };
  attempt();
}

export type WorkRead = readonly WorkOption[] | "loading" | "failed";

export const workLoadProblem =
  "Fathom could not load the features and activities.";

const noWork: readonly WorkOption[] = [];

export function NewAllocationPanel({
  panelId,
  allocated,
  from,
  works,
  narrow,
  saving,
  onAllocate,
  onEntered,
  onCancel,
  changing,
  subtitle,
  held,
  ahead,
}: {
  // When the person's start or end is still to come, said under Person.
  ahead?: EmploymentAhead | undefined;
  // The months of the work the person already holds, which New allocation refuses to add again.
  held?: ReadonlyMap<string, AllocationMonths> | undefined;
  panelId: string;
  // What the form is for, under its title, such as the allocation Change changes.
  subtitle?: string | undefined;
  // For Change: the allocation's work and the run's share and last month, which the form opens on,
  // without Person or Work, the panel naming them.
  changing?: Changing | undefined;
  allocated: Allocated;
  // The month it starts from, as the form opens.
  from: string;
  works: WorkRead;
  narrow: boolean;
  // While the change is being saved, so Add can't send it again.
  saving: boolean;
  // Saves the change, given what to do with the server's refusal: name it under its month, saying
  // whether the form is still shown to.
  onAllocate: (
    change: AllocationChange,
    refused: (refusal: Refusal) => boolean,
  ) => void;
  // Told whether anything has been entered, so leaving the form may ask first.
  onEntered: (entered: boolean) => void;
  onCancel: () => void;
}) {
  const [opened] = useState<Entered>({
    work: changing?.work ?? null,
    percentage: changing?.percentage ?? allPercent,
    from,
    to: changing?.to,
    typedFrom: true,
    typedTo: changing?.to !== undefined,
  });
  const [entered, setEntered] = useState(opened);
  const [problems, setProblems] = useState<Problems>({});
  const hasEntered = enteredAny(entered, opened);
  useEffect(() => {
    onEntered(hasEntered);
  }, [hasEntered, onEntered]);
  const listed = typeof works === "string" ? noWork : works;
  const loading = works === "loading";
  // The cursor starts in Work, the first field to fill, the person being filled in, once the panel
  // has opened, at any width, and the work is read; or From, for a change.
  const changes = changing !== undefined;
  useEffect(() => {
    if (changes) focusSoon(`${panelId}-from`);
    else if (!loading) focusSoon(`${panelId}-work`);
  }, [panelId, changes, loading]);
  const [tried, setTried] = useState(false);
  const enter = (changed: Partial<Entered>) => {
    setEntered((before) => ({ ...before, ...changed }));
  };
  const asked = allocationRequest(allocated, listed, entered, held);
  return (
    <NewRecordPanel
      panelId={panelId}
      title={changing === undefined ? "New allocation" : "Change allocation"}
      action={changing === undefined ? "Add" : "Save"}
      subtitle={subtitle}
      narrow={narrow}
      saving={saving}
      table={{
        recordProblem: () => undefined,
        // Add asks for it only once nothing is refused, when the form holds a whole change.
        request: () => (asked as { change: AllocationChange }).change,
      }}
      columns={[]}
      shown={[]}
      kind="allocation"
      values={{}}
      others={noOthers}
      unfinished={false}
      withRefused={() => {
        setTried(true);
        return "problems" in asked
          ? Object.entries(asked.problems).map(([column, message]) => ({
              column,
              message,
            }))
          : [];
      }}
      onRefused={(found) => {
        setProblems(
          Object.fromEntries(
            found.map(({ column, message }) => [column, message]),
          ),
        );
      }}
      onAdd={(change) => {
        setProblems({});
        onAllocate(change, ({ reason, field }) => {
          // Only a refusal of a month names a field, From or To; any other, such as of the work, is
          // said in a notification.
          if (field === undefined) return false;
          const at = field === "to" ? "to" : "from";
          setProblems({ [at]: reason });
          // Once the form is no longer busy, which keeps focus out of it.
          focusSoon(`${panelId}-${at}`);
          return true;
        });
      }}
      onCancel={onCancel}
    >
      <dl className={classes.list}>
        {changing === undefined && (
          <Row column={personRow} value={allocated.name}>
            <Stack gap={0}>
              {allocated.name}
              {ahead?.starts !== undefined && (
                <Text size="sm" c="dimmed">
                  {/* A planned hire's month is the one it's expected, as the grid calls it. */}
                  {allocated.plannedHireId === undefined
                    ? "Starts"
                    : "Expected"}{" "}
                  {formatMonth(ahead.starts)}
                </Text>
              )}
              {ahead?.lastMonth !== undefined && (
                <Text size="sm" c="dimmed">
                  Last month {formatMonth(ahead.lastMonth)}
                </Text>
              )}
            </Stack>
          </Row>
        )}
        {changing === undefined && (
          <Row
            column={workRow}
            value=""
            editing={field(
              loading ? (
                <Loader size="sm" role="status" aria-label="Loading" />
              ) : (
                <Select
                  id={`${panelId}-work`}
                  aria-labelledby={labelId(workRow, "new-record")}
                  searchable
                  // Once something is typed, the first match is chosen by Enter, as in every list.
                  selectFirstOptionOnChange
                  onKeyDown={firstMatchOnEnter}
                  // Enter's choice may be clicked by the Select too, which mustn't take it away again.
                  allowDeselect={false}
                  data={(["Features", "Activities"] as const).flatMap(
                    (group) => {
                      // Only each one's value and name, since an item's own group would read as a heading.
                      const items = listed
                        .filter((work) => work.group === group)
                        .map(({ value, label }) => ({ value, label }));
                      return items.length === 0 ? [] : [{ group, items }];
                    },
                  )}
                  value={entered.work}
                  error={
                    problems.work ??
                    (works === "failed" ? workLoadProblem : undefined)
                  }
                  // Found by its name or what's under it, such as its feature team, as every list is.
                  filter={({ options, search }) =>
                    filteredWork(options, search, listed)
                  }
                  renderOption={({ option }) => (
                    <OptionWords option={describedOf(option.value, listed)} />
                  )}
                  onChange={(work) => {
                    enter({ work });
                    setProblems((before) => ({ ...before, work: undefined }));
                  }}
                />
              ),
            )}
          />
        )}
        <Row
          column={percentageRow}
          value=""
          editing={field(
            <SegmentedControl
              aria-labelledby={labelId(percentageRow, "new-record")}
              w="fit-content"
              display="flex"
              data={allocationPercentages.map((share) => ({
                value: String(share),
                label: `${String(share)}%`,
              }))}
              value={String(entered.percentage)}
              onChange={(share) => {
                enter({ percentage: Number(share) });
              }}
            />,
          )}
        />
        <Row
          column={fromRow}
          value=""
          editing={field(
            <MonthInput
              id={`${panelId}-from`}
              labelledBy={labelId(fromRow, "new-record")}
              value={entered.from}
              shown={tried}
              problem={problems.from}
              onChange={(month, typed) => {
                enter({ from: month, typedFrom: typed });
                setProblems((before) => ({ ...before, from: undefined }));
              }}
            />,
          )}
        />
        <Row
          column={toRow}
          value=""
          editing={field(
            <MonthInput
              id={`${panelId}-to`}
              labelledBy={labelId(toRow, "new-record")}
              value={entered.to}
              required={false}
              shown={tried}
              problem={problems.to}
              onChange={(month, typed) => {
                enter({ to: month, typedTo: typed });
                setProblems((before) => ({ ...before, to: undefined }));
              }}
            />,
          )}
        />
      </dl>
    </NewRecordPanel>
  );
}
