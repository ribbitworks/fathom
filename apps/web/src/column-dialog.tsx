// SPDX-License-Identifier: Apache-2.0

// The dialog for adding a column to a table or changing one.

import {
  calculationProblem,
  isCalculatedType,
  type ClassAccess,
  classNames,
  type Field,
  type FieldRequest,
  type DurationUnit,
  durationUnitSchema,
  type FieldType,
  fieldTypeSchema,
  columnNameField,
  isPlainText,
  newListNameField,
  type LinkedTable,
  linkedTablePolicies,
  linkedTableSchema,
  type List,
  listLengths,
  personLengths,
  plainTextNeeded,
  removedWhenApplied,
  type Tier,
  sameName,
} from "@fathom/shared";
import { Checkbox, Select, Stack, Text } from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ApiError } from "./api.ts";
import { Problem } from "./named-words.tsx";
import { focusRefusedSoon } from "./focus.ts";
import { addingLabel } from "./choice-picker.tsx";
import comboboxClasses from "./combobox.module.css";
import { CountedInput } from "./counted-input.tsx";
import { ColumnWaitingFact, ColumnWaitingNames } from "./column-waiting.tsx";
import { unitsOffered } from "./duration-cells.ts";
import { type NewChoice, NewListChoices } from "./new-list-choices.tsx";
import { listsQuery, nameProblem, nameTaken } from "./lists.ts";
import { removingColour, wholeList } from "./theme.ts";
import { ClassChoice } from "./move-class-dialog.tsx";
import type { ColumnPlace } from "./column-places.ts";
import {
  CalculationFields,
  type CalculationPicks,
  type OwnDay,
  calculationFrom,
  classWithPicks,
  forOtherType,
  picksOf,
} from "./calculation-fields.tsx";
import { TeamFields } from "./team-fields.tsx";
import { removalBlockedBy } from "./column-followers.ts";
import { ReasonedButton } from "./turned-off.tsx";
import { DialogActions } from "./dialog-actions.tsx";
import {
  LookupFields,
  recordColumnsOf,
  useLookupPicks,
} from "./lookup-fields.tsx";

const conflict = 409;

// The List picker's choice that drafts a new list with the column, which no list's ID can be.
const newListChoice = "new";

// Every type must be named, which the compiler checks, and is offered in this order; a new column
// starts on the first.
const typeNames: Record<FieldType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  duration: "Duration",
  effort: "Effort",
  flag: "Checkbox",
  choice: "Choice from a list",
  record: "Record",
  link: "Web link",
  note: "Note",
  files: "Files",
  calculated_date: "Calculated date",
  calculated_duration: "Calculated duration",
  calculated_team_size: "Calculated team size",
  calculated_end_date: "Calculated end date",
  lookup: "Lookup",
};

export const typesOffered = Object.entries(typeNames).map(
  ([option, label]) => ({
    value: fieldTypeSchema.parse(option),
    label,
  }),
);

const firstType = fieldTypeSchema.parse(typesOffered[0]?.value);

// Every table a Record column may link to, in the order offered, which the compiler checks names
// each.
const tableOrder: Readonly<Record<LinkedTable, number>> = {
  people: 1,
  features: 2,
  projects: 3,
  proposals: 4,
  customers: 5,
  milestones: 6,
  activities: 7,
  releases: 8,
  schedules: 9,
  feature_teams: 10,
  planned_hires: 11,
};

const tablesInDialog = linkedTableSchema.options.toSorted(
  // Each table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  (one, other) => tableOrder[one] - tableOrder[other],
);

// The tables a Record column may link to: those the role sees.
export const linkableTables = (access: ClassAccess): LinkedTable[] =>
  // Each table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  tablesInDialog.filter((linked) => linkedTablePolicies[linked].sees(access));

export const tablesOffered = (tables: readonly LinkedTable[]) =>
  tables.map((linked) => ({
    value: linked,
    // The table is one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    label: linkedTablePolicies[linked].name,
  }));

const fixedOverTime = "A column cannot start or stop changing over time";

export function ColumnDialog({
  place,
  field,
  fields,
  order,
  lists,
  onSaved,
  onDelete,
  onCancel,
  onBusy,
  onChanged,
  access,
  ownDays = [],
}: {
  place: Omit<ColumnPlace, "remove" | "moveClass" | "kept">;
  // The table's own dates a calculated column may use, such as People's Start and End.
  ownDays?: readonly OwnDay[];
  // The role's access, which decides whether and to which classes the column may be given, and the
  // tables it may link to.
  access: ClassAccess;
  // The column being changed; absent when adding one.
  field?: Field;
  fields: Field[];
  // The table's order of its columns, by which a removal turned off names the left-most follower.
  order: readonly string[];
  lists: List[];
  // Given the column as saved, and the change set it was saved in.
  onSaved: (saved: Field, changeSetId: string | null) => void;
  // Absent for those who may not remove the column.
  onDelete?: ((field: Field) => void) | undefined;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
  // Told whether anything shown differs from how the dialog opened, so leaving it may ask first.
  onChanged: (changed: boolean) => void;
}) {
  const [name, setName] = useState(field?.name ?? "");
  const [type, setType] = useState<FieldType>(field?.type ?? firstType);
  const [visibility, setVisibility] = useState<Tier>(
    field?.visibility ?? "general",
  );
  const [listId, setListId] = useState<string | null>(field?.listId ?? null);
  const [listName, setListName] = useState("");
  const [choices, setChoices] = useState<NewChoice[]>([]);
  // A choice being typed, not yet taken, which leaving the dialog would lose too.
  const [typingChoice, setTypingChoice] = useState("");
  // The list name last sent, so a refusal of it as taken no longer applies once the name changes.
  const [sentListName, setSentListName] = useState("");
  const [multiple, setMultiple] = useState(field?.multiple ?? false);
  const { firstLinked } = place;
  const [linkedTable, setLinkedTable] = useState<LinkedTable | undefined>(
    field?.linkedTable ?? firstLinked,
  );
  const recordColumns = recordColumnsOf(
    fields.filter((other) => other.id !== field?.id),
  );
  const { permissions } = access;
  // A team size or end date only where it can work: on a table with an Effort column, for those who
  // see the planning settings it is worked out with.
  const offersTeam =
    place.team !== undefined &&
    permissions.includes("configuration:view") &&
    (place.team.effort !== undefined ||
      fields.some(
        (other) => other.type === "effort" && other.draft?.action !== "deleted",
      ));
  // Record only where columns may link to records, and Lookup only where one does.
  const types = typesOffered.filter(
    ({ value }) =>
      place.offers(value) &&
      ((value !== "calculated_team_size" && value !== "calculated_end_date") ||
        offersTeam ||
        field?.type === value) &&
      (value !== "record" || firstLinked !== undefined) &&
      (value !== "lookup" ||
        recordColumns.length > 0 ||
        field?.type === "lookup"),
  );
  const tables = linkableTables(access);
  const [required, setRequired] = useState(field?.required ?? false);
  // Ticked to start with where it may be, as most of a person's details change over time.
  const [dated, setDated] = useState(field?.dated ?? true);
  const datedOffered = place.canChangeOverTime(type);
  // The unit a Duration column's bare number takes; weeks to start, as plans are mostly in weeks.
  const [unit, setUnit] = useState<DurationUnit>(field?.unit ?? "wk");
  const [picks, setPicks] = useState(
    picksOf(field?.calculation, fields, [
      ...ownDays,
      ...(place.team?.spans ?? []),
      ...(place.team?.effort === undefined ? [] : [place.team.effort]),
    ]),
  );
  const lookup = useLookupPicks({
    field,
    recordColumns,
    lists,
    access,
    liveOnly: place.savesAtOnce,
    chosen: type === "lookup",
  });
  const calculatedType = isCalculatedType(type) ? type : undefined;
  const calculation =
    calculatedType === undefined
      ? undefined
      : calculationFrom(calculatedType, picks);
  // A calculation that could never change, said at the dialog's foot, as it's about no one field.
  const calculationRefused =
    calculatedType === undefined || calculation === undefined
      ? undefined
      : calculationProblem(calculatedType, calculation);
  const classifies =
    !place.generalOnly &&
    permissions.includes("data:classify") &&
    (field === undefined || field.draft?.action === "created");
  const [tried, setTried] = useState(false);
  const choosePicks = (next: CalculationPicks) => {
    setPicks(next);
    // Only while Class is offered; otherwise the server says why a column is refused.
    if (classifies) {
      setVisibility(classWithPicks(visibility, next, fields, ownDays));
    }
  };
  const queryClient = useQueryClient();
  const shown = JSON.stringify({
    name,
    type,
    visibility,
    listId,
    linkedTable,
    multiple,
    required,
    dated,
    unit,
    picks,
    lookupPicks: lookup.picks,
    listName,
    choices,
    typingChoice,
  });
  const [opened] = useState(shown);
  const changed = shown !== opened;
  useEffect(() => {
    onChanged(changed);
  }, [changed, onChanged]);
  // The name last sent, so a refusal of it as taken no longer applies once the name changes.
  const [sentName, setSentName] = useState("");
  const saving = useMutation({
    mutationFn: (request: FieldRequest) =>
      field === undefined
        ? place.add(request)
        : place.change(field.id, request),
    onMutate: () => {
      onBusy(true);
    },
    onSettled: () => {
      onBusy(false);
    },
    onSuccess: ({ field: saved, changeSetId }, request) => {
      // The lists offered are read apart from the table, so a new list is read with them.
      if (request.newList !== undefined) {
        void queryClient.invalidateQueries({ queryKey: listsQuery.queryKey });
      }
      onSaved(saved, changeSetId);
    },
  });
  const taken = fields.some(
    (other) => other.id !== field?.id && sameName(other.name, name),
  );
  // A conflict for a name not taken by any column shown is about the column's values, which the
  // server explains.
  const refusedAsTaken =
    saving.error instanceof ApiError &&
    saving.error.status === conflict &&
    saving.error.field === columnNameField;
  const nameRefused = refusedAsTaken && sameName(sentName, name);
  const problem = isPlainText(name)
    ? nameProblem(
        name,
        personLengths.column,
        taken || nameRefused,
        nameTaken("column"),
      )
    : plainTextNeeded;
  const shownProblem = tried || name !== "" ? problem : undefined;
  // Retired lists, and lists drafted to be removed unless the removal was rejected, are not offered,
  // except the one the column already draws on. A list only drafted to be added is offered, and is
  // approved with the column.
  const offered = lists
    .filter((list) => !place.generalOnly || list.visibility === "general")
    .filter(
      (list) =>
        (!list.retired && !removedWhenApplied(list)) ||
        list.id === field?.listId,
    );
  const needsList = type === "choice" && listId === null;
  // Set only when the column is made.
  const datedAsked = field === undefined && datedOffered ? { dated } : {};
  const listProblem = tried && needsList ? "List needed" : undefined;
  // A new list drafted with the column, offered only on a table whose editors don't make lists.
  const offersNewList = place.newLists && field === undefined;
  const makesList = type === "choice" && listId === newListChoice;
  const listRefusedAsTaken =
    saving.error instanceof ApiError &&
    saving.error.status === conflict &&
    saving.error.field === newListNameField;
  const listNameProblem = makesList
    ? nameProblem(
        listName,
        listLengths.name,
        (listRefusedAsTaken && sameName(sentListName, listName)) ||
          lists.some((list) => sameName(list.name, listName)),
        nameTaken("list"),
      )
    : undefined;
  const choicesProblem =
    makesList && choices.length === 0 ? "Choices needed" : undefined;
  // A lookup whose Record column is hidden from the role keeps what it shows.
  const lookupShows = lookup.shown?.value ?? lookup.picks.shows;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        const form = event.currentTarget;
        if (
          problem !== undefined ||
          needsList ||
          listNameProblem !== undefined ||
          choicesProblem !== undefined ||
          (calculatedType !== undefined && calculation === undefined) ||
          calculationRefused !== undefined
        ) {
          focusRefusedSoon(form);
          return;
        }
        setSentName(name);
        setSentListName(listName);
        saving.mutate(
          type !== "choice"
            ? {
                name: name.trim(),
                type,
                visibility,
                ...(type === "record"
                  ? { linkedTable, multiple }
                  : { multiple: false }),
                required: place.canBeRequired(type) && required,
                ...(type === "duration" ? { unit } : {}),
                ...(calculation === undefined ? {} : { calculation }),
                ...(type === "lookup" &&
                lookup.picks.via !== null &&
                lookupShows !== null
                  ? { lookupVia: lookup.picks.via, lookupShows }
                  : {}),
                ...datedAsked,
              }
            : {
                name: name.trim(),
                type,
                // A choice column cannot be saved without its list, as checked above.
                ...(makesList
                  ? { newList: { name: listName.trim(), choices } }
                  : { listId: listId as string }),
                multiple,
                required,
                ...datedAsked,
              },
          {
            onError: () => {
              focusRefusedSoon(form);
            },
          },
        );
      }}
    >
      <Stack gap="md">
        <ColumnWaitingFact field={field} />
        <Stack gap={6}>
          <CountedInput
            label="Name"
            data-autofocus
            value={name}
            maximum={personLengths.column}
            error={shownProblem}
            onValue={setName}
          />
          <ColumnWaitingNames field={field} />
        </Stack>
        {/* Drop-down lists that open on Enter, as the browser's own list would take Enter as
            adding the column. */}
        <Select
          {...wholeList}
          label="Type"
          description={
            field === undefined ? undefined : "A column's type cannot change"
          }
          // Mantine puts a description above its field; a turned-off control's reason goes under it.
          inputWrapperOrder={["label", "input", "description", "error"]}
          disabled={field !== undefined}
          data={types}
          value={type}
          onChange={(value) => {
            const next = fieldTypeSchema.parse(value);
            setType(next);
            setMultiple(false);
            setPicks(forOtherType);
            if (next === "lookup" && classifies) {
              setVisibility(lookup.raisedFor(visibility));
            }
          }}
        />
        {type === "duration" && (
          <Select
            {...wholeList}
            label="Unit"
            data={unitsOffered}
            value={unit}
            onChange={(value) => {
              setUnit(durationUnitSchema.parse(value));
            }}
          />
        )}
        {(calculatedType === "calculated_date" ||
          calculatedType === "calculated_duration") && (
          <CalculationFields
            type={calculatedType}
            fields={fields.filter((other) => other.id !== field?.id)}
            ownDays={ownDays}
            picks={picks}
            tried={tried}
            onPicks={choosePicks}
          />
        )}
        {(calculatedType === "calculated_team_size" ||
          calculatedType === "calculated_end_date") &&
          place.team !== undefined && (
            <TeamFields
              type={calculatedType}
              id={field?.id}
              fields={fields}
              place={place.team}
              picks={picks}
              tried={tried}
              onPicks={choosePicks}
            />
          )}
        {type === "lookup" && (
          <LookupFields
            recordColumns={recordColumns}
            shown={lookup.showable}
            picks={{
              via: lookup.picks.via,
              shows: lookup.shown?.value ?? null,
            }}
            onPicks={(next) => {
              lookup.setPicks(next);
              // Only while Class is offered; otherwise the server says why a column is refused.
              if (classifies) setVisibility(lookup.raisedFor(visibility, next));
            }}
          />
        )}
        {type !== "choice" ? (
          <>
            {type === "record" && linkedTable !== undefined && (
              <>
                <Select
                  {...wholeList}
                  label="Table"
                  description={
                    field === undefined
                      ? undefined
                      : "A column's table cannot change"
                  }
                  disabled={field !== undefined}
                  data={tablesOffered(
                    field === undefined ? tables : [linkedTable],
                  )}
                  value={linkedTable}
                  onChange={(value) => {
                    setLinkedTable(linkedTableSchema.parse(value));
                  }}
                />
                <Checkbox
                  label="Several records"
                  checked={multiple}
                  onChange={(event) => {
                    setMultiple(event.currentTarget.checked);
                  }}
                />
              </>
            )}
            {classifies && (
              <ClassChoice
                from={field?.visibility ?? "general"}
                value={visibility}
                permissions={permissions}
                onChange={setVisibility}
              />
            )}
          </>
        ) : (
          <>
            <Select
              label="List"
              {...(offersNewList
                ? { classNames: { options: comboboxClasses.lastAdds } }
                : {})}
              data={[
                // A list in a class beyond General names it, and one only drafted to be added says
                // it is new.
                ...offered.map((list) => {
                  const notes = [
                    ...(list.draft?.action === "created" ? ["new"] : []),
                    ...(list.visibility === "general"
                      ? []
                      : [classNames[list.visibility]]),
                  ];
                  return {
                    value: list.id,
                    label:
                      notes.length === 0
                        ? list.name
                        : `${list.name} (${notes.join(", ")})`,
                  };
                }),
                ...(offersNewList
                  ? [{ value: newListChoice, label: addingLabel("list", "") }]
                  : []),
              ]}
              value={listId}
              error={listProblem}
              onChange={setListId}
            />
            {makesList && (
              <>
                <CountedInput
                  label="List name"
                  value={listName}
                  maximum={listLengths.name}
                  error={tried || listName !== "" ? listNameProblem : undefined}
                  onValue={setListName}
                />
                <NewListChoices
                  choices={choices}
                  needed={tried ? choicesProblem : undefined}
                  onChoices={setChoices}
                  onTyping={setTypingChoice}
                />
              </>
            )}
            <Checkbox
              label="Several choices"
              checked={multiple}
              onChange={(event) => {
                setMultiple(event.currentTarget.checked);
              }}
            />
          </>
        )}
        {datedOffered && (
          <Checkbox
            label="Changes over time"
            description={field === undefined ? undefined : fixedOverTime}
            checked={field === undefined ? dated : field.dated === true}
            disabled={field !== undefined}
            onChange={(event) => {
              setDated(event.currentTarget.checked);
            }}
          />
        )}
        {place.canBeRequired(type) && (
          <Checkbox
            label="Required"
            checked={required}
            onChange={(event) => {
              setRequired(event.currentTarget.checked);
            }}
          />
        )}
        {tried && calculationRefused !== undefined && (
          <Text fz="sm" c="red" role="alert">
            {calculationRefused}
          </Text>
        )}
        {saving.error && !refusedAsTaken && !listRefusedAsTaken && (
          <Text fz="sm" c="red" role="alert">
            <Problem
              error={saving.error}
              fallback="Fathom could not save the column. Try again in a moment."
            />
          </Text>
        )}
        <DialogActions
          error={null}
          pending={saving.isPending}
          label={field ? "Save" : "Add column"}
          onCancel={onCancel}
          others={
            field &&
            onDelete && (
              <ReasonedButton
                variant="outline"
                color={removingColour}
                reason={removalBlockedBy(fields, field, order)}
                disabled={saving.isPending}
                onClick={() => {
                  onDelete(field);
                }}
              >
                {place.savesAtOnce ? "Remove column…" : "Remove column"}
              </ReasonedButton>
            )
          }
        />
      </Stack>
    </form>
  );
}
