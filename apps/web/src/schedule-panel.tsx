// SPDX-License-Identifier: Apache-2.0

// A schedule's details on the Schedules tab: the table's columns, its Name pattern, then its Cycles.
// A cycle's Duration pencil asks whether the change is for that cycle only, or for later ones too.

import type { Cycle, ReleaseStream } from "@fathom/shared";
import { ActionIcon, Group, Menu, Table, Text } from "@mantine/core";
import { FoldedList } from "./folded-list.tsx";
import { pageClasses } from "./page-styles.ts";
import details from "./record-details.module.css";
import { ColumnRows, RecordLink, RecordSection } from "./record-details.tsx";
import { changeButton, Row } from "./record-detail-row.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import {
  currentCycle,
  durationWords,
  patternOn,
  startingCycle,
  unitOf,
} from "./schedules.ts";
import {
  DraftedItem,
  FactBox,
  LiveLine,
  useBesideLive,
} from "./status-mark.tsx";
import {
  type ScheduleRows,
  streamColumns,
  type StreamRow,
} from "./stream-table.tsx";
import { listingFeatures } from "./release-features.tsx";
import {
  drawnAs,
  type FeaturesAt,
  type PlannedFeatures,
  type ShowIn,
} from "./release-tabs.ts";
import { formatDay } from "./day-formats.ts";
import { DiscussionRow } from "./discussion-row.tsx";
import type { AnyRecordDraft } from "./record-drafts.ts";

// What a schedule's details open to change it.
export type ScheduleChange =
  | { kind: "rename" }
  | { kind: "ends" }
  | { kind: "pattern"; from?: string }
  | { kind: "cycle-length"; cycle: Cycle };

const namePattern = fieldColumn<StreamRow, never>("naming", "text", {
  label: "Name pattern",
  required: false,
  multiple: false,
  choices: [],
});

const shownCycles = 6;

export function ScheduleDetails({
  rows: { shown, drafted, live, cyclesDraft },
  draft,
  day,
  canEdit,
  onChange,
  planned,
  onFeatures,
  showIn,
}: {
  rows: ScheduleRows;
  // Marks the values as the view's rows mark them, so under Live only as the Live row does.
  draft: ScheduleRows["drafted"]["draft"];
  day: string;
  canEdit: boolean;
  onChange: (change: ScheduleChange) => void;
  planned: PlannedFeatures | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
}) {
  const pencil = (label: string, change: ScheduleChange) =>
    canEdit ? (
      <ActionIcon
        {...changeButton(label)}
        onClick={() => {
          onChange(change);
        }}
      />
    ) : undefined;
  const changes = new Map<string, ScheduleChange>([
    ["name", { kind: "rename" }],
    ...(shown.stream.patterns.length > 0
      ? [["endsOn", { kind: "ends" }] as const]
      : []),
  ]);
  const pattern = patternOn(shown.stream, day);
  const { cycles } = shown.stream;
  const from = cycles[startingCycle(cycles, day)]?.startsOn;
  const draftedNaming = patternOn(drafted.stream, day)?.naming ?? "";
  const liveNaming = patternOn(live.stream, day)?.naming ?? "";
  return (
    <RecordSection id="schedule-details" title="Details">
      <ColumnRows
        columns={listingFeatures(
          drawnAs(streamColumns(day, [shown, drafted, live], planned), {
            currentCycle: (row) => (
              <RecordLink
                name={row.currentCycle}
                onShow={() => {
                  showIn("cycles", row.currentCycleId);
                }}
              />
            ),
            nextRelease: (row) => (
              <RecordLink
                name={row.nextRelease}
                onShow={() => {
                  showIn("releases", row.nextReleaseId);
                }}
              />
            ),
          }),
          planned,
          {
            cyclesOf: ({ currentCycleId }) => [currentCycleId],
            at: (row) => ({
              filter: { key: "targetCycle", value: row.currentCycleId },
              board: { stream: row.stream.id, from: row.cycleStarts },
            }),
            onFeatures,
          },
        )}
        shown={shown}
        draft={draft}
        live={live}
        changeOf={(column) => {
          const change = changes.get(column.key);
          return canEdit && change !== undefined
            ? () => {
                onChange(change);
              }
            : undefined;
        }}
      />
      <Row
        column={namePattern}
        value={pattern?.naming ?? ""}
        changed={
          draftedNaming === liveNaming
            ? undefined
            : {
                live: liveNaming,
                liveContent: <code>{liveNaming}</code>,
                // Whether a pattern is added or removed, the name pattern shown is changed.
                draft: cyclesDraft && {
                  ...cyclesDraft,
                  action: "changed" as const,
                },
              }
        }
        action={pencil(namePattern.label, {
          kind: "pattern",
          ...(from === undefined ? {} : { from }),
        })}
      >
        {pattern === undefined ? undefined : (
          <Text>
            <code>{pattern.naming}</code>
            {shown.currentCycle !== "" && (
              <Text span c="dimmed">
                {" "}
                (now {shown.currentCycle})
              </Text>
            )}
          </Text>
        )}
      </Row>
      <DiscussionRow subject={{ kind: "schedule", id: shown.stream.id }} />
    </RecordSection>
  );
}

// A cycle's Duration pencil, asking whether the change is for that cycle only or for every cycle
// from it on, in a schedule's details and a cycle's.
export function DurationChange({
  cycle,
  onChange,
}: {
  cycle: Cycle;
  onChange: (change: ScheduleChange) => void;
}) {
  return (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon {...changeButton(`Duration of ${cycle.name}`)} />
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          onClick={() => {
            onChange({ kind: "cycle-length", cycle });
          }}
        >
          This cycle only…
        </Menu.Item>
        <Menu.Item
          onClick={() => {
            onChange({ kind: "pattern", from: cycle.startsOn });
          }}
        >
          This and later cycles…
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

// The same cycle, starting on the same day, in another version of the schedule, such as as it is
// live.
const twinIn = (stream: ReleaseStream, cycle: Cycle) =>
  stream.cycles.find(({ startsOn }) => startsOn === cycle.startsOn);

const sameCycle = (one: Cycle, other: Cycle | undefined) =>
  other !== undefined && one.endsOn === other.endsOn && one.name === other.name;

function CycleRow({
  cycle,
  stream,
  other,
  draft,
  day,
  current,
  canEdit,
  onChange,
}: {
  cycle: Cycle;
  stream: ReleaseStream;
  // The schedule the cycle is compared with: as it is live, or, under Live only, with its drafts.
  other: ReleaseStream;
  draft: AnyRecordDraft | undefined;
  day: string;
  current: boolean;
  canEdit: boolean;
  onChange: (change: ScheduleChange) => void;
}) {
  const besideLive = useBesideLive();
  const twin = twinIn(other, cycle);
  const changed = !sameCycle(cycle, twin);
  const liveDuration =
    besideLive && changed && twin !== undefined
      ? durationWords(twin, unitOf(other, twin))
      : undefined;
  return (
    <Table.Tr className={cycle.endsOn < day ? details.pastRow : undefined}>
      <Table.Td>
        <DraftedItem draft={changed ? draft : undefined}>
          {cycle.name}
        </DraftedItem>
        {current && (
          <>
            {" "}
            <FactBox>Current</FactBox>
          </>
        )}
      </Table.Td>
      <Table.Td className={pageClasses.figures}>
        {formatDay(cycle.startsOn)}
      </Table.Td>
      <Table.Td className={pageClasses.figures}>
        {formatDay(cycle.endsOn)}
      </Table.Td>
      <Table.Td>
        <Group gap={4} wrap="nowrap" justify="space-between">
          {durationWords(cycle, unitOf(stream, cycle))}
          {canEdit && <DurationChange cycle={cycle} onChange={onChange} />}
        </Group>
        {liveDuration !== undefined && <LiveLine>{liveDuration}</LiveLine>}
      </Table.Td>
    </Table.Tr>
  );
}

export function ScheduleCycles({
  rows: { shown, drafted, live, cyclesDraft },
  day,
  canEdit,
  onChange,
}: {
  rows: ScheduleRows;
  day: string;
  canEdit: boolean;
  onChange: (change: ScheduleChange) => void;
}) {
  const { stream } = shown;
  const { cycles } = stream;
  const other = shown === drafted ? live.stream : drafted.stream;
  const current = currentCycle(stream, day)?.startsOn;
  return (
    <RecordSection
      id="schedule-cycles"
      title="Cycles"
      body={
        cycles.length === 0 ? (
          <Text c="dimmed">None</Text>
        ) : (
          <FoldedList
            items={cycles}
            start={startingCycle(cycles, day)}
            first={shownCycles}
            noun="cycles"
          >
            {(listed) => (
              <Table
                fz="md"
                verticalSpacing={4}
                horizontalSpacing="xs"
                className={details.panelTable}
              >
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Cycle</Table.Th>
                    <Table.Th>Starts</Table.Th>
                    <Table.Th>Ends</Table.Th>
                    <Table.Th>Duration</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {listed.map((cycle) => (
                    <CycleRow
                      key={cycle.startsOn}
                      cycle={cycle}
                      stream={stream}
                      other={other}
                      draft={cyclesDraft}
                      day={day}
                      current={cycle.startsOn === current}
                      canEdit={canEdit}
                      onChange={onChange}
                    />
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </FoldedList>
        )
      }
    />
  );
}
