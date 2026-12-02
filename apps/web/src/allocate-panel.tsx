// SPDX-License-Identifier: Apache-2.0

// New allocation, in the panel beside Capacity's Allocations: someone's share of a month, from a
// month on, of a feature or an activity, saved as its draft. The person is filled in; the work is
// picked from the features and activities, grouped, each with its feature team, and an activity's
// release or project, dimmed under it.

import { type AllocationChange, allocationPercentages } from "@fathom/shared";
import {
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import type { Refusal } from "./api.ts";
import { MonthInput } from "./day-input.tsx";
import { noOthers } from "./new-plan-record-panel.tsx";
import { NewRecordPanel } from "./new-record-panel.tsx";
import { wholeList } from "./theme.ts";

// A feature or an activity that can be allocated, as the picker offers it.
export interface WorkOption {
  value: string;
  label: string;
  description: string;
  group: "Features" | "Activities";
  kind: "featureId" | "activityId";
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
    works.filter((work) => work.draft?.action !== "created");
  const described = (...parts: (string | undefined)[]) =>
    parts.filter((part) => part !== undefined).join(", ");
  return [
    ...live(features).map((feature) => ({
      value: feature.id,
      label: feature.name,
      description: described(nameOf(featureTeams, feature.featureTeamId)),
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
      group: "Activities" as const,
      kind: "activityId" as const,
    })),
  ];
}

// The words the form's fields are refused with.
export const workNeeded = "Work needed";
export const lastBeforeFirst = "Choose a last month from the first month on";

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
export function allocationRequest(
  allocated: Allocated,
  works: readonly WorkOption[],
  entered: Entered,
): { change: AllocationChange } | { problems: Refused } {
  const work = works.find(({ value }) => value === entered.work);
  const problems: Refused = {
    ...(work === undefined ? { work: workNeeded } : {}),
  };
  if (work === undefined || entered.from === undefined) return { problems };
  if (entered.to !== undefined && entered.to < entered.from) {
    return { problems: { to: lastBeforeFirst } };
  }
  return {
    change: {
      ...(allocated.personId === undefined
        ? {}
        : { personId: allocated.personId }),
      ...(allocated.plannedHireId === undefined
        ? {}
        : { plannedHireId: allocated.plannedHireId }),
      [work.kind]: work.value,
      percentage: entered.percentage as AllocationChange["percentage"],
      from: entered.from,
      ...(entered.to === undefined ? {} : { to: entered.to }),
    },
  };
}

export function NewAllocationPanel({
  panelId,
  allocated,
  from,
  works,
  narrow,
  onAllocate,
  onCancel,
}: {
  panelId: string;
  allocated: Allocated;
  // The month it starts from, as the form opens.
  from: string;
  works: readonly WorkOption[];
  narrow: boolean;
  // Saves the change, given what to do with the server's refusal: name it under From, saying
  // whether the form is still shown to.
  onAllocate: (
    change: AllocationChange,
    refused: (refusal: Refusal) => boolean,
  ) => void;
  onCancel: () => void;
}) {
  const [entered, setEntered] = useState<Entered>({
    work: null,
    percentage: 100,
    from,
    to: undefined,
    typedFrom: true,
    typedTo: false,
  });
  const [problems, setProblems] = useState<Problems>({});
  // The cursor starts in Work, the first field to fill, the person being filled in.
  const workBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    workBox.current?.focus();
  }, []);
  const [tried, setTried] = useState(false);
  const enter = (changed: Partial<Entered>) => {
    setEntered((before) => ({ ...before, ...changed }));
  };
  const asked = allocationRequest(allocated, works, entered);
  return (
    <NewRecordPanel
      panelId={panelId}
      title="New allocation"
      narrow={narrow}
      saving={false}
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
      unfinished={
        (entered.typedFrom && entered.from === undefined) ||
        (entered.typedTo && entered.to === undefined)
      }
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
        onAllocate(change, ({ reason }) => {
          setProblems({ from: reason });
          return true;
        });
      }}
      onCancel={onCancel}
    >
      <Stack gap="md">
        <TextInput label="Person" value={allocated.name} readOnly />
        <Select
          {...wholeList}
          label="Work"
          ref={workBox}
          searchable
          data={(["Features", "Activities"] as const).flatMap((group) => {
            // Only each one's value and name, since an item's own group would read as a heading.
            const items = works
              .filter((work) => work.group === group)
              .map(({ value, label }) => ({ value, label }));
            return items.length === 0 ? [] : [{ group, items }];
          })}
          value={entered.work}
          error={problems.work}
          renderOption={({ option }) => (
            <div>
              <Text size="sm">{option.label}</Text>
              <Text size="xs" c="dimmed">
                {works.find(({ value }) => value === option.value)?.description}
              </Text>
            </div>
          )}
          onChange={(work) => {
            enter({ work });
            setProblems((before) => ({ ...before, work: undefined }));
          }}
        />
        <div>
          <Text component="span" size="sm" fw={500} id={`${panelId}-share`}>
            Percentage
          </Text>
          <SegmentedControl
            aria-labelledby={`${panelId}-share`}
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
          />
        </div>
        <MonthInput
          label="From"
          value={entered.from}
          shown={tried}
          problem={problems.from}
          onChange={(month, typed) => {
            enter({ from: month, typedFrom: typed });
          }}
        />
        <MonthInput
          label="To (optional)"
          value={entered.to}
          required={false}
          shown={tried}
          problem={problems.to}
          onChange={(month, typed) => {
            enter({ to: month, typedTo: typed });
          }}
        />
      </Stack>
    </NewRecordPanel>
  );
}
