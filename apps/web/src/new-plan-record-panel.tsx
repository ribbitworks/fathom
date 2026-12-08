// SPDX-License-Identifier: Apache-2.0

// Adding a customer, proposal, project, milestone, or feature in the panel beside its table, as a
// person is added: a row for each column a new record has, each entered as its table's cell is, and
// any problem Add finds named under its row.

import type { Refusal } from "./api.ts";
import { useNewRecordEditing } from "./new-record-editing.ts";
import {
  type FormValues,
  newRecordId,
  NewRecordPanel,
} from "./new-record-panel.tsx";
import type { NoteOpening } from "./note-editing.tsx";
import { type AddedColumns, addedColumnsTitle } from "./added-columns.ts";
import type { PlanChange } from "./plan-table.tsx";
import classes from "./record-details.module.css";
import { RecordSection } from "./record-details.tsx";
import { Row } from "./record-detail-row.tsx";
import type { FormUnits } from "./record-editing.tsx";
import {
  type GridRecord,
  noOthers,
  type RecordTable,
  withFormColumns,
} from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

export function NewPlanRecordPanel<Rec extends GridRecord, Request>({
  title,
  table,
  records,
  values,
  saving,
  narrow,
  panelId,
  added = { fields: [], lists: [], order: [] },
  notes,
  units,
  onUnits,
  onValue,
  onAdd,
  onCancel,
  refusedAtOpen,
  onRefusedClosed,
}: {
  title: string;
  table: RecordTable<Rec, PlanChange, Request>;
  records: readonly Rec[];
  values: FormValues;
  saving: boolean;
  narrow: boolean;
  panelId: string;
  // The columns added to the table, for a table that has them.
  added?: AddedColumns;
  notes: NoteOpening;
  units: FormUnits;
  onUnits: (units: FormUnits) => void;
  // Takes one value, on top of whatever else has been entered, since a note's panel saves long after
  // the form was drawn.
  onValue: (key: string, value: CellValue) => void;
  onAdd: (request: Request, refused: (refusal: Refusal) => boolean) => void;
  onCancel: () => void;
} & Pick<
  Parameters<typeof NewRecordPanel>[0],
  "refusedAtOpen" | "onRefusedClosed"
>) {
  const kind = table.kinds?.[0] ?? "";
  const {
    columns,
    valueOf,
    values: shown,
    editing,
    refuseEntered,
    withRefused,
    unfinished,
  } = useNewRecordEditing<Rec, PlanChange>({
    name: title,
    kind,
    offered: withFormColumns(
      table.columnsFor(added.fields, added.lists, added.order, records),
      table.formColumns,
    ).map((column) =>
      column.emptyChoice === undefined
        ? column
        : { ...column, emptyLabel: column.emptyChoice(values).label },
    ),
    given: () => values,
    recordProblem: table.recordProblem,
    notes,
    units,
    onUnits,
    onValue,
  });
  const rowOf = (column: (typeof columns)[number]) => (
    <Row
      key={column.key}
      column={column}
      value={valueOf(column)}
      emptyColour={column.emptyChoice?.(shown).colour ?? null}
      editing={editing(column)}
    />
  );
  const details = columns.filter((column) => column.field === undefined);
  const addedColumns = columns.filter((column) => column.field !== undefined);
  return (
    <NewRecordPanel
      panelId={panelId}
      title={title}
      narrow={narrow}
      saving={saving}
      table={table}
      columns={columns}
      kind={kind}
      values={shown}
      others={noOthers}
      unfinished={unfinished(newRecordId)}
      shown={[...details, ...addedColumns]}
      withRefused={(found) => withRefused(newRecordId, columns, found)}
      onRefused={(found) => {
        refuseEntered(newRecordId, found, [...details, ...addedColumns]);
      }}
      onAdd={onAdd}
      onCancel={onCancel}
      refusedAtOpen={refusedAtOpen}
      onRefusedClosed={onRefusedClosed}
    >
      {addedColumns.length > 0 ? (
        <>
          <RecordSection id="new-record-details" title="Details">
            {details.map(rowOf)}
          </RecordSection>
          <RecordSection id="new-record-columns" title={addedColumnsTitle}>
            {addedColumns.map(rowOf)}
          </RecordSection>
        </>
      ) : (
        <dl className={classes.list}>{details.map(rowOf)}</dl>
      )}
    </NewRecordPanel>
  );
}
