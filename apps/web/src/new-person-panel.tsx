// SPDX-License-Identifier: Apache-2.0

// The form beside People that adds a person or a planned hire.

import type { Refusal } from "./api.ts";
import { allOf, hireCalled, type List, type Person } from "@fathom/shared";
import { Text } from "@mantine/core";
import { type Column } from "./people-grid.tsx";
import {
  positionLabel,
  type RowRequest,
  hireKind,
  personKind,
} from "./people-rows.ts";
import {
  type EditingContext,
  personPanelId,
  usePersonEditing,
} from "./person-editing.tsx";
import { newRecordQuestion } from "./discard-question.tsx";
import type { NoteOpening } from "./note-editing.tsx";
import classes from "./record-details.module.css";
import {
  newRecordFields,
  newRecordId,
  NewRecordPanel,
} from "./new-record-panel.tsx";
import { RecordSection } from "./record-details.tsx";
import { Row } from "./record-detail-row.tsx";
import { type FormUnits, unitEntry } from "./record-editing.tsx";
import { keptForKind } from "./grid-columns.tsx";
import type { CellValue } from "./table-view.ts";
import {
  kindOfState,
  requestFromChanges,
  recordProblem,
} from "./people-requests.ts";

const table = { recordProblem, request: requestFromChanges };

// What has been entered for a record being added: its kind, its values by column, the columns
// cleared when State changed its kind, the units its numbers are in, and the server's refusal of a
// value that came once the form had closed.
export interface NewRecord {
  kind: string;
  values: Record<string, CellValue>;
  cleared: string[];
  units: FormUnits;
  refused?: readonly { column: string; message: string }[] | undefined;
}

export const newRecord = (units: FormUnits): NewRecord => ({
  kind: personKind,
  values: {},
  cleared: [],
  units,
});

export const recordQuestion = (kind: string) =>
  newRecordQuestion(kind === hireKind ? "planned hire" : "person");

export function NewPersonPanel({
  record,
  onRecord,
  people,
  lists,
  allColumns: offered,
  narrow,
  notes,
  onAdd,
  onRefusedClosed,
  onCancel,
}: {
  record: NewRecord;
  // Changes what has been entered so far, since a note's panel saves long after the form was drawn.
  onRecord: (update: (current: NewRecord) => NewRecord) => void;
  // Everyone and every planned hire People shows, whose IDs a new one may not share and whom it may
  // report to.
  people: readonly Person[];
  lists: readonly List[];
  allColumns: readonly Column[];
  narrow: boolean;
  notes: NoteOpening;
  onAdd: (request: RowRequest, refused: (refusal: Refusal) => boolean) => void;
  onRefusedClosed: (
    found: readonly { column: string; message: string }[],
  ) => boolean;
  onCancel: () => void;
}) {
  const { editingOf, refuseEntered, withRefused, unfinished } =
    usePersonEditing(notes);
  const { kind } = record;
  const { inUnits, onUnit } = unitEntry(record.units, (units) => {
    onRecord((current) => ({ ...current, units }));
  });
  const allColumns = offered.map((column) => inUnits(column));
  const { columns, valueOf, values } = newRecordFields(
    allColumns,
    kind,
    record.values,
  );
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const others = () =>
    people.map((one) =>
      Object.fromEntries(
        allColumns.map((column) => [column.key, column.value(one)]),
      ),
    );
  const title = kind === hireKind ? "New planned hire" : "New person";
  const context: EditingContext = {
    id: newRecordId,
    kind,
    name: title,
    values,
    adding: true,
    others,
    recordProblem,
    onUnit,
    // A planned hire with no name of its own goes by its position and ID, as People shows it; the
    // ID comes when it is added, if none is typed.
    hint: (column) => {
      if (kind !== hireKind || column.key !== "preferredName") return undefined;
      const position = positionLabel(lists, (values.positionId as string[])[0]);
      const id = values.employeeId as string;
      if (id === "") return position;
      return hireCalled(null, id, position);
    },
    save: (_change, column, value) => {
      onRecord((current) => {
        const next = keptForKind(
          allColumns,
          { ...current.values, [column.key]: value },
          current.kind,
        ).values;
        const nextKind =
          column.key === "stateId"
            ? // A new record is offered only states that make a person or a planned hire.
              (kindOfState(lists, (value as string[])[0]) as string)
            : current.kind;
        if (nextKind === current.kind) {
          return { ...current, values: next, cleared: [] };
        }
        const kept = keptForKind(allColumns, next, nextKind);
        return {
          ...current,
          kind: nextKind,
          values: kept.values,
          cleared: kept.lost.map(({ label }) => label),
        };
      });
    },
  };
  const editing = editingOf(context);
  const rowOf = (column: Column) => (
    <Row
      key={column.key}
      column={column}
      value={valueOf(column)}
      editing={editing(column)}
    />
  );
  const state = byKey.get("stateId");
  const details = columns.filter(
    (column) => column.field === undefined && column !== state,
  );
  const added = columns.filter((column) => column.field !== undefined);
  // In the order the panel shows them, so focus goes to the first problem seen.
  const shownColumns = [
    ...(state === undefined ? [] : [state]),
    ...details,
    ...added,
  ];
  return (
    <NewRecordPanel
      panelId={personPanelId}
      title={title}
      narrow={narrow}
      saving={false}
      table={table}
      columns={columns}
      kind={kind}
      values={values}
      others={others}
      unfinished={unfinished(newRecordId)}
      shown={shownColumns}
      withRefused={(found) => withRefused(newRecordId, shownColumns, found)}
      onRefused={(found) => {
        refuseEntered(newRecordId, found, shownColumns);
      }}
      refusedAtOpen={record.refused}
      onRefusedClosed={onRefusedClosed}
      onAdd={onAdd}
      onCancel={onCancel}
    >
      <div>
        {state !== undefined && (
          <dl className={classes.list}>{rowOf(state)}</dl>
        )}
        <Text size="sm" c="dimmed" role="status" mt={4}>
          {record.cleared.length > 0 &&
            `${allOf(record.cleared)} ${record.cleared.length === 1 ? "was" : "were"} cleared, since a ${kind === hireKind ? "planned hire" : "person"} doesn't have ${record.cleared.length === 1 ? "it" : "them"}.`}
        </Text>
      </div>
      <RecordSection id="new-record-details" title="Details">
        {details.map(rowOf)}
      </RecordSection>
      {added.length > 0 && (
        <RecordSection id="new-record-columns" title="Columns">
          {added.map(rowOf)}
        </RecordSection>
      )}
    </NewRecordPanel>
  );
}
