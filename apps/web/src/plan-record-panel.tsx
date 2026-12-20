// SPDX-License-Identifier: Apache-2.0

// The side panel that shows a plan record's details beside its table.

import { activityColumnGroups, activityColumns } from "./activity-table.tsx";
import {
  type Activity,
  type DecidedKind,
  type Feature,
  type Project,
  type ProjectPlan,
  type Proposal,
  type Show,
} from "@fathom/shared";
import {
  featureColumnGroups,
  featureColumns,
  featureRecordProblem,
} from "./feature-table.tsx";
import {
  choicesAs,
  livePlanRecords,
  planRecordsAsShown,
  type PlanChange,
  savedKind,
} from "./plan-table.tsx";
import {
  featureTeamColour,
  type Planned,
  plannedColour,
} from "./planning-columns.tsx";
import {
  customerColumnGroups,
  customerColumns,
  milestoneColumnGroups,
  milestoneColumns,
  projectColumnGroups,
  projectColumns,
  projectDateColumns,
  proposalColumnGroups,
  proposalColumns,
} from "./project-grids.tsx";
import {
  allMilestones,
  isProposal,
  type PlanRecord,
  projectPlanQuery,
  setPlanningColour,
  type PlanRecordKind,
  type PlanTab,
  type TableChoices,
} from "./projects.ts";
import { ScopeHistory } from "./scope-history.tsx";
import { type AddsByKey, withAdding } from "./add-from-panel.tsx";
import { recordIn } from "./live-records.ts";
import {
  type ActivitiesOf,
  listingActivities,
  projectActivityFields,
} from "./activity-list.tsx";
import { ColourMenu, ColourRow } from "./colour-menu.tsx";
import { ColumnDetails, HeldBackLine } from "./column-details.tsx";

import { RecordPanel } from "./record-details.tsx";
import type { Column, ColumnGroup, RecordTable } from "./record-table.ts";
import type { NoteOpening } from "./note-editing.tsx";
import {
  type Follow,
  type MilestoneMenu,
  planLinks,
  ProjectDates,
  ProjectMilestones,
} from "./plan-record-details.tsx";
import type { RecordNode } from "./record-drafts.ts";
import { RecordKey } from "./record-key.tsx";
import type { SidePanel } from "./side-panel.tsx";
import type { View } from "./table-view.ts";
import type { Saving } from "./saving.ts";
import { isPending, markingDraft } from "./grid-drafts.ts";
import { staysLive, besideLive } from "./draft-marks.ts";

export const panelId = "project-record-panel";
export const panelTitleId = "project-record-panel-title";

// The headed groups each kind's details show its own columns in.
const columnGroupsOf: Record<PlanRecordKind, readonly ColumnGroup[]> = {
  customer: customerColumnGroups,
  project: projectColumnGroups,
  proposal: proposalColumnGroups,
  milestone: milestoneColumnGroups,
  feature: featureColumnGroups,
  activity: activityColumnGroups,
};

// The tabs whose records each page or tab shows the details of beside its table: Features shows the
// projects and proposals that name its features too, so the roadmap stays in view.
export const detailTabs: Readonly<Record<PlanTab, readonly PlanTab[]>> = {
  projects: ["projects"],
  proposals: ["proposals"],
  customers: ["customers"],
  milestones: ["milestones"],
  features: ["features", "projects", "proposals"],
  activities: ["activities"],
};

// The details of the record open beside the table, as the tab's table shows them, each value a
// draft changes with its live value under it, and a project's dates and milestones.
export function recordPanel({
  tab,
  plan,
  choices,
  open,
  narrow,
  show,
  units,
  editsKind,
  editsFeatureTeams,
  approves,
  seesFeatures,
  nodes,
  onClose,
  menu,
  showMilestones,
  showFeatures,
  activitiesOf,
  follow,
  onChange,
  changeReason,
  notes,
  adds,
}: {
  tab: PlanTab;
  plan: ProjectPlan;
  choices: TableChoices;
  open: string | undefined;
  narrow: boolean;
  show: Show;
  // The units and decimal places the table shows its columns in.
  units: Pick<View, "units" | "places">;
  // Whether the user may change a kind of record here.
  editsKind: (type: PlanRecordKind) => boolean;
  editsFeatureTeams: boolean;
  approves: readonly DecidedKind[];
  // Whether the user's role sees features, which a scope history lists and a customer's details
  // show a Features row for.
  seesFeatures: boolean;
  nodes: readonly RecordNode[];
  onClose: () => void;
  menu: MilestoneMenu;
  // Where the project's milestones show, if anywhere the role opens.
  showMilestones: ((project: Project) => void) | undefined;
  // Shows Features with only those a proposal names.
  showFeatures?: ((proposal: Proposal) => void) | undefined;
  // Set for a role that sees activities.
  activitiesOf?: ActivitiesOf | undefined;
  follow: Follow;
  onChange: (
    type: PlanRecordKind,
    record: PlanRecord,
    change: PlanChange,
    saving?: Saving,
  ) => void;
  // Saves the reason for a draft removing a feature from a proposal.
  changeReason: (
    featureId: string,
    proposal: Proposal,
    reason: string | null,
  ) => void;
  notes: NoteOpening;
  // The New options of a kind of record's pickers, by their columns' keys.
  adds: (type: PlanRecordKind) => AddsByKey;
}): SidePanel | undefined {
  if (open === undefined) return undefined;
  const shownOf = (
    type: PlanRecordKind,
    records: readonly PlanRecord[],
    columns: () => readonly Column<never, PlanChange>[],
    {
      recordProblem,
      liveColumns,
    }: {
      recordProblem?: RecordTable<never, PlanChange, unknown>["recordProblem"];
      // The columns as they are live, for a kind whose details fill in a value on a Live line.
      liveColumns?: () => readonly Column<never, PlanChange>[];
    } = {},
  ) => {
    const held = records.find(({ id }) => id === open);
    if (held === undefined) return undefined;
    const record = recordIn(
      records,
      planRecordsAsShown(show, records),
      open,
      show,
    );
    return record === undefined
      ? undefined
      : {
          type,
          record,
          held,
          columns,
          ownDraft: markingDraft(held.draft, show),
          recordProblem,
          liveColumns,
        };
  };
  const shownFrom: Readonly<Record<PlanTab, () => ReturnType<typeof shownOf>>> =
    {
      projects: () =>
        shownOf("project", plan.projects, () =>
          listingActivities(
            projectColumns(choices).filter(
              ({ key }) => !projectDateColumns.some(([date]) => date === key),
            ),
            activitiesOf === undefined
              ? undefined
              : {
                  ...projectActivityFields,
                  activities:
                    show === "live"
                      ? livePlanRecords(plan.activities)
                      : plan.activities,
                  of: activitiesOf,
                  onShow: (id) => {
                    follow.showRecord("activities", id);
                  },
                  mayAdd: editsKind("activity"),
                },
          ),
        ),
      proposals: () =>
        shownOf(
          "proposal",
          plan.proposals,
          () => proposalColumns(choices, showFeatures),
          {
            liveColumns: () =>
              proposalColumns(choicesAs(choices, true), showFeatures),
          },
        ),
      customers: () =>
        shownOf("customer", plan.customers, () =>
          customerColumns(choices, seesFeatures),
        ),
      milestones: () =>
        shownOf("milestone", allMilestones(plan), () =>
          milestoneColumns(choices),
        ),
      features: () =>
        shownOf(
          "feature",
          plan.features,
          () =>
            featureColumns(choices, {
              editsCommitments: editsKind("project"),
              editsFeatureTeams,
            }),
          {
            recordProblem: featureRecordProblem,
            liveColumns: () => featureColumns(choicesAs(choices, true)),
          },
        ),
      activities: () =>
        shownOf("activity", plan.activities, () =>
          activityColumns(choices, { editsFeatureTeams }),
        ),
    };
  // The tab is always one of the fixed tabs.
  // eslint-disable-next-line security/detect-object-injection
  const found = detailTabs[tab]
    .map((one) =>
      // eslint-disable-next-line security/detect-object-injection
      shownFrom[one](),
    )
    .find((one) => one !== undefined);
  if (found === undefined) return undefined;
  const {
    type,
    record: shown,
    held,
    ownDraft,
    recordProblem,
    liveColumns,
  } = found;
  const liveRecord =
    liveColumns === undefined ||
    !besideLive(show) ||
    ownDraft?.action !== "changed"
      ? undefined
      : livePlanRecords([held]).at(0);
  const liveShown =
    liveColumns === undefined || liveRecord === undefined
      ? undefined
      : { record: liveRecord, columns: liveColumns() };
  const columns = withAdding(found.columns(), adds(type));
  const canEdit = editsKind(type);
  // Projects and proposals, which name features, show their scope history to those who see them,
  // once saved.
  const scope =
    "featureIds" in shown && seesFeatures && !isPending(held) ? (
      <ScopeHistory
        type={isProposal(held) ? "proposal" : "project"}
        record={shown}
        features={choices.features}
        show={show}
        onShow={(featureId) => {
          follow.showRecord("features", featureId);
        }}
        onChangeReason={
          isProposal(held) && canEdit
            ? (featureId, reason) => {
                changeReason(featureId, held, reason);
              }
            : undefined
        }
      />
    ) : null;
  const colour =
    type === "feature" || type === "activity" ? (
      <PlanningColourRow
        type={type}
        record={shown as Feature | Activity}
        draft={ownDraft}
        choices={choices}
        chooses={
          type === "feature" ? plan.canColourFeatures : editsKind("activity")
        }
      />
    ) : null;
  const extra =
    type === "project" ? (
      <ProjectMilestones
        project={shown as Project}
        show={show}
        canEdit={canEdit}
        approves={approves}
        nodes={nodes}
        menu={menu}
        showMilestones={showMilestones}
        showMilestone={
          showMilestones &&
          (({ id }) => {
            follow.showRecord("milestones", id);
          })
        }
      />
    ) : null;
  return {
    key: "record",
    id: panelId,
    name: "details",
    node: (
      <RecordPanel
        id={panelId}
        titleId={panelTitleId}
        recordId={shown.id}
        title={shown.name}
        colour={
          type === "feature" || type === "activity"
            ? plannedColour(choices, shown as Planned)
            : null
        }
        narrow={narrow}
        draft={ownDraft}
        onClose={onClose}
        subtitle={
          <RecordKey record={{ kind: type, keyNumber: shown.keyNumber }} />
        }
      >
        <HeldBackLine record={shown} />
        <ColumnDetails
          ownRows={
            type === "project" && (
              <ProjectDates project={shown as Project} show={show} />
            )
          }
          // Each record's details start in the units the table shows.
          key={shown.id}
          columns={columns}
          liveShown={liveShown}
          units={units}
          record={shown}
          kind={savedKind}
          ownDraft={ownDraft}
          drafted={held}
          recordProblem={recordProblem}
          canEdit={canEdit}
          linkedPageOf={planLinks(follow)}
          onChange={(change, saving) => {
            onChange(type, shown, change, saving);
          }}
          // The kind is always one of the fixed kinds.
          // eslint-disable-next-line security/detect-object-injection
          sections={columnGroupsOf[type]}
          after={colour === null ? undefined : { featureTeamId: colour }}
          notes={notes}
          files={{ kind: type, savesAtOnce: false }}
          discussion={type}
        />
        {extra}
        {scope}
      </RecordPanel>
    ),
  };
}

// A feature's or an activity's Colour: its own, or else its feature team's, which a record with no
// team doesn't have. A colour is no draft, so it is chosen only for a record already approved and
// not being removed.
function PlanningColourRow({
  type,
  record,
  draft,
  choices,
  chooses,
}: {
  type: "feature" | "activity";
  record: Feature | Activity;
  draft: PlanRecord["draft"];
  choices: Pick<TableChoices, "featureTeamColours">;
  chooses: boolean;
}) {
  const inherited =
    record.featureTeamId === null ||
    !choices.featureTeamColours.has(record.featureTeamId)
      ? undefined
      : featureTeamColour(choices, record.featureTeamId);
  const settable = staysLive(draft);
  return (
    <ColourRow
      colour={record.colour}
      inherited={inherited}
      menu={
        chooses &&
        settable && (
          <ColourMenu
            current={record.colour}
            inherited={inherited}
            name={record.name}
            look="change"
            save={(colour) => setPlanningColour(type, record.id, colour)}
            refreshes={projectPlanQuery.queryKey}
          />
        )
      }
    />
  );
}
