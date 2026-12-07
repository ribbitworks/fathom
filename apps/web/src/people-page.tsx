// SPDX-License-Identifier: Apache-2.0

// The People page.

import { LoadProblem } from "./load-problem.tsx";
import type {
  ClassAccess,
  DecidedKind,
  HireFill,
  List,
  Person,
} from "@fathom/shared";
import {
  addedColumnsRefusal,
  defaultClasses,
  leftBy,
  seesNextChange,
  sharesViews,
} from "@fathom/shared";
import { Anchor, Button, Group, Loader, Stack } from "@mantine/core";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  columnDraftActions,
  columnRemover,
  ColumnModal,
  useColumnDialog,
} from "./column-editing.tsx";
import { tablePlace } from "./column-places.ts";
import { useDecisionDialog } from "./decision-dialog.tsx";
import { listsQuery } from "./lists.ts";
import { focusSoon } from "./focus.ts";
import { DateControl } from "./date-control.tsx";
import { PageHeader } from "./page-header.tsx";
import {
  TableModeSwitch,
  type TableModeProps,
  useTimelineSwitch,
} from "./timeline-switch.tsx";
import { useTeamColours } from "./org-chart.ts";
import {
  type NewRecord,
  newRecord,
  NewPersonPanel,
  recordQuestion,
} from "./new-person-panel.tsx";
import { entered, newRecordId } from "./new-record-panel.tsx";
import { afterNote, leavingForms } from "./note-editing.tsx";
import { DiscussionProvider } from "./discussion-row.tsx";
import {
  namedBy,
  usePersonDiscussion,
  usePersonNotes,
  useShownId,
  useTodaysPeople,
} from "./person-editing.tsx";
import { useDiscardQuestion } from "./discard-question.tsx";
import { PersonPanel, personPanelId } from "./person-panel.tsx";
import { useNarrow } from "./side-panel.tsx";
import { tablePageClasses } from "./page-styles.ts";
import {
  fillButtonId,
  HireFillAction,
  HireFillForm,
} from "./hire-fill-form.tsx";
import { useEffortConversions } from "./effort.ts";
import { TableTips } from "./table-tips.tsx";
import {
  canFill,
  fillQuestion,
  type HireFilling,
  newFilling,
} from "./hire-fill.ts";
import {
  columnsFor,
  type PeopleActions,
  PeopleGrid,
  peopleKeys,
} from "./people-grid.tsx";
import { isPending, pendingId } from "./grid-drafts.ts";
import { focusWhereOpened } from "./details-focus.ts";
import { focusTableOrHeading } from "./grid-row.tsx";
import type { LinkedColumn } from "./record-table.ts";
import { fillHire } from "./hires.ts";
import { isHire, noticeName, peopleAndHires } from "./people-rows.ts";
import {
  type PeopleData,
  peopleQuery,
  peopleQueryOn,
  useLinkedFeatures,
  withSavedPeople,
} from "./people.ts";
import { peopleRecordActions } from "./people-actions.ts";
import { useSaving } from "./saving.ts";
import { changesOf, PageChanges } from "./saves-settled.ts";
import { useSteady } from "./steady.ts";
import type { ChangeView } from "./table-view-changes.ts";
import { TableReasonLine, useTurnedOff } from "./turned-off.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { formatDay } from "./day-formats.ts";
import type { View } from "./table-view.ts";
import { usePersonTimeline } from "./person-timeline.tsx";
import { today } from "./today.ts";
import { changesFromDay } from "./people-live.ts";
import { peopleOwnDays } from "./calculation-fields.tsx";

const newColumnId = "column-new";

const withPeopleColumns = (
  data: PeopleData,
  change: (columns: PeopleData) => Partial<PeopleData>,
): PeopleData => ({ ...data, ...change(data) });

const cannotAddId = "people-cannot-add";
const newRecordButtonId = "people-new";

export function PeoplePage({
  canEdit,
  canEditHires = false,
  approves = [],
  canEditColumns,
  showDates,
  seesHiringPlan,
  view,
  onView,
  applied,
  onApply,
  open,
  onOpen,
  seesFeatureTeams = false,
  access = { permissions: [], dataClasses: defaultClasses },
  dates,
  timeline,
  mode,
  onMode,
  linkedColumn,
}: TableModeProps & {
  // Whether the shown person's timeline is open under their details, and opening or closing it.
  timeline?: { opened: boolean; onShow: (shown: boolean) => void } | undefined;
  // An added column a link opens, whose menu the table opens with open.
  linkedColumn?: LinkedColumn | undefined;
  // The day People is shown as of, and how to choose another, for a role that sees other dates.
  // On another day only a person's manager changes, from that day, in their details, for a role
  // that may date a change then, as on the Org chart; the rest is read only.
  dates?:
    | {
        day: string | undefined;
        laterDays: boolean;
        changes: boolean;
        // The columns that change from the day, when any do.
        changing?: readonly string[];
        onDay: (day: string | undefined) => void;
      }
    | undefined;
  canEdit: boolean;
  // Whether the user may change planned hires too.
  canEditHires?: boolean;
  // The kinds of draft the user's role approves and rejects.
  approves?: readonly DecidedKind[];
  canEditColumns: boolean;
  showDates: boolean;
  // Whether the user is sent the hiring plan: planned hires' target dates, drafts and history.
  seesHiringPlan: boolean;
  view: View;
  onView: ChangeView;
  // The saved view the view started from, and how to apply one, replacing the current address
  // rather than adding to its history when asked.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  // The person whose details are shown beside the table, by Employee ID, and showing someone's, or
  // nobody's.
  open?: string | undefined;
  onOpen?: (employeeId: string | undefined, replace?: boolean) => void;
  // Whether the reader sees feature teams, which a person's details then list.
  seesFeatureTeams?: boolean;
  // The role's permissions and the classes people's details are kept in, which mark the columns
  // holding them and decide the classes a column may be moved to.
  access?: ClassAccess;
}) {
  const tableTimeline = useTimelineSwitch(mode);
  const showNextChange = seesNextChange(access);
  // The timeline shows people as they are today; a day chosen on the table is for the table alone,
  // and its date row is hidden there.
  const day = tableTimeline.shows ? undefined : dates?.day;
  // Today as the page opened, which People shows until another day is chosen.
  const [opened] = useState(today);
  const query = useQuery(peopleQueryOn(day));
  // The day the people shown are as of, today while undefined, which stays the last one loaded while
  // another day's loads, so the rows, their count and what may be changed on them all agree.
  const [shownDay, setShownDay] = useState(day);
  if (
    query.data !== undefined &&
    !query.isPlaceholderData &&
    shownDay !== day
  ) {
    setShownDay(day);
  }
  const countOn = useCallback(
    (rows: readonly Person[]) =>
      `${peopleAndHires(isHire)(rows)} on ${formatDay(shownDay ?? opened)}`,
    [shownDay, opened],
  );
  const linkedFeatures = useLinkedFeatures(query.data?.fields ?? []);
  const effort = useEffortConversions(query.data?.fields);
  const teamColourOf = useTeamColours();
  // Changes to rows, columns, and anything undated are made on today.
  const changesRows = canEdit && shownDay === undefined;
  // Not while another day's people stay on screen as the day's load, since a change is dated
  // against the people shown.
  const changesFrom =
    shownDay !== undefined &&
    canEdit &&
    dates?.changes === true &&
    !query.isPlaceholderData
      ? shownDay
      : undefined;
  const todays = useTodaysPeople({
    day: shownDay,
    changesFrom,
    people: query.data?.people,
    open,
  });
  // Kept the same while the same columns change, though the route gives them anew each drawing.
  const changingKey = dates?.changing?.join(" ");
  const from = useMemo(
    () =>
      changesFromDay(
        changesFrom,
        todays.data?.people,
        query.data?.people,
        changingKey?.split(" "),
      ),
    [changesFrom, todays.data, query.data, changingKey],
  );
  const narrow = useNarrow();
  const positionHidden = query.data?.positionHidden === true;
  const saving =
    useIsMutating({ mutationKey: [...peopleQuery.queryKey, "change"] }) > 0;
  const lists = useQuery(listsQuery);
  // Adding a person or a planned hire waits for the people and lists, and needs positions seen.
  const addButton = {
    disabled: !query.isSuccess || !lists.isSuccess || positionHidden,
    // The line saying why is above the table, drawn once the lists have loaded too.
    "aria-describedby":
      positionHidden && lists.isSuccess ? cannotAddId : undefined,
  };
  const columnDialog = useColumnDialog();
  // Approving or rejecting drafts, which asks first.
  const decisionDialog = useDecisionDialog();
  const views = useSavedViews({
    table: "people",
    within: peopleQuery.queryKey,
    view,
    applied,
    mode,
    onApply,
    canShare: sharesViews("people", access.permissions),
    blocked: columnDialog.opened || decisionDialog.opened,
    keys: peopleKeys(query.data?.fields),
  });
  // A record's details, or one being added, and a note of its being written, beside the table.
  const notes = usePersonNotes();
  const [beingAdded, setBeingAdded] = useState<NewRecord>();
  // Each New starts a form afresh, with none of a discarded one's fields.
  const [forms, setForms] = useState(0);
  // The record just added, by Fathom's own ID, whose details show once People has it.
  const justAdded = useRef<(person: Person) => boolean>(undefined);
  // The add being saved, so its outcome changes nothing once the form is closed or replaced.
  const submitted = useRef<NewRecord>(undefined);
  // A planned hire being filled in its details.
  const [filling, setFilling] = useState<HireFilling>();
  const mayFill = changesRows && canEditHires && view.show !== "live";
  const shownId = useShownId(open, query.data?.people);
  // Showing another record, as by Back, leaves the fill of the one before.
  const [fillShown, setFillShown] = useState(shownId);
  if (fillShown !== shownId) {
    setFillShown(shownId);
    if (filling !== undefined && filling.hireId !== shownId) {
      setFilling(undefined);
    }
  }
  // Showing another day, as by Back, leaves an add or fill, which are made on today alone.
  const [dayShown, setDayShown] = useState(day);
  if (dayShown !== day) {
    setDayShown(day);
    setBeingAdded(undefined);
    setFilling(undefined);
  }
  const shownRecord = query.data?.people.find(({ id }) => id === shownId);
  const note = notes.note(beingAdded === undefined ? shownId : newRecordId);
  const discussion = usePersonDiscussion(access);
  const discussed = discussion.panel(
    beingAdded === undefined ? shownId : undefined,
  );
  const question = useDiscardQuestion();
  // Showing another record, or adding one, gives up a record being added or filled that holds
  // something, a note changed, and a message being written, asking first.
  const leave = (go: () => void) => {
    leavingForms(
      [
        // An add being saved is let go: once its form is closed, its outcome changes nothing.
        {
          saving: false,
          question:
            beingAdded !== undefined && entered(beingAdded)
              ? recordQuestion(beingAdded.kind)
              : undefined,
          close: () => {
            submitted.current = undefined;
            setBeingAdded(undefined);
          },
        },
        {
          saving: false,
          question:
            filling !== undefined && entered(filling)
              ? fillQuestion
              : undefined,
          close: () => {
            setFilling(undefined);
          },
        },
        discussion.leaving,
      ],
      notes,
      question.ask,
      go,
    );
  };
  // The person whose details are open, with someone the day doesn't list read from today.
  const shownPerson =
    shownRecord ??
    (day === undefined ? undefined : namedBy(todays.data?.people, open));
  const closeShown = () => {
    leave(() => {
      onOpen?.(undefined);
      if (shownPerson === undefined) focusTableOrHeading();
      else focusWhereOpened(shownPerson.id, "preferredName");
    });
  };
  const startFill = (hire: Person) => {
    leave(() => {
      onOpen?.(hire.employeeId, open === hire.employeeId);
      setFilling(newFilling(hire, view.units));
    });
  };
  const showRecord = (employeeId: string | undefined, replace = false) => {
    leave(() => {
      onOpen?.(employeeId, replace);
    });
  };
  const personTimeline = usePersonTimeline({
    people: query.data?.people,
    shown: shownPerson,
    shownOn: day,
    opened: timeline?.opened === true,
    onShow: (opened) => {
      timeline?.onShow(opened);
    },
    showDates,
    seesFeatureTeams,
    dates,
    leave,
    showRecord,
    open,
    narrow,
  });
  useEffect(() => {
    if (justAdded.current === undefined) return;
    const added = query.data?.people.find(
      (one) => justAdded.current?.(one) === true && !isPending(one),
    );
    if (added === undefined) return;
    justAdded.current = undefined;
    onOpen?.(added.employeeId, true);
  }, [query.data, onOpen]);
  const changes = useSaving<PeopleData, Person>({
    queryKey: peopleQueryOn(day).queryKey,
    // The rows a save answers with are today's, so another day's table is read again instead.
    merge: day === undefined ? withSavedPeople : undefined,
    refreshes: day === undefined ? [] : [peopleQuery.queryKey],
    removed: "Someone else has removed this. The people have been refreshed.",
    blocked: columnDialog.opened || views.opened || decisionDialog.opened,
  });
  const { save, undoable } = changes;

  const actions: PeopleActions = {
    ...peopleRecordActions({
      changes,
      data: query.data,
      lists: lists.data,
      approves,
      onDecision: decisionDialog.open,
      from,
    }),
    ...columnDraftActions("people", changes),
    editColumn: (field) => {
      columnDialog.open({ kind: "edit", field });
    },
    removeColumn: columnRemover(
      tablePlace("people"),
      changes,
      withPeopleColumns,
    ),
    ...(access.permissions.includes("data:classify")
      ? {
          moveColumnClass: (field, from) => {
            columnDialog.open({ kind: "move", field, from });
          },
        }
      : {}),
  };

  // Saves the fill as one draft. The form stays open, with what was entered, if it is refused.
  const fill = (hire: Person, request: HireFill) => {
    setFilling((current) => current && { ...current, saving: true });
    save({
      // Readers who see Personal details are told who; the reload says for the rest.
      next: (data) => ({
        ...data,
        people: data.people.map((other) =>
          other.id === hire.id
            ? {
                ...other,
                filler:
                  request.by === "existing person" ? request.personId : null,
              }
            : other,
        ),
      }),
      save: () => fillHire(hire.id, request),
      failure: `Fathom could not fill ${noticeName(hire, lists.data as List[])}.`,
      onFailed: () => {
        setFilling((current) => current && { ...current, saving: false });
      },
      onSaved: (changeSetId, before) => {
        setFilling(undefined);
        justAdded.current = ({ id, employeeId }) =>
          request.by === "new person"
            ? employeeId === request.employeeId
            : id === request.personId;
        undoable(changeSetId, before);
      },
    });
  };

  const choosesDay = useSteady((next: string | undefined) => {
    leave(() => {
      dates?.onDay(next);
    });
  });
  // The timeline shows People as they are today, so offers no other day.
  const laterDays = tableTimeline.shows ? undefined : dates?.laterDays;
  const cannotAdd = changesRows && positionHidden;
  const columnsFull = useTurnedOff(
    changesRows && canEditColumns
      ? addedColumnsRefusal("people", query.data?.fields.length ?? 0)
      : undefined,
    TableReasonLine,
  );
  // Kept while what it draws is the same, as the table draws its rows again when it isn't.
  const above = useMemo(
    () =>
      laterDays === undefined && !cannotAdd && columnsFull.line === null
        ? undefined
        : () => (
            <>
              {cannotAdd && (
                <TableReasonLine id={cannotAddId}>
                  This role can't add people, since it can't see positions.
                </TableReasonLine>
              )}
              {columnsFull.line}
              {laterDays !== undefined && (
                <DateControl
                  day={day}
                  laterDays={laterDays}
                  onDay={choosesDay}
                />
              )}
            </>
          ),
    [day, laterDays, choosesDay, cannotAdd, columnsFull.line],
  );
  let content: ReactNode;
  if (query.isPending || lists.isPending || effort.loading) {
    content = <Loader role="status" aria-label="Loading" />;
  } else if (query.isError || lists.isError || effort.failed) {
    content = (
      <LoadProblem
        what="the people"
        onRetry={() => {
          void query.refetch();
          void lists.refetch();
          effort.retry();
        }}
      />
    );
  } else {
    // The column dialog is part of the loaded page, since it needs the columns and lists.
    content = (
      <>
        <TableTips>
          <PeopleGrid
            showNextChange={showNextChange}
            dayLink={personTimeline.dayLink}
            linkedFeatures={linkedFeatures}
            effortConversions={effort.conversions}
            selected={shownId}
            closeSelected={closeShown}
            linkedColumn={linkedColumn}
            teamColourOf={teamColourOf}
            day={shownDay ?? opened}
            count={countOn}
            dataClasses={access.dataClasses}
            // On a day where nothing can be changed, People is read as approved, as the Org chart is.
            withDrafts={shownDay === undefined || changesFrom !== undefined}
            onOpen={
              onOpen &&
              ((person) => {
                showRecord(person.employeeId);
              })
            }
            onFill={mayFill ? startFill : undefined}
            panels={personTimeline.stacked([
              ...(beingAdded === undefined
                ? []
                : [
                    {
                      key: "person",
                      id: personPanelId,
                      name: "details",
                      node: (
                        <NewPersonPanel
                          key={forms}
                          record={beingAdded}
                          onRecord={(update) => {
                            setBeingAdded(
                              (current) => current && update(current),
                            );
                          }}
                          people={query.data.people}
                          lists={lists.data}
                          allColumns={columnsFor(
                            query.data.fields,
                            lists.data,
                            query.data.order,
                            showDates,
                            query.data.people,
                            {
                              showPosition: !positionHidden,
                              showHireDates: seesHiringPlan,
                              canAddHires: canEditHires,
                              linkedFeatures,
                              effortConversions: effort.conversions,
                              ...(showNextChange
                                ? {
                                    nextChange: {
                                      dayLink: personTimeline.dayLink,
                                    },
                                  }
                                : {}),
                            },
                          )}
                          narrow={narrow}
                          notes={notes}
                          onAdd={(request, refused) => {
                            afterNote(notes, question.ask, () => {
                              const id = pendingId();
                              const saving = { ...beingAdded, saving: true };
                              submitted.current = saving;
                              setBeingAdded(saving);
                              actions.add(
                                [{ id, request }],
                                ([saved]) => {
                                  if (submitted.current !== saving) return;
                                  submitted.current = undefined;
                                  setBeingAdded(undefined);
                                  justAdded.current = ({ id }) => id === saved;
                                },
                                () => {
                                  if (submitted.current !== saving) return;
                                  submitted.current = undefined;
                                  setBeingAdded({ ...saving, saving: false });
                                },
                                refused,
                              );
                            });
                          }}
                          onCancel={() => {
                            leave(() => {
                              focusSoon(newRecordButtonId);
                            });
                          }}
                        />
                      ),
                    },
                  ]),
              ...(beingAdded !== undefined ||
              open === undefined ||
              onOpen === undefined
                ? []
                : [
                    {
                      key: "person",
                      id: personPanelId,
                      name: "details",
                      node: (
                        <PersonPanel
                          timeline={personTimeline.details}
                          shownOn={day}
                          employeeId={open}
                          show={view.show}
                          units={view}
                          showDates={showDates}
                          showNextChange={showNextChange}
                          showHireDates={seesHiringPlan}
                          canEditHires={canEditHires}
                          seesFeatureTeams={seesFeatureTeams}
                          narrow={narrow}
                          elsewhere={(person) =>
                            !isHire(person) && (
                              <Anchor
                                size="sm"
                                renderRoot={(props) => (
                                  <Link
                                    {...props}
                                    to="/org-chart"
                                    search={{
                                      person: person.employeeId,
                                      // The chart leaves out someone who has left unless people
                                      // still report to them.
                                      ...(leftBy(person, today())
                                        ? { departed: "shown" as const }
                                        : {}),
                                    }}
                                  />
                                )}
                              >
                                Show on org chart
                              </Anchor>
                            )
                          }
                          onPerson={showRecord}
                          onFollow={(next) => {
                            onOpen(next, true);
                          }}
                          onChange={
                            changesRows || changesFrom !== undefined
                              ? actions.update
                              : undefined
                          }
                          changesFrom={changesFrom}
                          changing={dates?.changing}
                          notes={notes}
                          hireFill={(hire, shownPeople, columns) =>
                            filling?.hireId === hire.id
                              ? {
                                  form: (
                                    <HireFillForm
                                      hire={hire}
                                      people={shownPeople}
                                      lists={lists.data}
                                      columns={columns}
                                      filling={filling}
                                      onFilling={(update) => {
                                        setFilling(
                                          (current) =>
                                            current && update(current),
                                        );
                                      }}
                                      notes={notes}
                                      onFill={(request) => {
                                        afterNote(notes, question.ask, () => {
                                          fill(hire, request);
                                        });
                                      }}
                                      onCancel={() => {
                                        question.ask(
                                          entered(filling)
                                            ? fillQuestion
                                            : undefined,
                                          () => {
                                            setFilling(undefined);
                                            focusSoon(fillButtonId);
                                          },
                                        );
                                      }}
                                    />
                                  ),
                                }
                              : {
                                  action: (
                                    <HireFillAction
                                      hire={hire}
                                      people={shownPeople}
                                      columns={columns}
                                      onPerson={showRecord}
                                      onFill={
                                        mayFill && canFill(hire, lists.data)
                                          ? () => {
                                              startFill(hire);
                                            }
                                          : undefined
                                      }
                                    />
                                  ),
                                }
                          }
                          onClose={closeShown}
                        />
                      ),
                    },
                  ]),
              ...(note === undefined ? [] : [note]),
              ...(discussed === undefined ? [] : [discussed]),
            ])}
            people={query.data.people}
            fields={query.data.fields}
            order={query.data.order}
            lists={lists.data}
            canEdit={changesRows || changesFrom !== undefined}
            changesFrom={from}
            canEditHires={canEditHires}
            approves={approves}
            saving={saving}
            canEditColumns={canEditColumns}
            showDates={showDates}
            seesHiringPlan={seesHiringPlan}
            showPosition={query.data.positionHidden !== true}
            actions={actions}
            view={view}
            onView={onView}
            timeline={onMode && tableTimeline.timeline}
            above={above}
            saved={views.saved}
          />
        </TableTips>
        {question.dialog}
        {decisionDialog.modal}
        {views.dialogs}
        <ColumnModal<PeopleData>
          state={columnDialog}
          place={tablePlace("people")}
          fields={query.data.fields}
          lists={lists.data}
          saving={changes}
          permissions={access.permissions}
          ownDays={peopleOwnDays(access.dataClasses, access.permissions)}
          withColumns={withPeopleColumns}
          newColumnButton={newColumnId}
        />
      </>
    );
  }

  return (
    <DiscussionProvider value={discussion.opening}>
      <PageChanges value={changesOf(peopleQueryOn(day).queryKey)}>
        <Stack gap="md" className={tablePageClasses.tablePage}>
          <PageHeader
            title="People"
            beside={
              onMode && (
                <TableModeSwitch
                  offered={tableTimeline.offered}
                  mode={mode}
                  onMode={onMode}
                />
              )
            }
            action={
              // Changing People's columns takes changing people, so needs these rows too.
              changesRows && (
                <Group gap="xs">
                  {canEditColumns && (
                    <Button
                      id={newColumnId}
                      variant="default"
                      {...columnsFull.control}
                      onClick={() => {
                        columnDialog.open({ kind: "new" });
                      }}
                    >
                      New column
                    </Button>
                  )}
                  {/* The live people alone are read only. */}
                  {view.show !== "live" && (
                    <Button
                      id={newRecordButtonId}
                      variant="filled"
                      {...addButton}
                      onClick={() => {
                        leave(() => {
                          onOpen?.(undefined);
                          setForms((count) => count + 1);
                          setBeingAdded(newRecord(view.units));
                        });
                      }}
                    >
                      New person
                    </Button>
                  )}
                </Group>
              )
            }
          />
          {content}
        </Stack>
      </PageChanges>
    </DiscussionProvider>
  );
}
