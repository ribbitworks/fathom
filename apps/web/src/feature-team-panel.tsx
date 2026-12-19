// SPDX-License-Identifier: Apache-2.0

// A feature team's details beside the org chart, and the form that adds one.

import type { Refusal } from "./api.ts";
import { useDetailsFocus } from "./details-focus.ts";
import { focusOrigin, nowhere } from "./focus.ts";
import {
  capitalized,
  type Choice,
  type FeatureTeam,
  featureTeamColumnNames,
  featureTeamLengths,
  type FeatureTeamRequest,
  type OrgChartPerson,
  type PaletteColour,
  type Show,
  type TeamHire,
} from "@fathom/shared";
import { Menu, Text } from "@mantine/core";
import {
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { expectedWords, formatMonth } from "./day-formats.ts";
import {
  featureTeamsQuery,
  liveTeam,
  teamAsShown,
  plannedHireOrder,
  teamHireWords,
  type TeamPerson,
  teamPersonOf,
} from "./feature-teams.ts";
import { DraftedName } from "./drafted-value.tsx";
import { draftOffer } from "./menu-offer.ts";
import { NewRecordPanel, newRecordId } from "./new-record-panel.tsx";
import { aboutPerson, reportingWords } from "./people-rows.ts";
import classes from "./record-details.module.css";
import { RecordSection, DetailSections } from "./record-details.tsx";
import { Row } from "./record-detail-row.tsx";
import {
  type RecordEditingContext,
  useRecordEditing,
} from "./record-editing.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import { type Column, noOthers, noRecordProblem } from "./record-table.ts";
import type { CellValue } from "./table-view.ts";
import { CopyLinkItem, KeyAfter, RecordKey } from "./record-key.tsx";
import { MenuTitle } from "./draft-details.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { actionsFor } from "./row-controls.tsx";
import { SidePanelFrame, sidePanelScroll } from "./side-panel.tsx";
import {
  FilledIn,
  marksIn,
  useDraftView,
  viewedDraft,
} from "./status-mark.tsx";
import { discardWords, type DraftLike } from "./draft-marks.ts";
import { ColourMenu, ColourRow } from "./colour-menu.tsx";
import { today } from "./today.ts";
import { removingColour } from "./theme.ts";

export const featureTeamPanelId = "feature-team-panel";
const titleId = "feature-team-panel-title";

export const noFeatureTeamEdits: FeatureTeamEdits = {
  leads: false,
  undated: false,
  dates: false,
};

export interface FeatureTeamEdits {
  // Adds teams and changes their leads, which take effect from the day shown.
  leads: boolean;
  // Renames, removes and colours teams, which take no date, so only on today's chart.
  undated: boolean;
  // Changes teams from an earlier day than today.
  dates: boolean;
}

export interface FeatureTeamActions {
  create: (
    request: FeatureTeamRequest,
    refused: (refusal: Refusal) => boolean,
  ) => void;
  // A rename or change of the lead names the server's refusal under its row.
  rename: (team: FeatureTeam, name: string, refused: RefusedIn) => void;
  lead: (
    team: FeatureTeam,
    leadId: string | null,
    from: string | undefined,
    refused: RefusedIn,
  ) => void;
  removeTeam: (team: FeatureTeam) => void;
  discard: (team: FeatureTeam) => void;
  resubmit: (team: FeatureTeam) => void;
  colour: (
    team: FeatureTeam,
  ) => (colour: PaletteColour | null) => Promise<void>;
}

// Where the server's refusal of a change shows: what names it under its field, saying whether it
// could, and the field the change was made in, which a refusal naming no field is about.
export interface RefusedIn {
  about?: string;
  onRefused: (refusal: Refusal) => boolean;
}

// A change made in one of the team's rows.
type TeamChange = Partial<Pick<FeatureTeamRequest, "name" | "leadId">>;

// The team's own fields, so a panel holds no other kind of record.
const onlyKind = "";

const byName = new Intl.Collator(undefined, { sensitivity: "base" });

// Everyone who may be chosen as a team's lead, by name: people, each described by their
// position and the team they are on or whom they report to, then planned hires, each by when it's
// expected, after its position where its name isn't made from it.
function teamChoices(people: readonly OrgChartPerson[]): Choice[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  const aboutOf = ({ position, managerId, planned }: OrgChartPerson) => {
    if (planned !== undefined) {
      // A name made from the position says it already, so the line starts with when.
      return planned.shownId === undefined
        ? aboutPerson(position, expectedWords(planned))
        : capitalized(expectedWords(planned));
    }
    const manager = managerId === null ? undefined : byId.get(managerId);
    return aboutPerson(
      position,
      manager && reportingWords(manager.teamName, manager.preferredName),
    );
  };
  return people
    .filter((person) => person.left !== true)
    .sort(
      (a, b) =>
        Number(a.planned !== undefined) - Number(b.planned !== undefined) ||
        byName.compare(a.preferredName, b.preferredName),
    )
    .map((person) => ({
      id: person.id,
      label: person.preferredName,
      description: aboutOf(person),
      retired: false,
    }));
}

const noneRemoving: ReadonlySet<string> = new Set();

// Why a planned hire can't be chosen from the day shown, as the server would refuse it: one drafted
// to be removed, or one not yet expected, which leads no earlier than its month's first day.
function hireTurnedOff(
  people: readonly OrgChartPerson[],
  removing: ReadonlySet<string>,
  day: string,
): (choice: Choice) => string | undefined {
  const expected = new Map(
    people.flatMap(({ id, planned }) =>
      planned === undefined || planned.undated === true
        ? []
        : [[id, planned.expected] as const],
    ),
  );
  return ({ id }) => {
    if (removing.has(id)) return "Drafted to be removed";
    const month = expected.get(id);
    return month !== undefined && day < `${month}-01`
      ? `Can't lead before ${formatMonth(month)}`
      : undefined;
  };
}

// Whether a choice is a planned hire named by its position and ID, as its card names it.
function hireMadeName(
  people: readonly OrgChartPerson[],
): (id: string) => boolean {
  const made = new Set(
    people.flatMap(({ id, planned }) =>
      planned?.shownId === undefined ? [] : [id],
    ),
  );
  return (id) => made.has(id);
}

// The rows the team's values are shown and changed in, offering everyone on the chart as its lead.
// Allocations to its work make its members, so their row is read only.
function teamColumns(
  people: readonly OrgChartPerson[],
  choices: Choice[],
  canRename: boolean,
  turnedOff: (choice: Choice) => string | undefined,
): Record<"name" | "leadId" | "members", Column<FeatureTeam, TeamChange>> {
  const filledIn = hireMadeName(people);
  return {
    name: fieldColumn("name", "text", {
      label: featureTeamColumnNames.name,
      required: true,
      choices: [],
      multiple: false,
      maxLength: featureTeamLengths.name,
      readOnly: !canRename,
    }),
    leadId: {
      ...fieldColumn<FeatureTeam, TeamChange>("leadId", "choice", {
        label: featureTeamColumnNames.leadId,
        required: false,
        choices,
        multiple: false,
        emptyLabel: "None",
      }),
      choiceTurnedOff: turnedOff,
      choiceFilledIn: filledIn,
    },
    members: fieldColumn<FeatureTeam, TeamChange>("members", "choice", {
      label: "Members",
      required: false,
      choices,
      multiple: true,
      emptyLabel: "None",
      readOnly: true,
    }),
  };
}

// The planned hires on a team, from their allocations as its people are.
const plannedHiresColumn = {
  key: "plannedHires",
  label: "Planned hires",
  kind: "text",
  multiple: false,
  choices: [],
  required: false,
} as const satisfies Parameters<typeof Row>[0]["column"];

function MemberName({ person }: { person: TeamPerson }) {
  const { name, hire } = person;
  if (hire === undefined) return name;
  return (
    <>
      {hire.shownId === undefined ? name : <FilledIn>{name}</FilledIn>}
      <KeyAfter record={{ kind: "hire", keyNumber: hire.keyNumber }} />
    </>
  );
}

// The second line starts under the name, so it sets in past the dot that hangs before the first.
function HireEntry({
  hire,
  marked,
  children,
}: {
  hire: TeamHire;
  marked?: DraftLike | undefined;
  children: ReactNode;
}) {
  const show = useDraftView();
  const { draft: shown } = viewedDraft(marked, show);
  /* v8 ignore next 5 -- screen layout: only how far the line under a dot is set in */
  const setIn = !marksIn(marked, show)
    ? ""
    : shown?.state === "rejected"
      ? classes.underRinged
      : classes.underDot;
  return (
    <span className={classes.twoLines}>
      <span>{children}</span>
      <Text component="span" size="sm" c="dimmed" className={setIn}>
        {teamHireWords(hire)}
      </Text>
    </span>
  );
}

function PeopleList({
  members,
  personOf,
}: {
  members: readonly string[];
  personOf: (personId: string) => TeamPerson;
}) {
  const sorted = members
    .map((personId) => ({ personId, person: personOf(personId) }))
    .sort((a, b) => byName.compare(a.person.name, b.person.name));
  return (
    <ul className={classes.reports}>
      {sorted.map(({ personId, person }) => (
        <li key={personId}>
          <MemberName person={person} />
        </li>
      ))}
    </ul>
  );
}

function HireList({
  hires,
}: {
  hires: readonly { personId: string; name: string; hire: TeamHire }[];
}) {
  return (
    <ul className={classes.spacedList}>
      {[...hires].sort(plannedHireOrder).map(({ personId, name, hire }) => (
        <li key={personId}>
          <HireEntry hire={hire}>
            <MemberName person={{ name, hire }} />
          </HireEntry>
        </li>
      ))}
    </ul>
  );
}

// A team's Members row lists its people alone; its planned hires have a row of their own under it
// while it has any.
function MemberRows({
  column,
  members,
  personOf,
}: {
  column: Column<FeatureTeam, TeamChange>;
  members: readonly string[];
  personOf: (personId: string) => TeamPerson;
}) {
  const people = members.filter(
    (personId) => personOf(personId).hire === undefined,
  );
  const hires = members.flatMap((personId) => {
    const { name, hire } = personOf(personId);
    return hire === undefined ? [] : [{ personId, name, hire }];
  });
  return (
    <>
      <Row column={column} value={people}>
        {people.length === 0 ? undefined : (
          <PeopleList members={people} personOf={personOf} />
        )}
      </Row>
      {hires.length > 0 && (
        <Row
          column={plannedHiresColumn}
          value={hires.map(({ personId }) => personId)}
        >
          <HireList hires={hires} />
        </Row>
      )}
    </>
  );
}

export function FeatureTeamPanel({
  team,
  ...rest
}: {
  // The team shown, or none for a new one.
  team: FeatureTeam | undefined;
  // The day the chart shows, which changes take effect from, or undefined for today.
  day: string | undefined;
  // Everyone on the org chart, who may be named on it and chosen as its lead.
  people: readonly OrgChartPerson[];
  // The planned hires among them a draft removes, which can't lead a team.
  removing?: ReadonlySet<string>;
  edits: FeatureTeamEdits;
  show: Show;
  narrow: boolean;
  actions: FeatureTeamActions;
  // Told what a team's details were opened from, for focus to go back to.
  onClose: (from?: () => HTMLElement | undefined) => void;
}) {
  return team === undefined ? (
    <NewFeatureTeamPanel
      {...rest}
      onClose={() => {
        rest.onClose();
      }}
    />
  ) : (
    <TeamDetails team={team} {...rest} />
  );
}

// A new team's name and lead, added together.
function NewFeatureTeamPanel({
  day,
  people,
  removing = noneRemoving,
  narrow,
  actions,
  onClose,
}: {
  day: string | undefined;
  people: readonly OrgChartPerson[];
  removing?: ReadonlySet<string>;
  narrow: boolean;
  actions: FeatureTeamActions;
  onClose: () => void;
}) {
  const [entered, setEntered] = useState<
    Record<"name" | "leadId", string | string[]>
  >({ name: "", leadId: [] });
  const { editingOf, unfinished, withRefused, refuseEntered } =
    useRecordEditing<FeatureTeam, TeamChange>();
  const choices = useMemo(() => teamChoices(people), [people]);
  const columns = teamColumns(
    people,
    choices,
    true,
    hireTurnedOff(people, removing, day ?? today()),
  );
  const shownColumns = [columns.name, columns.leadId];
  const context: RecordEditingContext<FeatureTeam, TeamChange> = {
    id: newRecordId,
    kind: onlyKind,
    values: entered,
    adding: true,
    others: noOthers,
    recordProblem: noRecordProblem,
    save: (_change, column, value) => {
      setEntered((current) => ({ ...current, [column.key]: value }));
    },
  };
  const editing = editingOf(context);
  return (
    <NewRecordPanel<FeatureTeam, TeamChange, FeatureTeamRequest>
      panelId={featureTeamPanelId}
      title="New feature team"
      narrow={narrow}
      saving={false}
      table={{
        recordProblem: noRecordProblem,
        // Each value entered, as the panel holds it, rather than the changes each row makes.
        request: () => ({
          name: (entered.name as string).trim(),
          leadId: (entered.leadId as string[])[0] ?? null,
          ...(day === undefined ? {} : { from: day }),
        }),
      }}
      columns={shownColumns}
      kind={onlyKind}
      values={entered}
      others={noOthers}
      unfinished={unfinished(newRecordId)}
      shown={shownColumns}
      withRefused={(found) => withRefused(newRecordId, shownColumns, found)}
      onRefused={(found) => {
        refuseEntered(newRecordId, found, shownColumns);
      }}
      onAdd={actions.create}
      onCancel={onClose}
    >
      <RecordSection id="new-feature-team-details" title="Details">
        <Row
          column={columns.name}
          value={entered.name}
          editing={editing(columns.name)}
        />
        <Row
          column={columns.leadId}
          value={entered.leadId}
          editing={editing(columns.leadId)}
        />
      </RecordSection>
    </NewRecordPanel>
  );
}

function TeamDetails({
  team,
  day,
  people,
  removing = noneRemoving,
  edits,
  show,
  narrow,
  actions,
  onClose,
}: {
  team: FeatureTeam;
  day: string | undefined;
  people: readonly OrgChartPerson[];
  removing?: ReadonlySet<string>;
  edits: FeatureTeamEdits;
  show: Show;
  narrow: boolean;
  actions: FeatureTeamActions;
  onClose: (from: () => HTMLElement | undefined) => void;
}) {
  const openedFrom = useRef<() => HTMLElement | undefined>(nowhere);
  // Before the details take focus.
  useLayoutEffect(() => {
    openedFrom.current = focusOrigin();
  }, []);
  useDetailsFocus(team.id, titleId);
  const { closeStale, editingOf, refuseSaved } = useRecordEditing<
    FeatureTeam,
    TeamChange
  >();
  const choices = useMemo(() => teamChoices(people), [people]);
  const personOf = useMemo(() => teamPersonOf(team, people), [team, people]);
  const asShown = teamAsShown(team, show, day ?? today(), today());
  const shown = asShown?.team ?? team;
  const live = liveTeam(team);
  const draft = show === "live" ? undefined : team.draft;
  // The draft marking the team and the values it changes, in any view that doesn't take it back,
  // so the Draft view decides how they show.
  const ownDraft = asShown?.draft;
  const markedHere = (key: string) =>
    ownDraft?.action === "changed" && ownDraft.changed.includes(key)
      ? ownDraft
      : undefined;
  const changes = edits.leads && show !== "live";
  // The panel's buttons offer the team's own draft; deciding it is the Drafts page's.
  const teamOffer = draftOffer({
    hasDraft: draft !== undefined,
    rejected: draft?.state === "rejected",
    unpublished: draft?.unpublished === true,
    editsDraft: changes,
    discardable: draft?.discardable === true,
    decides: false,
    publishes: false,
  });
  const removes = changes && edits.undated && draft?.action !== "deleted";
  const teamKey = { kind: "team", keyNumber: team.keyNumber } as const;
  const columns = teamColumns(
    people,
    choices,
    edits.undated,
    hireTurnedOff(people, removing, day ?? today()),
  );
  // The server's refusal of a change made in a row, named in that row's editor, opened again on what
  // was chosen, while the panel is still shown; another team's is a new panel. Otherwise, or for a
  // field the row isn't, a notification names it.
  const refusedIn = (
    column: Column<FeatureTeam, TeamChange>,
    chosen: CellValue,
  ): RefusedIn => ({
    about: column.key,
    onRefused: ({ field, reason }) => {
      return (
        field === column.key && refuseSaved(context, column, chosen, reason)
      );
    },
  });
  const save = (
    change: TeamChange,
    column: Column<FeatureTeam, TeamChange>,
    chosen: CellValue,
  ) => {
    if (change.name !== undefined) {
      actions.rename(team, change.name, refusedIn(column, chosen));
    }
    if (change.leadId !== undefined) {
      actions.lead(team, change.leadId, day, refusedIn(column, chosen));
    }
  };
  const context: RecordEditingContext<FeatureTeam, TeamChange> = {
    id: team.id,
    kind: onlyKind,
    values: Object.fromEntries(
      Object.values(columns).map((column) => [column.key, column.value(shown)]),
    ),
    save: changes && draft?.action !== "deleted" ? save : undefined,
    others: noOthers,
    recordProblem: noRecordProblem,
  };
  closeStale(context);
  const editing = editingOf(context);
  const lead = shown.leadId === null ? undefined : personOf(shown.leadId);
  const nameDraft = markedHere("name");
  const leadDraft = asShown?.leadChange?.draft;
  return (
    <SidePanelFrame
      id={featureTeamPanelId}
      titleId={titleId}
      title={shown.name}
      marked={(heading) => (
        <DraftedName draft={ownDraft}>{heading}</DraftedName>
      )}
      actions={
        <PanelMoreMenu label={actionsFor(shown.name)}>
          <MenuTitle>{shown.name}</MenuTitle>
          <CopyLinkItem record={teamKey} />
          {changes && (teamOffer.resubmit || teamOffer.discard || removes) && (
            <Menu.Divider />
          )}
          {changes && teamOffer.resubmit && (
            <Menu.Item
              onClick={() => {
                actions.resubmit(team);
              }}
            >
              Resubmit
            </Menu.Item>
          )}
          {changes && teamOffer.discard && (
            <Menu.Item
              onClick={() => {
                actions.discard(team);
              }}
            >
              {discardWords(team.draft)}
            </Menu.Item>
          )}
          {removes && (
            <Menu.Item
              color={removingColour}
              onClick={() => {
                actions.removeTeam(team);
              }}
            >
              Remove feature team
            </Menu.Item>
          )}
        </PanelMoreMenu>
      }
      subtitle={<RecordKey record={teamKey} />}
      narrow={narrow}
      close={{
        label: "Close feature team",
        onClose: () => {
          onClose(openedFrom.current);
        },
      }}
    >
      <div className={sidePanelScroll}>
        <DetailSections>
          {draft?.state === "rejected" && draft.reason !== undefined && (
            <Text size="sm">Reason: {draft.reason}</Text>
          )}
          <RecordSection id="feature-team-details" title="Details">
            <Row
              column={columns.name}
              value={columns.name.value(shown)}
              changed={
                nameDraft === undefined
                  ? undefined
                  : { live: columns.name.live(nameDraft), draft: nameDraft }
              }
              editing={editing(columns.name)}
            />
            <ColourRow
              colour={team.colour}
              menu={
                edits.undated &&
                live !== undefined &&
                draft?.action !== "deleted" && (
                  <ColourMenu
                    current={team.colour}
                    name={shown.name}
                    look="change"
                    save={actions.colour(team)}
                    refreshes={featureTeamsQuery.queryKey}
                  />
                )
              }
            />
          </RecordSection>
          <RecordSection id="feature-team-members" title="Members">
            <Row
              column={columns.leadId}
              value={columns.leadId.value(shown)}
              changed={
                leadDraft === undefined
                  ? undefined
                  : {
                      live: columns.leadId.live(leadDraft),
                      draft: leadDraft,
                      from: asShown?.leadChange?.from,
                    }
              }
              editing={editing(columns.leadId)}
            >
              {lead === undefined ? undefined : lead.hire === undefined ? (
                <Text>{lead.name}</Text>
              ) : (
                <HireEntry hire={lead.hire} marked={leadDraft}>
                  <MemberName person={lead} />
                </HireEntry>
              )}
            </Row>
            <MemberRows
              column={columns.members}
              members={shown.members}
              personOf={personOf}
            />
          </RecordSection>
        </DetailSections>
      </div>
    </SidePanelFrame>
  );
}
