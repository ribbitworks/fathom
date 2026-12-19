// SPDX-License-Identifier: Apache-2.0

// A record's details in a side panel, on any page: its name as the heading, its sections of rows,
// and its links to other records.

import type { RecordKeyOf } from "@fathom/shared";
import { ActionIcon, Anchor, Group, Stack, Text } from "@mantine/core";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { ColouredName } from "./colour-swatch.tsx";
import { type Identified, isIdentifiedChoice } from "./identified.ts";
import { useDetailsFocus } from "./details-focus.ts";
import { usePanelMenu } from "./panel-menu.tsx";
import { RecordKey } from "./record-key.tsx";
import classes from "./record-details.module.css";
import { isEmpty } from "./grid-columns.tsx";
import { cellDraftOf, markedFor, marksColumn } from "./grid-drafts.ts";
import { type Column, colourOf, type GridRecord } from "./record-table.ts";
import { SidePanelFrame, sidePanelScroll } from "./side-panel.tsx";
import { DraftedItem } from "./status-mark.tsx";
import { DraftedValue } from "./drafted-value.tsx";
import { changeButton, Row } from "./record-detail-row.tsx";
import type { DraftLike } from "./draft-marks.ts";

// A column's facts about a record as its details show them: those its cells show, then those only
// its details do.
export const factsInDetails = <Rec extends GridRecord>(
  column: Pick<Column<Rec, never>, "facts" | "detailFacts">,
  record: Rec,
): ReactNode => (
  <>
    {column.facts?.(record)}
    {column.detailFacts?.(record)}
  </>
);

// A record's details beside its table: its name as the panel's heading, marked with the draft of the
// record as a whole and its facts, and with its name's draft, then the ⋯ of the
// record's menu, where the table beside offers one; focus goes to the name as each record opens,
// or to the value it was opened at.
// Its sections scroll under the heading.
export function RecordPanel({
  id,
  titleId,
  recordId,
  title,
  narrow,
  draft,
  nameDraft,
  facts,
  subtitle,
  colour = null,
  onClose,
  children,
}: {
  id: string;
  titleId: string;
  recordId: string;
  title: string;
  // The record's colour, as a square before its name, as its table's row shows it.
  colour?: string | null;
  // The line under the title, such as the record's key.
  subtitle?: ReactNode;
  narrow: boolean;
  draft?: DraftLike | undefined;
  // The record's draft, whatever the view, which marks its name where it changes it, or its colour
  // where the name shows one.
  nameDraft?: Parameters<typeof DraftedValue>[0]["draft"];
  facts?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  useDetailsFocus(recordId, titleId);
  // The box that scrolls stays for the next record, such as one a link opens.
  const scrolls = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    (scrolls.current as HTMLDivElement).scrollTop = 0;
  }, [recordId]);
  const menu = usePanelMenu(recordId, title);
  return (
    <SidePanelFrame
      id={id}
      titleId={titleId}
      narrow={narrow}
      title={title}
      actions={menu}
      marked={(heading) => (
        <DraftedItem draft={draft} facts={facts}>
          <DraftedValue
            draft={nameDraft}
            fields={colour === null ? ["name"] : ["name", "colour"]}
            named="Name"
          >
            <ColouredName colour={colour}>{heading}</ColouredName>
          </DraftedValue>
        </DraftedItem>
      )}
      subtitle={subtitle}
      close={{ label: "Close details", onClose }}
    >
      <div ref={scrolls} className={sidePanelScroll}>
        <DetailSections>{children}</DetailSections>
      </div>
    </SidePanelFrame>
  );
}

// The buttons at a details panel's foot, after its sections, for its main actions, side by side.
export function PanelButtons({ children }: { children: ReactNode }) {
  return (
    <Group gap="xs" align="flex-start">
      {children}
    </Group>
  );
}

// A details panel's sections, one under another with room between, as every panel spaces them.
export function DetailSections({ children }: { children: ReactNode }) {
  return <Stack gap="lg">{children}</Stack>;
}

// A headed section of a record's details: a list of its rows, or another body, such as a small
// table.
export function RecordSection({
  id,
  title,
  children,
  body,
}: {
  id: string;
  title: string;
} & (
  | { children: ReactNode; body?: undefined }
  | { body: ReactNode; children?: undefined }
)) {
  return (
    <section aria-labelledby={id}>
      <h3 className={classes.heading} id={id}>
        {title}
      </h3>
      {body ?? <dl className={classes.list}>{children}</dl>}
    </section>
  );
}

export function RecordLink({
  name,
  onShow,
}: {
  name: ReactNode;
  onShow: () => void;
}) {
  // A button doesn't inherit its row's weight.
  return (
    <Anchor
      component="button"
      type="button"
      ta="start"
      fw="inherit"
      onClick={onShow}
    >
      {name}
    </Anchor>
  );
}

// A record named in a details panel, by its link, which shows its details.
export interface RecordLinkItem {
  id: string;
  name: ReactNode;
  onShow: () => void;
  // Marks drawn around the link, such as its record's draft.
  around?: ((link: ReactNode) => ReactNode) | undefined;
}

// Links to records, one to a line, as a details panel lists several records.
export function RecordLinkList({
  links,
}: {
  links: readonly RecordLinkItem[];
}) {
  return (
    <Stack gap={0} align="flex-start">
      {links.map(({ id, name, onShow, around }) => {
        const link = <RecordLink name={name} onShow={onShow} />;
        return (
          <span key={id}>{around === undefined ? link : around(link)}</span>
        );
      })}
    </Stack>
  );
}
// A record's details from its table's columns, in the table's order, each a row with the column's
// label, the record's value, its colour and its draft's marks, and a pencil where it can be changed:
// the record as the Draft view shows it, its draft whatever the view, which marks each value it
// changes, and the record as it is live, for a changed value's colour under it.
export function ColumnRows<Rec extends GridRecord, Change>({
  columns,
  shown,
  draft,
  live,
  changeOf,
  actionOf = () => undefined,
}: {
  columns: readonly Column<Rec, Change>[];
  shown: Rec;
  draft: NonNullable<Rec["draft"]> | undefined;
  live: Rec;
  // What opens a change to a column's value, such as a dialog, where it may be changed.
  changeOf: (column: Column<Rec, Change>) => (() => void) | undefined;
  // A control of its own for a value with no pencil, such as a menu of ways to change it.
  actionOf?: (column: Column<Rec, Change>) => ReactNode;
}) {
  return (
    <>
      {columns.map((column) => {
        const value = column.value(shown);
        const change = changeOf(column);
        return (
          <Row
            key={column.key}
            column={markedFor(column, shown)}
            value={value}
            colour={colourOf(column, shown)}
            showOn={column.showOn?.(shown)}
            // Only a change leaves live values beside its own; a record a draft adds or removes has none.
            changed={
              draft !== undefined &&
              draft.action === "changed" &&
              marksColumn(draft, column, shown)
                ? {
                    live: column.live(draft, shown),
                    liveColour: colourOf(column, live),
                    liveFacts: factsInDetails(column, live),
                    // A value another record's draft changes is marked by that draft.
                    draft: cellDraftOf(shown.cellDrafts, column) ?? draft,
                  }
                : undefined
            }
            marked={cellDraftOf(shown.cellDrafts, column) ?? draft}
            elsewhere={column.changedElsewhere?.(shown)}
            facts={factsInDetails(column, shown)}
            action={
              change === undefined ? (
                actionOf(column)
              ) : (
                <ActionIcon {...changeButton(column.label)} onClick={change} />
              )
            }
          >
            {column.details?.(shown) ??
              (isEmpty(value) ? undefined : column.content?.(shown))}
          </Row>
        );
      })}
    </>
  );
}

const noChange = () => undefined;

// The details of a record with no drafts that is changed only in its dialogs, never in its panel:
// its key, the table's columns under Details, then any sections of its own.
export function LiveRecordPanel<Rec extends GridRecord & { name: string }>({
  id,
  record,
  columns,
  recordKey,
  facts,
  narrow,
  onClose,
  children,
}: {
  id: string;
  record: Rec;
  columns: readonly Column<Rec, never>[];
  recordKey: RecordKeyOf | undefined;
  // Facts after its name, such as This account.
  facts?: ReactNode;
  narrow: boolean;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <RecordPanel
      id={id}
      titleId={`${id}-title`}
      recordId={record.id}
      title={record.name}
      subtitle={recordKey && <RecordKey record={recordKey} />}
      facts={facts}
      narrow={narrow}
      onClose={onClose}
    >
      <RecordSection id={`${id}-details`} title="Details">
        <ColumnRows
          columns={columns}
          shown={record}
          draft={undefined}
          live={record}
          changeOf={noChange}
        />
      </RecordSection>
      {children}
    </RecordPanel>
  );
}

export function RecordName({ record }: { record: Identified }) {
  return (
    <>
      {record.externalId != null && (
        <>
          <Text span inherit c="dimmed">
            {record.externalId}
          </Text>{" "}
        </>
      )}
      {record.name}
    </>
  );
}

// The records a column names, each a link following it, as every record's details draw them.
export function RecordLinks({
  column,
  ids,
  onShow,
}: {
  column: Pick<Column<never, never>, "choices" | "named">;
  ids: readonly string[];
  onShow: (id: string) => void;
}) {
  const named = column.choices.filter(({ id }) => ids.includes(id));
  return (
    <RecordLinkList
      links={named.map((choice) => ({
        id: choice.id,
        name: (
          <RecordName
            record={
              column.named?.find((record) => record.id === choice.id) ??
              (isIdentifiedChoice(choice)
                ? choice.record
                : { id: choice.id, name: choice.label })
            }
          />
        ),
        onShow: () => {
          onShow(choice.id);
        },
      }))}
    />
  );
}
