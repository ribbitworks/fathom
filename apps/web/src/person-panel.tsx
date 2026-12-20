// SPDX-License-Identifier: Apache-2.0

// One person's or planned hire's details in a side panel, beside People or the org chart.

import { freshFor } from "./api.ts";
import {
  hasMadeName,
  leftBy,
  type Person,
  type Show,
  draftRemoves,
} from "@fathom/shared";
import { Alert, Button, Group, Loader, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { cellKinds } from "./cell-kinds.tsx";
import { listsQuery } from "./lists.ts";
import { PersonFeatureTeams } from "./person-feature-teams.tsx";
import { useTeamColours } from "./org-chart.ts";
import {
  columnsFor,
  type Column,
  datedKey,
  teamNameColumn,
  withTeamColours,
} from "./people-grid.tsx";
import {
  isHire,
  personKeyOf,
  rowName,
  type RowChange,
  personKind,
} from "./people-rows.ts";
import { RecordKey } from "./record-key.tsx";
import { changedFrom, managerChangesFrom } from "./person-change.ts";
import type { NoteOpening } from "./note-editing.tsx";
import { useEffortConversions } from "./effort.ts";
import { useChosenUnits } from "./record-editing.tsx";
import { peopleQueryOn } from "./people.ts";
import { useLinkable, useLookupTexts } from "./linkable-reads.ts";
import { planAddress } from "./projects.ts";
import { departedOn } from "./people-departed.ts";
import { linkedRecords, useShowPerson } from "./record-links.ts";
import {
  personPanelId,
  personPanelTitleId,
  type EditingContext,
  namedBy,
  usePersonEditing,
  useTodaysPeople,
  useShownId,
} from "./person-editing.tsx";
import { DiscussionRow } from "./discussion-row.tsx";
import classes from "./record-details.module.css";
import {
  factsInDetails,
  RecordLink,
  RecordLinks,
  RecordSection,
  RecordPanel,
} from "./record-details.tsx";
import { ChoiceRenamings, inUnitsWords, Row } from "./record-detail-row.tsx";
import { isEmpty, onRow } from "./grid-columns.tsx";
import {
  markedFor,
  marksColumn,
  choiceRenamings,
  teamRenamings,
  heldBack,
  heldBackWhy,
  isPendingId,
  markingDraft,
} from "./grid-drafts.ts";
import { ReasonLine } from "./turned-off.tsx";
import { shownSchema } from "./live-records.ts";
import { colourOf } from "./record-table.ts";
import {
  DraftedPartItem,
  FilledIn,
  leftWarning,
  MarkedItem,
} from "./status-mark.tsx";
import { type DraftLike, notYetLive, besideLive } from "./draft-marks.ts";
import type { CellValue, View } from "./table-view.ts";
import { formatDay, plannedWords } from "./day-formats.ts";
import { TimelinePreview } from "./person-timeline.tsx";
import { today } from "./today.ts";
import { changesFromDay, livePeople, peopleAsShown } from "./people-live.ts";
import { recordProblem } from "./people-requests.ts";
import type { Saving } from "./saving.ts";

export { personPanelId };

const byName = new Intl.Collator(undefined, { sensitivity: "base" });

// The person shown: the one the address names, or the record New is adding, shown by its own ID
// while it has none to be named by.
export type ShownPerson =
  | { employeeId: string; adding?: undefined }
  | { employeeId: string | undefined; adding: string };

export function PersonPanel({
  employeeId,
  adding,
  show,
  showDates,
  showReportingSince,
  showNextChange = false,
  showHireDates = showDates,
  canEditHires = false,
  seesFeatureTeams = true,
  teams = "reporting",
  narrow,
  elsewhere,
  onPerson,
  onFollow,
  onClose,
  onChange,
  changesFrom,
  changing = [datedKey],
  notes,
  hireFill,
  shownOn,
  timeline,
  units = {},
}: {
  // The units and decimal places People shows its columns in, which its values are spelled out and
  // first edited in.
  units?: Pick<View, "units" | "places">;
  // The person's timeline at the end of their details, for a role that sees start and end dates.
  timeline?:
    | Omit<ComponentProps<typeof TimelinePreview>, "personId" | "shownOn">
    | undefined;
  // The day the page beside it shows, or none for today.
  shownOn?: string | undefined;
  // The earlier day the page beside shows, from which only a change of manager is made.
  changesFrom?: string | undefined;
  // The columns that change from that day.
  changing?: readonly string[] | undefined;
  // What the Draft menu of the page beside it shows.
  show: Show;
  showDates: boolean;
  // Whether the reader is sent the day each person's manager is theirs from.
  showReportingSince: boolean;
  // Whether the reader is sent people's Next change, which its date links to the page's day.
  showNextChange?: boolean;
  // Whether the reader sees planned hires' target dates, which come with the hiring plan.
  showHireDates?: boolean;
  // Whether the reader may change planned hires, as well as people.
  canEditHires?: boolean;
  // Whether the reader sees feature teams, listed in the person's details.
  seesFeatureTeams?: boolean;
  // Which teams the person is shown in: their reporting team, with its name and their direct
  // reports, or, beside the feature team chart, their feature teams alone.
  teams?: "reporting" | "feature-teams";
  narrow: boolean;
  // A link to the record on the other page that shows it, such as the org chart from People.
  elsewhere: (person: Person) => ReactNode;
  onPerson: (employeeId: string) => void;
  // Puts the person shown in the address again, under their new ID, in place of their old one.
  onFollow: (employeeId: string) => void;
  onClose: () => void;
  // Saves a change to the record, for those who may change people.
  onChange?:
    ((person: Person, change: RowChange, saving?: Saving) => void) | undefined;
  // Opens a note, which the page holds, since a note is written in a panel of its own.
  notes: NoteOpening;
  // For a planned hire, what filling it adds: an action under its heading, or a form in place of its
  // details while it is being filled.
  hireFill?:
    | ((
        hire: Person,
        people: readonly Person[],
        columns: readonly Column[],
      ) => { action?: ReactNode; form?: ReactNode })
    | undefined;
} & ShownPerson) {
  // While a record being added saves, what the page last read is shown, and nothing is read again
  // until the server answers, so the add goes first.
  const read = adding === undefined || !isPendingId(adding);
  const query = useQuery({
    ...peopleQueryOn(shownOn),
    enabled: read,
    staleTime: freshFor,
  });
  const lists = useQuery({ ...listsQuery, enabled: read, staleTime: freshFor });
  const linked = useLinkable(query.data?.fields, {
    people: query.data?.people,
    hiresFilled: query.data?.hiresFilled,
    own: ["people"],
    read,
  });
  const effort = useEffortConversions(query.data?.fields, { read });
  const lookups = useLookupTexts(query.data?.fields, show, {
    people: query.data?.people,
    hiresFilled: query.data?.hiresFilled,
    peopleColumns: query.data,
    lists: lists.data,
    conversions: effort.conversions,
    read,
  });
  const navigate = useNavigate();
  const showHire = useShowPerson();
  const renamings = useMemo(
    () =>
      new Map([
        ...choiceRenamings(lists.data ?? []),
        ...teamRenamings(query.data?.people ?? []),
      ]),
    [lists.data, query.data?.people],
  );
  const teamColourOf = useTeamColours(read);
  const { closeStale, editingOf } = usePersonEditing(notes);
  // A column that offers units is edited in the unit People shows at first, and the unit can be
  // changed while editing without changing the table.
  const editUnits = useChosenUnits(units.units);
  const onDay = query.data?.people ?? [];
  const found = namedBy(onDay, employeeId);
  const todays = useTodaysPeople({
    day: shownOn,
    changesFrom,
    people: query.data?.people,
    open: employeeId,
  });
  // Someone who has left by another day isn't among its people, so they are shown as they are
  // today, only read, beside those still reporting to them then.
  const departed =
    found === undefined && employeeId !== undefined
      ? departedOn(todays.data?.people, employeeId, shownOn)
      : undefined;
  const people = departed === undefined ? onDay : [...onDay, departed];
  const followedId = useShownId(
    employeeId,
    query.data === undefined ? undefined : people,
  );
  const shownId = adding ?? followedId;
  const drafted = people.find(({ id }) => id === shownId);
  const renamed =
    adding === undefined && namedBy(people, employeeId) === undefined
      ? drafted?.employeeId
      : undefined;
  const follow = useEffectEvent(onFollow);
  useEffect(() => {
    if (renamed !== undefined) follow(renamed);
  }, [renamed]);
  // The page shows the panel only with an ID or a record being added.
  const shown = drafted?.id ?? (adding === undefined ? employeeId : adding);
  const frame = (
    title: string,
    content: ReactNode,
    draft?: DraftLike,
    // The line under the title, such as the record's key.
    subtitle?: ReactNode,
  ) => (
    <RecordPanel
      id={personPanelId}
      titleId={personPanelTitleId}
      recordId={shown}
      title={title}
      subtitle={subtitle}
      narrow={narrow}
      draft={draft}
      onClose={onClose}
    >
      {content}
    </RecordPanel>
  );
  if (
    query.isPending ||
    lists.isPending ||
    effort.loading ||
    (found === undefined && todays.isLoading)
  ) {
    return frame("Details", <Loader role="status" aria-label="Loading" />);
  }
  if (
    query.isError ||
    lists.isError ||
    effort.failed ||
    (found === undefined && todays.isError)
  ) {
    return frame(
      "Details",
      <Alert color="red" role="alert">
        <Group justify="space-between">
          Fathom could not load this person.
          <Button
            variant="light"
            color="red"
            size="xs"
            onClick={() => {
              void query.refetch();
              void lists.refetch();
              if (todays.isError) void todays.refetch();
              effort.retry();
            }}
          >
            Try again
          </Button>
        </Group>
      </Alert>,
    );
  }
  const asShown = peopleAsShown(people, show);
  const person = asShown.find(({ id }) => id === drafted?.id);
  if (person === undefined) {
    if (drafted === undefined) {
      // Today's people hold everyone the role is shown, whatever the day, the departed and those
      // yet to start included where the role sees them, so an ID they lack names nobody.
      const today = namedBy(todays.data?.people, employeeId);
      const unlisted =
        shownOn === undefined || today === undefined
          ? undefined
          : { person: today, day: shownOn };
      // Someone who isn't employed on the day shown is named in the heading, so the words under
      // it need not name them again.
      return frame(
        unlisted === undefined
          ? "Details"
          : rowName(unlisted.person, lists.data),
        <>
          {unlisted !== undefined ? (
            <Text>Not employed on {formatDay(unlisted.day)}.</Text>
          ) : (
            // A record being added is shown once its draft row is drawn, a moment after Add.
            employeeId !== undefined && <Text>No one has ID {employeeId}.</Text>
          )}
          {timeline !== undefined && unlisted !== undefined && (
            <TimelinePreview
              personId={unlisted.person.id}
              shownOn={unlisted.day}
              {...timeline}
            />
          )}
        </>,
      );
    }
    const name = rowName(drafted, lists.data);
    return frame(
      name,
      <Text>
        {draftRemoves(drafted)
          ? "Drafted to be removed."
          : drafted.draft?.state === "rejected"
            ? "Rejected, so not added."
            : "Only drafted to be added, so not live yet."}
      </Text>,
    );
  }
  const kind = person.kind ?? personKind;
  const schema = shownSchema(show, query.data.fields, lists.data);
  const columnsAmong = (among: readonly Person[]) =>
    columnsFor(
      schema.fields,
      schema.lists,
      query.data.order,
      showDates,
      among,
      {
        showPosition: query.data.positionHidden !== true,
        showHireDates,
        showReportingSince,
        linked,
        effortConversions: effort.conversions,
        lookups,
        ...(showNextChange
          ? { nextChange: { dayLink: timeline?.dayLink } }
          : {}),
      },
    );
  const allColumns = withTeamColours(
    [...columnsAmong(asShown), teamNameColumn],
    teamColourOf,
  );
  // Each column's warning among everyone as they are live, for a drafted value's live line, as on
  // a table's Live row.
  const liveWarnings = new Map(
    columnsAmong(livePeople(people)).map(({ key, status }) => [key, status]),
  );
  const columns = allColumns
    .filter((column) => column.offeredOn?.(kind) ?? true)
    .map((column) => onRow(column, person, kind));
  const byKey = new Map(columns.map((column) => [column.key, column]));
  // People's own columns, in its order and with its labels, then those added to it.
  const details = columns.filter(
    (column) => column.field === undefined && column.key !== teamNameColumn.key,
  );
  const added = columns.filter((column) => column.field !== undefined);
  // Only someone with reports leads a team that a name can be given to.
  const teamName =
    person.isManager === true ? byKey.get(teamNameColumn.key) : undefined;
  const manager = asShown.find(({ id }) => id === person.manager?.id);
  const nameOf = (one: Person) => rowName(one, lists.data);
  const named = (one: Person) =>
    hasMadeName(one) ? <FilledIn inLink>{nameOf(one)}</FilledIn> : nameOf(one);
  // Today's reports, and those who have not started yet, by name; those who have left are not. A
  // person's planned reports are on People, beside them; a planned manager's are its only reports.
  const day = shownOn ?? today();
  const reportsAmong = (among: readonly Person[]) =>
    among.filter(
      (one) =>
        (isHire(person) || !isHire(one)) &&
        one.manager?.id === person.id &&
        !leftBy(one, day),
    );
  const shownIds = new Set(reportsAmong(asShown).map(({ id }) => id));
  // Beside live, a report drafted in is marked as a draft, and one drafted away stays, dimmed and
  // marked Live, as a drafted value is.
  const allLiveReports = reportsAmong(livePeople(people));
  const liveReports = besideLive(show) ? allLiveReports : [];
  const liveIds = new Set(allLiveReports.map(({ id }) => id));
  const draftedIds = new Set(reportsAmong(people).map(({ id }) => id));
  // A report a draft brings in, or takes away to another manager, as a part of the person a draft
  // adds or removes, in any Draft view, which decides how it shows.
  const draftOf = new Map(people.map(({ id, draft }) => [id, draft]));
  const partOf = (id: string) =>
    !draftedIds.has(id)
      ? ("removed" as const)
      : !liveIds.has(id)
        ? ("added" as const)
        : undefined;
  const reports = [
    ...reportsAmong(asShown),
    ...liveReports.filter(({ id }) => !shownIds.has(id)),
  ].sort((a, b) => byName.compare(nameOf(a), nameOf(b)));
  const left = leftBy(person, day);
  const position = byKey.get("positionId");
  const edited = (column: Column) => editUnits.inUnits(column);
  const valuesOf = (one: Person): Record<string, CellValue> =>
    Object.fromEntries(
      allColumns.map((column) => [column.key, edited(column).value(one)]),
    );
  // The live values alone are only read, as on People, since every change makes a draft; so is a
  // record drafted to be removed or held by another's changes, and a planned hire to those who may
  // not change planned hires. Its values are checked beside everyone else's, as People shows them.
  const live = livePeople(people).find(({ id }) => id === person.id);
  // How a change is sent: as made, or, from another day, dated, while the person's line today can
  // change from it.
  const from = changesFromDay(
    changesFrom,
    today(),
    todays.data?.people,
    people,
    changing,
  );
  // On another day, a person's manager changes only while their line can, and Position and Has reports
  // where the role may change values then.
  const lineChanges = from !== undefined && managerChangesFrom(person.id, from);
  const changesOnDay = (key: string) =>
    changing.includes(key) && (key !== datedKey || lineChanges);
  const sent: ((change: RowChange) => RowChange) | undefined =
    from === undefined
      ? (change) => change
      : !isHire(person) && changing.some(changesOnDay)
        ? (change) => changedFrom(change, person.id, from)
        : undefined;
  const context: EditingContext = {
    id: person.id,
    kind,
    name: nameOf(person),
    files: { kind: isHire(person) ? "hire" : "person", savesAtOnce: false },
    values: valuesOf(person),
    save:
      onChange === undefined ||
      departed !== undefined ||
      show === "live" ||
      heldBack(drafted as Person) ||
      (isHire(person) && !canEditHires) ||
      sent === undefined
        ? undefined
        : (change, _column, _value, saving) => {
            onChange(person, sent(change), saving);
          },
    others: () => asShown.filter(({ id }) => id !== person.id).map(valuesOf),
    recordProblem,
    onUnit: editUnits.onUnit,
  };
  closeStale(context);
  const editing = editingOf(context);
  // The person's draft, whatever the view, which marks them and the values it changes, so the Draft
  // view decides how they show.
  // The person shown is found by the drafted person's id, so is always one.
  const ownDraft = markingDraft((drafted as Person).draft, show);
  // How a Record column's records are followed: a person's details here, or any other record on its
  // own page.
  const linkedPageOf = linkedRecords({
    showRecord: (tab, id) => {
      void navigate(planAddress(tab, id));
    },
    showPerson: (id) => {
      onPerson((asShown.find((one) => one.id === id) as Person).employeeId);
    },
    showHire,
    showAt: (address) => {
      void navigate(address);
    },
  });
  const linkedLinks = (column: Column) => {
    const ids = column.value(person) as string[];
    const onShow = linkedPageOf(column);
    return ids.length === 0 || onShow === undefined ? undefined : (
      <RecordLinks column={column} ids={ids} onShow={onShow} />
    );
  };
  const rowOf = (column: Column) => {
    // A length is shown as typed, so only an amount is spelled out in its units.
    const spelled =
      column.kind === "number"
        ? inUnitsWords(column, units, person)
        : undefined;
    const special =
      column.linksTo !== undefined ? (
        linkedLinks(column)
      ) : spelled !== undefined ? (
        <Text inherit>{spelled}</Text>
      ) : column.key === "managerId" && manager !== undefined ? (
        <>
          <MarkedItem
            tone={person.managerLeft === true ? "warning" : undefined}
            words={leftWarning.words}
            spoken={leftWarning.spoken}
          >
            <RecordLink
              name={named(manager)}
              onShow={() => {
                onPerson(manager.employeeId);
              }}
            />
          </MarkedItem>
        </>
      ) : (
        column.details?.(person)
      );
    const draft =
      ownDraft?.action === "changed" &&
      marksColumn(ownDraft, column, drafted as Person)
        ? ownDraft
        : undefined;
    return (
      <Row
        key={column.key}
        column={markedFor(column, drafted as Person)}
        value={column.value(person)}
        colour={colourOf(column, person)}
        changed={
          draft === undefined
            ? undefined
            : {
                live: column.live(draft, person),
                // Only a record drafted to be added has no live copy, and its draft changes no value.
                liveColour: colourOf(column, { ...person, ...live }),
                // The live record's own facts, such as a coming value, since the drafted record's
                // shouldn't show through where the live one has none.
                liveFacts: factsInDetails(column, live as Person),
                draft,
                warning: liveWarnings.get(column.key)?.(live as Person),
                named: column.draftedChange?.(person),
                // An amount spells its unit out, as the value above it does.
                liveContent:
                  spelled === undefined ||
                  live === undefined ||
                  isEmpty(column.live(draft, person))
                    ? undefined
                    : inUnitsWords(column, units, live),
              }
        }
        editing={
          changesFrom === undefined || changesOnDay(column.key)
            ? editing(edited(column))
            : undefined
        }
        marked={ownDraft}
        facts={factsInDetails(column, person)}
        // Reports to draws its own, Left, with the manager's link.
        warning={special === undefined ? column.status?.(person) : undefined}
      >
        {special}
      </Row>
    );
  };
  const fill = isHire(person)
    ? hireFill?.(person, asShown, allColumns)
    : undefined;
  const heldWhy = heldBackWhy(drafted as Person);
  return frame(
    nameOf(person),
    // Read here too, since the Org chart shows these details beside no table.
    <ChoiceRenamings value={renamings}>
      <div>
        <Group gap={0} align="baseline">
          <MarkedItem
            tone={
              left
                ? "warning"
                : person.expected === undefined
                  ? undefined
                  : "planned"
            }
            words={
              left
                ? leftWarning.words
                : person.expected === undefined
                  ? undefined
                  : plannedWords({
                      expected: person.expected,
                      undated: person.undated,
                    })
            }
            spoken={left ? leftWarning.spoken : undefined}
          >
            {position !== undefined && (
              <Text c="dimmed">
                {cellKinds.choice.inWords(position, position.value(person))}
              </Text>
            )}
          </MarkedItem>
        </Group>
        {elsewhere(person)}
        {fill?.action}
        {heldWhy !== undefined && (
          <ReasonLine id="record-held-back">{heldWhy}</ReasonLine>
        )}
      </div>
      {fill?.form ?? (
        <>
          <RecordSection id="person-details" title="Details">
            {details.map(rowOf)}
            <DiscussionRow
              subject={{
                kind: isHire(person) ? "hire" : "person",
                id: person.id,
              }}
            />
          </RecordSection>
          {added.length > 0 && (
            <RecordSection id="person-columns" title="Columns">
              {added.map(rowOf)}
            </RecordSection>
          )}
          {teams === "reporting" && (
            <RecordSection id="person-reporting" title="Reporting">
              {teamName !== undefined && rowOf(teamName)}
              <div className={classes.row}>
                <dt className={classes.label}>Direct reports</dt>
                <dd className={classes.value}>
                  {reports.length === 0 ? (
                    <Text c="dimmed">None</Text>
                  ) : (
                    <ul className={classes.reports}>
                      {reports.map((report) => (
                        <li key={report.id}>
                          <DraftedPartItem
                            draft={draftOf.get(report.id)}
                            part={partOf(report.id)}
                          >
                            <RecordLink
                              name={named(report)}
                              onShow={() => {
                                onPerson(report.employeeId);
                              }}
                            />
                          </DraftedPartItem>
                          {typeof report.startDate === "string" &&
                            report.startDate > day && (
                              <Text span c="dimmed" size="sm" ml={8}>
                                Starts {formatDay(report.startDate)}
                              </Text>
                            )}
                        </li>
                      ))}
                    </ul>
                  )}
                </dd>
              </div>
            </RecordSection>
          )}
          {!isHire(person) && (
            <PersonFeatureTeams
              read={read}
              shownOn={shownOn}
              personId={person.id}
              employeeId={person.employeeId}
              seesFeatureTeams={seesFeatureTeams}
            />
          )}
          {timeline !== undefined &&
            !isHire(person) &&
            !notYetLive(ownDraft) && (
              <TimelinePreview
                personId={person.id}
                shownOn={shownOn}
                {...timeline}
              />
            )}
        </>
      )}
    </ChoiceRenamings>,
    ownDraft?.action === "changed" ? undefined : ownDraft,
    <RecordKey
      record={personKeyOf({
        keyNumber: person.keyNumber,
        hire: isHire(person),
      })}
    />,
  );
}
