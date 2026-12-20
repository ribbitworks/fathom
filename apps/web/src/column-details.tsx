// SPDX-License-Identifier: Apache-2.0

// The values of a record open beside its table, in its columns, whatever the table.

import type { DiscussedKind } from "@fathom/shared";
import { Stack, Text } from "@mantine/core";
import { Fragment, type ReactNode } from "react";
import { addedColumnsTitle } from "./added-columns.ts";
import { DiscussionRow } from "./discussion-row.tsx";
import type { FilesPlace } from "./files-field.tsx";
import { focusSoon } from "./focus.ts";
import {
  heldBack,
  heldBackWhy,
  markedFor,
  marksColumn,
} from "./grid-drafts.ts";
import type { NoteContext, NoteOpening } from "./note-editing.tsx";
import { NamerName, partsShown } from "./plan-table.tsx";
import {
  DetailSections,
  RecordLinkList,
  RecordLinks,
  RecordName,
  RecordSection,
} from "./record-details.tsx";
import { inUnitsWords, Row, standInRead } from "./record-detail-row.tsx";
import { standInInView, StandInWords } from "./stand-in-source.tsx";
import { ReasonLine } from "./turned-off.tsx";
import {
  changeId,
  type Editing,
  useChosenUnits,
  useRecordEditing,
} from "./record-editing.tsx";
import {
  type Column,
  type ColumnGroup,
  type GridRecord,
  noOthers,
  noRecordProblem,
  type RecordTable,
} from "./record-table.ts";
import type { Saving } from "./saving.ts";
import { FilledIn, useDraftView } from "./status-mark.tsx";
import { isEmpty, onRow } from "./grid-columns.tsx";
import { liveSource } from "./calculated-cells.tsx";
import { ListActions } from "./short-list.tsx";
import { type CellValue, standInOf, type View } from "./table-view.ts";

// The kind of a record in a table of one kind.
export const onlyKind = "";

// A record as its details need it, whatever its kind.
type NamedRecord = GridRecord & { name: string };

// The page a column's values are followed to, for those that can be.
export type LinkedPageOf = (
  column: Pick<Column<never>, "key" | "linksTo">,
) => ((id: string) => void) | undefined;

const followsNone: LinkedPageOf = () => undefined;

// The record and its table's columns as they are live, for the values Fathom fills in on a Live line.
export interface LiveShown {
  record: object;
  columns: readonly Column<never>[];
}

// A column as it is live, with the record as it is live.
interface LiveSide {
  column: Column<never>;
  record: object;
}

// A record's values, as its table shows them, each changed in place as in its cell by those who may.
export function ColumnDetails<Change>({
  columns,
  units,
  record,
  kind = onlyKind,
  ownDraft,
  drafted = record,
  canEdit,
  linkedPageOf = followsNone,
  onChange,
  sections,
  ownRows,
  after = {},
  notes,
  files,
  discussion,
  recordProblem = noRecordProblem,
  liveShown,
  saysHeld = true,
}: {
  columns: readonly Column<never, Change>[];
  // The record and its columns as they are live, where a Live line shows a value filled in.
  liveShown?: LiveShown | undefined;
  units: Pick<View, "units" | "places">;
  record: NamedRecord;
  // The record's kind, as its table's columns tell kinds apart, such as a saved one from a new one.
  kind?: string | undefined;
  // The record's draft, whatever the Draft view, which decides how its marks show.
  ownDraft: GridRecord["draft"];
  // The record as its draft has it, whatever the Draft view, which tells whether the draft changes a
  // worked-out value.
  drafted?: GridRecord | undefined;
  canEdit: boolean;
  linkedPageOf?: LinkedPageOf | undefined;
  onChange: (change: Change, saving?: Saving) => void;
  // The parts its details are shown in, any column none names in a last part of its own.
  sections: readonly ColumnGroup[];
  // Rows of its own worked out from elsewhere, such as a project's dates, after its last own part's.
  ownRows?: ReactNode;
  // Rows of its own, each after the column whose key it is given by.
  after?: Readonly<Record<string, ReactNode>> | undefined;
  // Opens a note, which the page holds, since a note is written in a panel of its own.
  notes: NoteOpening;
  // Where the record's files are kept.
  files: FilesPlace;
  // The kind of discussion its first part ends with, for a record that has one.
  discussion?: DiscussedKind | undefined;
  // What is wrong with the record's values taken together, as its table checks them.
  recordProblem?:
    RecordTable<never, Change, unknown>["recordProblem"] | undefined;
  // Whether the details start by saying why the record is locked, as they do unless they follow
  // details of the record's own that say it.
  saysHeld?: boolean;
}) {
  const { closeStale, editingOf } = useRecordEditing<
    never,
    Change,
    NoteContext<never, Change>
  >(notes);
  // A column that offers units is edited in the unit the table shows at first, as a new record's
  // is, and the unit can be changed while editing without changing the table.
  const editUnits = useChosenUnits(units.units);
  const rows = columns.map((column) => ({
    column,
    edited: editUnits.inUnits(
      onRow<never, Column<never, Change>>(column, record as never, kind),
    ),
  }));
  const values = Object.fromEntries(
    rows.map(({ edited }) => [edited.key, edited.value(record as never)]),
  );
  const context: NoteContext<never, Change> = {
    id: record.id,
    name: record.name,
    kind,
    values,
    save:
      canEdit && !heldBack(record)
        ? (change, _column, _value, saving) => {
            onChange(change, saving);
          }
        : undefined,
    others: noOthers,
    recordProblem,
    onUnit: editUnits.onUnit,
    files,
  };
  closeStale(context);
  const editing = editingOf(context);
  const liveByKey = new Map<string, LiveSide>(
    liveShown?.columns.map((column) => [
      column.key,
      { column, record: liveShown.record },
    ]),
  );
  const rowOf = ({ column, edited }: (typeof rows)[number]) => (
    <Fragment key={column.key}>
      <DetailRow
        column={column}
        units={units}
        record={record}
        value={column.value(record as never)}
        ownDraft={ownDraft}
        drafted={drafted}
        editing={editing(edited)}
        linkedPage={linkedPageOf(column)}
        liveSide={liveByKey.get(column.key)}
      />
      {after[column.key]}
    </Fragment>
  );
  const named = new Set(sections.flatMap(({ keys }) => keys));
  const others = {
    title: addedColumnsTitle,
    keys: rows.map(({ column }) => column.key).filter((key) => !named.has(key)),
  };
  return (
    <DetailSections>
      {saysHeld && <HeldBackLine record={record} />}
      {[...sections, others].map((section, index) => {
        const shown = section.keys.flatMap((key) =>
          rows.filter(({ column }) => column.key === key),
        );
        if (shown.length === 0) return null;
        return (
          <RecordSection
            key={section.title}
            id={`record-section-${String(index)}`}
            title={section.title}
          >
            {shown.map(rowOf)}
            {index === sections.length - 1 && ownRows}
            {index === 0 && discussion !== undefined && (
              <DiscussionRow subject={{ kind: discussion, id: record.id }} />
            )}
          </RecordSection>
        );
      })}
    </DetailSections>
  );
}

// A drafted value's live side: its live value, and where that is empty, what Fathom fills in for it,
// worked out from the record and the column as they are live.
function changedOf(
  column: Column<never>,
  units: Pick<View, "units" | "places">,
  record: NamedRecord,
  draft: NonNullable<GridRecord["draft"]>,
  liveSide: LiveSide | undefined,
) {
  const live = column.live(draft as never, record as never);
  const emptyLive = isEmpty(live) ? liveSide : undefined;
  const liveFilledIn =
    emptyLive && standInInView(emptyLive.column, units, emptyLive.record);
  // An amount's live value spells its unit out, as the value above it does, read from the record as
  // it is live.
  const liveContent = isEmpty(live)
    ? undefined
    : inUnitsWords(
        column,
        units,
        liveSide?.record ?? liveSource(draft as never, record as never),
      );
  return { live, draft, liveFilledIn, liveContent };
}

function DetailRow<Change>({
  column,
  units,
  record,
  value,
  ownDraft,
  drafted,
  editing,
  linkedPage,
  liveSide,
}: {
  column: Column<never, Change>;
  liveSide: LiveSide | undefined;
  // The units and decimal places the table shows its columns in.
  units: Pick<View, "units" | "places">;
  record: NamedRecord;
  value: CellValue;
  ownDraft: GridRecord["draft"];
  drafted: GridRecord;
  editing: Editing | undefined;
  linkedPage: ((id: string) => void) | undefined;
}) {
  const draft =
    ownDraft?.action === "changed" &&
    marksColumn(ownDraft, column, drafted as never) &&
    column.marksParts !== true
      ? ownDraft
      : undefined;
  const also = inUnitsWords(column, units, record);
  const show = useDraftView();
  // A list of records, those naming this one or those its own field names, shows as the Draft
  // view shows it, each record marked by its own part, so one a draft removes still shows, with
  // no Live line.
  const namers =
    column.parts === undefined
      ? undefined
      : partsShown(column.parts(record as never), show);
  // An empty value a column fills in shows in its place, saying where it comes from where it can,
  // else with its units spelled out where it has them; a typed amount shows the one it replaces
  // under it.
  const source = standInInView(column, units, record);
  const standIn = !isEmpty(value) ? undefined : source !== undefined ? (
    <StandInWords source={source} />
  ) : (
    (inUnitsWords(column, units, record, standInRead) ??
    standInOf(column, record as never))
  );
  const beneath =
    isEmpty(value) || column.units === undefined ? undefined : source;
  const changed =
    draft === undefined
      ? undefined
      : changedOf(column, units, record, draft, liveSide);
  const shown =
    column.details !== undefined ? (
      column.details(record as never)
    ) : linkedPage !== undefined && namers !== undefined ? (
      namers.length === 0 ? undefined : (
        <RecordLinkList
          links={namers.map((part) => ({
            id: part.record.id,
            name: <RecordName record={part.record} />,
            onShow: () => {
              linkedPage(part.record.id);
            },
            around: (link) => (
              <NamerName part={part} live={show === "live"}>
                {link}
              </NamerName>
            ),
          }))}
        />
      )
    ) : linkedPage !== undefined && Array.isArray(value) && value.length > 0 ? (
      <RecordLinks
        column={column}
        ids={value}
        onShow={(id) => {
          linkedPage(id);
        }}
      />
    ) : also !== undefined ? (
      <Text inherit>{also}</Text>
    ) : standIn !== undefined ? (
      <FilledIn>{standIn}</FilledIn>
    ) : undefined;
  const { adds, chooseWords } = column;
  const start = editing?.onStart;
  const listed =
    chooseWords !== undefined &&
    editing !== undefined &&
    start !== undefined &&
    !editing.open;
  return (
    <Row
      column={markedFor(column, drafted as never)}
      value={value}
      changed={changed}
      marked={ownDraft}
      elsewhere={column.changedElsewhere?.(record as never)}
      warning={column.status?.(record as never)}
      // Closed, the buttons under the list stand in for the pencil.
      editing={listed ? undefined : editing}
      showOn={column.showOn?.(record as never)}
      beneath={beneath}
    >
      {listed ? (
        <Stack gap="xs" align="flex-start">
          {shown ?? <Text c="dimmed">{column.emptyLabel ?? "None"}</Text>}
          <ListActions
            actions={[
              {
                label: chooseWords,
                id: changeId(column, editing.scope),
                onClick: start,
              },
              ...(adds === undefined
                ? []
                : [
                    {
                      label: `New ${adds.one}`,
                      id: `${changeId(column, editing.scope)}-new`,
                      onClick: () => {
                        adds.onNew({ id: record.id }, "", () => {
                          focusSoon(`${changeId(column, editing.scope)}-new`);
                        });
                      },
                    },
                  ]),
            ]}
          />
        </Stack>
      ) : (
        shown
      )}
    </Row>
  );
}

// Why a record can't be changed for now, as its details say first, if it can't.
export function HeldBackLine({ record }: { record: GridRecord }) {
  const why = heldBackWhy(record);
  return (
    why !== undefined && <ReasonLine id="record-held-back">{why}</ReasonLine>
  );
}
