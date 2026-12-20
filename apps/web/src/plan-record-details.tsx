// SPDX-License-Identifier: Apache-2.0

// Where a plan record's values lead from its details, with a project's dates and milestones.

import {
  type Asking,
  type DecidedKind,
  featureReleaseColumnKey,
  type Milestone,
  type Project,
  type RecordRef,
  removedWhenApplied,
  type Show,
  takenBack,
} from "@fathom/shared";
import { Menu, Stack, Text } from "@mantine/core";
import details from "./record-details.module.css";
import type { LinkedPageOf } from "./column-details.tsx";
import { withDraftsUndone, withOwnDrafts } from "./live-records.ts";
import { livePlanRecords } from "./plan-table.tsx";
import {
  dayOrEmpty,
  projectDateColumn,
  projectDateColumns,
} from "./project-grids.tsx";
import { type PlanTab, streamOfReleaseGroup } from "./projects.ts";
import { Row } from "./record-detail-row.tsx";
import { RecordLink, RecordSection } from "./record-details.tsx";
import { linkedRecords, type RecordAddress } from "./record-links.ts";
import { type RecordNode, recordNode } from "./record-drafts.ts";
import { noDrafts } from "./drafts.ts";
import { usePublishDraft } from "./publish-draft.tsx";
import { RecordMenu } from "./record-menu.tsx";
import { ListActions } from "./short-list.tsx";
import { DraftedItem, MarkRow, viewedDraft } from "./status-mark.tsx";
import { formatDay } from "./day-formats.ts";
import { isPending } from "./grid-drafts.ts";
import { notYetLive, besideLive } from "./draft-marks.ts";
import { removingColour } from "./theme.ts";

export interface MilestoneMenu {
  decide: (asking: Asking, ref: RecordRef) => void;
  discard: (milestone: Milestone) => void;
  resubmit: (milestone: Milestone) => void;
  remove: (milestone: Milestone) => void;
  edit: (project: Project, milestone?: Milestone) => void;
}

// What a panel's links show: a record on one of the plan's tabs, or a stream on Releases.
export interface Follow {
  showRecord: (tab: PlanTab, id: string) => void;
  showStream: (streamId: string) => void;
  showRelease: (releaseId: string) => void;
  showPerson: (personId: string) => void;
  showHire: (hireId: string) => void;
  showAt: (address: RecordAddress) => void;
}

const onTabOf =
  (tab: PlanTab) =>
  (follow: Pick<Follow, "showRecord">, id: string): void => {
    follow.showRecord(tab, id);
  };

// How each column's values are followed, for those that can be: to the records they name, or, for
// a feature's or an activity's release, to its stream.
const linkedPages = new Map<string, (follow: Follow, id: string) => void>([
  ["customerIds", onTabOf("customers")],
  ["projectIds", onTabOf("projects")],
  ["proposalIds", onTabOf("proposals")],
  ["featureIds", onTabOf("features")],
  ["projectId", onTabOf("projects")],
  [
    "releaseId",
    (follow, id) => {
      follow.showRelease(id);
    },
  ],
  [
    featureReleaseColumnKey,
    (follow, id) => {
      follow.showStream(streamOfReleaseGroup(id));
    },
  ],
]);

// The pages the plan's columns are followed to, added Record columns included.
export const planLinks =
  (follow: Follow): LinkedPageOf =>
  (column) => {
    const page = linkedPages.get(column.key);
    return page === undefined
      ? linkedRecords(follow)(column)
      : (id) => {
          page(follow, id);
        };
  };

// A project's dates, from its milestones, with the live ones under any its milestones' drafts
// change.
export function ProjectDates({
  project,
  show,
}: {
  project: Project;
  show: Show;
}) {
  return projectDateColumns.map(([key, label]) => {
    const column = projectDateColumn(key, label);
    const live =
      besideLive(show) && !notYetLive(project.draft)
        ? // The key is always one of the fixed dates.
          // eslint-disable-next-line security/detect-object-injection
          project.liveDates?.[key]
        : undefined;
    const elsewhere = column.changedElsewhere?.(project);
    return (
      <Row
        key={key}
        column={column}
        value={column.value(project)}
        // eslint-disable-next-line security/detect-object-injection
        {...(live === undefined || live === project.dates[key]
          ? elsewhere === undefined
            ? {}
            : { elsewhere }
          : {
              changed: {
                live: dayOrEmpty(live),
                ...(elsewhere === undefined ? {} : { draft: elsewhere.draft }),
              },
            })}
      />
    );
  });
}

// A project's milestones, each with its menu.
export function ProjectMilestones({
  project,
  show,
  canEdit,
  approves,
  nodes,
  menu,
  showMilestones,
  showMilestone,
}: {
  project: Project;
  show: Show;
  canEdit: boolean;
  approves: readonly DecidedKind[];
  nodes: readonly RecordNode[];
  menu: MilestoneMenu;
  showMilestones: ((project: Project) => void) | undefined;
  // Absent for a role that can't open the page showing milestones, which sees their names alone.
  showMilestone: ((milestone: Milestone) => void) | undefined;
}) {
  const pending = isPending(project);
  const editable = canEdit && !removedWhenApplied(project) && !pending;
  const publishDraft = usePublishDraft();
  // Under Drafts applied, rejected drafts taken back, as the Milestones tab takes them back.
  const milestones =
    show === "live"
      ? livePlanRecords(project.milestones)
      : show === "drafts"
        ? withOwnDrafts(
            withDraftsUndone(project.milestones, takenBack, livePlanRecords),
            project.milestones,
          )
        : project.milestones;
  return (
    <RecordSection
      id="project-milestones"
      title="Milestones"
      body={
        <Stack gap="xs">
          {milestones.length === 0 ? (
            <Text c="dimmed">None</Text>
          ) : (
            <Stack gap={0}>
              {milestones.map((milestone) => (
                <div
                  key={milestone.id}
                  className={[details.row, details.itemRow].join(" ")}
                >
                  <div>
                    <MarkRow>
                      <DraftedItem draft={milestone.draft}>
                        <Text
                          fz="sm"
                          td={
                            viewedDraft(milestone.draft, show).draft?.action ===
                            "deleted"
                              ? "line-through"
                              : undefined
                          }
                        >
                          {showMilestone === undefined ? (
                            milestone.name
                          ) : (
                            <RecordLink
                              name={milestone.name}
                              onShow={() => {
                                showMilestone(milestone);
                              }}
                            />
                          )}
                        </Text>
                      </DraftedItem>
                    </MarkRow>
                    <Text fz="xs" c="dimmed">
                      {formatDay(milestone.date)}
                      {milestone.customerDelivery && ", customer delivery"}
                    </Text>
                  </div>
                  <RecordMenu
                    title={milestone.name}
                    node={recordNode("milestone", milestone, "")}
                    canEditDraft={canEdit}
                    actions={{
                      approves,
                      nodes,
                      decide: menu.decide,
                      resubmit: () => {
                        menu.resubmit(milestone);
                      },
                      discard: () => {
                        menu.discard(milestone);
                      },
                      publish:
                        publishDraft &&
                        ((ref) => {
                          publishDraft({ ...noDrafts(), records: [ref] });
                        }),
                    }}
                  >
                    {canEdit && milestone.draft?.action !== "deleted" ? (
                      <>
                        <Menu.Item
                          onClick={() => {
                            menu.edit(project, milestone);
                          }}
                        >
                          Edit…
                        </Menu.Item>
                        {!notYetLive(milestone.draft) && (
                          <Menu.Item
                            color={removingColour}
                            onClick={() => {
                              menu.remove(milestone);
                            }}
                          >
                            Remove milestone
                          </Menu.Item>
                        )}
                      </>
                    ) : undefined}
                  </RecordMenu>
                </div>
              ))}
            </Stack>
          )}
          <ListActions
            actions={[
              ...(editable
                ? [
                    {
                      label: "Add milestone",
                      onClick: () => {
                        menu.edit(project);
                      },
                    },
                  ]
                : []),
              ...(pending || showMilestones === undefined
                ? []
                : [
                    {
                      label: "Show milestones",
                      onClick: () => {
                        showMilestones(project);
                      },
                    },
                  ]),
            ]}
          />
        </Stack>
      }
    />
  );
}
