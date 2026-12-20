// SPDX-License-Identifier: Apache-2.0

// Reading the People table as each reader may see it, today or on another day, with drafts and
// planned hires. Part of the data access layer.

import { type Database, fieldOfValue, type Reader } from "@fathom/db";
import {
  changesLinesOn,
  changesValuesOn,
  draftKey,
  type Person,
  type PersonDraft,
  recordsReads,
  seesBuiltInColumn,
  seesEmployment,
  seesField,
  seesNextChange,
  seesPeopleOverTime,
  unseenMark,
  columnOfComing,
  comingDayField,
  comingValueField,
} from "@fathom/shared";
import { hiresFilledShown } from "./hires-filled.ts";
import { type PeopleViews, peopleViewsOf } from "./people-views.ts";
import { firstOffered, listChoices } from "./built-in-lists.ts";
import {
  type Actor,
  mostSensitive,
  requireView,
  seesSensitivity,
} from "../access.ts";
import type { Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  shownDrafted,
  draftFields,
  eachShown,
  listedDraft,
  ownPart,
  type Recorded,
  shownWithBeneath,
  takesBack,
} from "./draft-records.ts";
import { draftMakers } from "./draft-makers.ts";
import {
  draftStanding,
  fieldEditorsOf,
  sharedVersion,
} from "./draft-standing.ts";
import { fillsBeyondSight } from "./fills.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { readColumnsOut, readColumnsState } from "./column-state.ts";
import {
  type LiveValues,
  noLiveValues,
  seesColumn,
  typeOf,
} from "./column-types.ts";
import {
  personDraftSights,
  readRecordsShown,
  sightToDecide,
} from "./linked-people.ts";
import { readToday } from "./settings.ts";
import { readTeamsCarried } from "./feature-team-fills.ts";
import { readTeamsOfMembers } from "./feature-team-reads.ts";
import { hireRow, readHiresIn } from "./hire-reads.ts";
import { keyNumberOf, readKeyNumbers } from "./record-keys.ts";
import { shownReporting, text } from "./reporting.ts";
import { datedDayFieldsOf, datedDaysIn } from "./dated-changes.ts";
import { detailOfField } from "./dated-fields.ts";
import {
  comingColumnValuesShown,
  comingValueFields,
  comingValuesShown,
  plannedValuesAsComing,
  readPlannedValues,
  withComingValues,
} from "./coming-values.ts";
import { readPersonDraftsSeen, seesEveryDay } from "./planned-lines.ts";
import {
  type ColumnInfo,
  readerKeyOf,
  type TableColumns,
  valueField,
} from "./values.ts";
import {
  personFields,
  personalDetailFields,
  meaningOn,
  shownValuesOf,
} from "./person-fields.ts";
import {
  personTier,
  seesPersonField,
  unseenColumnFields,
} from "./person-tiers.ts";
import { countedHidden, listedToday } from "./listed-people.ts";
import { shownStateOf, withStateMoved } from "./shown-states.ts";
import { currentOn, readLive } from "./people-reads.ts";
import {
  type NextChanges,
  readNextChanges,
  withNextChanges,
} from "./next-changes-read.ts";
import { draftsAsShown, readPersonDrafts } from "./drafts.ts";
import { draftsOn } from "./people-drafts-on.ts";
import { withComingLines, withLineEditors } from "./people-drafts-shown.ts";

export interface PeopleRead {
  people: Person[];
  columns: ColumnInfo[];
  // Whether the actor cannot see the Positions list's tier, so the people read have no positions.
  positionHidden: boolean;
  // Today, how many people People hides from the reader, as countedHidden sets out, less those a
  // planned hire's placeholder stands in for.
  hiddenRows: number;
  // Today, for those who see the hiring plan: who filled each hire left out because its person is
  // read instead, by hire.
  hiresFilled?: Record<string, string>;
  // What the access history records of an answer sending the rows given, of those read, and who
  // filled each hire where it sends that.
  viewsOf: (
    sent: readonly Person[],
    hiresFilled?: Readonly<Record<string, string>>,
  ) => PeopleViews;
}

export type PeoplePageRead = PeopleRead &
  Awaited<ReturnType<typeof readColumnsOut>>;

const byName = new Intl.Collator("en", { sensitivity: "base" });

// How each kind of People read is made within its transaction, from today, and the other day shown.
type ReadIn<Read extends PeopleRead> = (
  transaction: Transaction,
  actor: Actor,
  today: string,
  on?: string,
) => Promise<Read>;

// People today, or on another day, which needs the views it shows. People and their drafts are read
// as of one moment, so an approval saved meanwhile is seen whole or not at all.
async function peopleAsOf<Read extends PeopleRead>(
  database: Database,
  actor: Actor,
  { on, asOf }: { on?: string | undefined; asOf?: string | undefined },
  readIn: ReadIn<Read>,
): Promise<Read> {
  const today = asOf ?? (await readToday(database));
  const day = on === today ? undefined : on;
  if (day !== undefined) {
    requireView(
      actor,
      day > today ? "orgChartFutureDates" : "orgChartOtherDates",
    );
  }
  const read = await database.transaction(
    (transaction) => readIn(transaction, actor, today, day),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  // Another day tells who was or will be employed then, which is Personal.
  return day === undefined
    ? read
    : {
        ...read,
        viewsOf: (sent, filled) => ({
          ...read.viewsOf(sent, filled),
          personal: true,
        }),
      };
}

const rowsIn: ReadIn<PeopleRead> = (transaction, actor, today, on) =>
  readPeopleIn(transaction, actor, today, on);

// The columns are read once for the rows and for the columns sent beside them, and the columns are
// judged by the classes the rows are.
const pageIn: ReadIn<PeoplePageRead> = async (
  transaction,
  actor,
  today,
  on,
) => {
  const state = await readColumnsState(
    transaction,
    actor.user.id,
    undefined,
    draftsAsShown,
  );
  const columns = await columnsWithAdded(
    transaction,
    actor.user.id,
    false,
    "people",
    state,
  );
  const read = await readPeopleIn(transaction, actor, today, on, columns);
  return {
    ...read,
    ...(await readColumnsOut(
      transaction,
      { ...actor, dataClasses: columns.dataClasses },
      "people",
      state,
    )),
  };
};

// Everyone the actor may see, by preferred name, as their drafts make them, with the columns whose
// values they may see, and each draft as they may see it, followed by the planned hires they see,
// as readHires sets out, by ID. A person a draft removes is shown as they are, with the draft.
// Users who cannot see Personal details see only those current today, so the list reveals no start
// or end date, and receive no dates. Each person's state means Hired, or Left once their end date
// has passed.
export const readPeople = (
  database: Database,
  actor: Actor,
  asOf?: string,
): Promise<PeopleRead> => peopleAsOf(database, actor, { asOf }, rowsIn);

// People's page: the rows today or on another day, with the columns as the page shows them and their
// order, all as of one moment. On another day, those employed then, as their manager, team, and state
// were then, with every planned hire not yet filled on a later day and none on an earlier one, since
// past plans are not kept. Other days need the classes the Org chart's do, and show drafts, planned
// hires' too, only to those who may make changes from the day, as the Org chart shows people's.
export const readPeoplePage = (
  database: Database,
  actor: Actor,
  on?: string,
): Promise<PeoplePageRead> => peopleAsOf(database, actor, { on }, pageIn);

const fieldOrder = [
  ...personFields,
  "nextChange",
  ...comingValueFields,
  "comingManagerId",
  "comingFrom",
];

// Each hiring state's meaning, and the first state offered for each meaning a person can have, so
// a person shows their own state while it has the meaning their end date gives them, and otherwise
// the first of that meaning.
async function readStates(reader: Reader) {
  const choices = await listChoices(reader, "hiring-states");
  const meanings = new Map(choices.map(({ id, meaning }) => [id, meaning]));
  const first = {
    hired: await firstOffered(reader, "hiring-states", "hired"),
    left: await firstOffered(reader, "hiring-states", "left"),
  };
  return (person: Recorded, today: string): string => {
    const meaning = meaningOn(person, today);
    const own = typeof person.stateId === "string" ? person.stateId : null;
    // Each meaning keeps a choice offered, as lists with meanings require, and the meaning is one
    // of the two named above.
    // eslint-disable-next-line security/detect-object-injection
    const firstOfMeaning = first[meaning] as string;
    return own !== null && meanings.get(own) === meaning ? own : firstOfMeaning;
  };
}

async function readPeopleIn(
  database: Transaction,
  actor: Actor,
  today: string,
  on?: string,
  // The columns with those drafted to be added, where already read.
  withAdded?: TableColumns,
): Promise<PeopleRead> {
  const day = on ?? today;
  const allColumns =
    withAdded ?? (await columnsWithAdded(database, actor.user.id));
  // Judged by the classes read with the columns, so rows and their fields follow the same classes.
  const access = {
    permissions: actor.permissions,
    dataClasses: allColumns.dataClasses,
  };
  const seesPersonal = seesEmployment(access);
  const seesReportingSince = seesPeopleOverTime(access);
  // Today shows each person's coming manager to those who see future reorganizations.
  const comingShown =
    on === undefined && seesField(access, "futureReorganizations");
  // And each person's coming Position and Has reports to those who see planned values.
  const valuesComing = on === undefined && seesField(access, "plannedValues");
  // Each person's Next change goes to those who see planned values and the dates timelines hold.
  const nextShown = seesNextChange(access);
  const columns = allColumns.filter((column) => seesColumn(actor, column));
  // Plans a reader doesn't see are already left out of the drafts read, so no line needs its own.
  const tierOf = personTier(allColumns, []);
  // A rejection's reason may name the records a column links to too.
  const unseenLinks = unseenColumnFields(actor, allColumns);
  const seesDraftField = seesPersonField(actor, allColumns, []);
  const approvesPeople = actor.permissions.includes("people:approve");
  const shownFields = new Set<string>([
    "preferredName",
    "employeeId",
    ...(seesSensitivity(actor, allColumns.positionTier) ? ["positionId"] : []),
    ...(seesSensitivity(actor, allColumns.stateTier) ? ["stateId"] : []),
    "teamName",
    "isManager",
    ...(comingShown ? ["comingManagerId", "comingFrom"] : []),
    ...(valuesComing
      ? comingValueFields.filter(
          (field) =>
            !field.startsWith("comingPosition") ||
            seesSensitivity(actor, allColumns.positionTier),
        )
      : []),
    ...personalDetailFields.filter((field) =>
      seesSensitivity(actor, tierOf(field)),
    ),
    ...columns.map(({ id }) => valueField(id)),
    ...(valuesComing
      ? columns
          .filter(({ dated }) => dated)
          .flatMap(({ id }) => [comingValueField(id), comingDayField(id)])
      : []),
    ...(nextShown ? ["nextChange"] : []),
  ]);
  const withDrafts =
    on === undefined ||
    changesLinesOn(actor, on, today) ||
    changesValuesOn(actor, on, today);
  const read = await readLive(database, allColumns, { asOf: day });
  const startOf = (id: string) => text(read.get(id)?.startDate);
  const draftsAll = withDrafts
    ? await readPersonDraftsSeen(
        database,
        undefined,
        { ...actor, dataClasses: access.dataClasses },
        { startOf, today, shown: true },
      )
    : new Map<string, Draft>();
  const planned = valuesComing
    ? await readPlannedValues(database, today)
    : undefined;
  const readComing = planned
    ? new Map(
        [...read].map(([id, person]) => [
          id,
          withComingValues(person, planned.get(id)),
        ]),
      )
    : read;
  const draftsComing = planned
    ? eachShown(draftsAll, (id, draft) => {
        const person = read.get(id);
        return person === undefined
          ? draft
          : plannedValuesAsComing(draft, person, planned.get(id), today);
      })
    : draftsAll;
  const { live: liveRead, drafts: draftsRead } = comingShown
    ? await withComingLines(database, readComing, draftsComing, today)
    : {
        live: readComing,
        drafts: draftsComing,
      };
  const records = await readRecordsShown(
    database,
    { ...actor, dataClasses: access.dataClasses },
    {
      live: liveRead,
      drafts:
        on === undefined
          ? draftsRead
          : await draftsOn(database, draftsRead, liveRead, {
              today,
              day,
              dated: datedDayFieldsOf(allColumns),
            }),
    },
    "people",
    day,
  );
  const { live, drafts: draftsNow } = records;
  // A plan left out of the drafts read for a role that doesn't see it is still part of what approving
  // decides, so an Approver's mark is judged on the whole published draft, as approving is.
  const shownIds = [...draftsNow.keys()];
  const decidedSight =
    approvesPeople && !seesEveryDay(access) && shownIds.length > 0
      ? await personDraftSights(
          database,
          { ...actor, dataClasses: access.dataClasses },
          allColumns,
          {
            live: new Map(
              shownIds.flatMap((id) => {
                const person = read.get(id);
                return person === undefined ? [] : [[id, person] as const];
              }),
            ),
            drafts: await readPersonDrafts(database, shownIds),
          },
          today,
        )
      : undefined;
  const markSight = (id: string) => {
    const sight = sightToDecide(records, id, seesDraftField);
    return sight === "all" && decidedSight?.(id) === "part" ? "part" : sight;
  };
  const ids = [
    ...live.keys(),
    ...[...draftsNow.keys()].filter((id) => !live.has(id)),
  ];
  const everyone = new Map(
    ids.map((id) => [id, shownDrafted(live.get(id), draftsNow.get(id))]),
  );
  const nexts = nextShown
    ? await readNextChanges(
        database,
        { ...actor, dataClasses: access.dataClasses },
        { live, drafts: draftsAll, columns: allColumns, today, day },
      )
    : new Map<string, NextChanges>();
  const rowDrafts = withNextChanges(draftsAll, draftsNow, nexts);
  const makers = await draftMakers(
    database,
    "person",
    [...rowDrafts.keys()],
    (field, tier) =>
      shownFields.has(detailOfField(field)) &&
      seesSensitivity(actor, mostSensitive([tier, tierOf(field)])),
    actor,
  );
  // Every person's state means Hired or Left, as their end date decides, and as the live dates
  // decide for those who see no dates.
  const statesTier = allColumns.stateTier;
  const seesStates = seesSensitivity(actor, statesTier);
  const stateOf = seesStates ? await readStates(database) : undefined;
  const reading =
    stateOf === undefined
      ? undefined
      : { stateOf, seesDates: seesPersonal, day };
  const shownState = (person: Recorded, before: Recorded | undefined) =>
    reading && shownStateOf(person, before, reading);
  const keys = await readKeyNumbers(database, "person", ids);
  const hidden: string[] = [];
  const shown = ids.flatMap((id): Person[] => {
    const before = live.get(id);
    const draft = rowDrafts.get(id);
    // A draft that removes someone shows them as they are; one that adds nobody is never kept.
    const person = shownDrafted(before, draft);
    if (person === undefined) return [];
    // Another day lists those employed then; today lists whom the reader's dates allow, judged by the
    // live dates while a draft waits, so a draft changing only Personal dates reveals nothing.
    const dates = before ?? person;
    if (on === undefined && !listedToday(seesPersonal, dates, day)) {
      if (countedHidden(seesPersonal, before, day)) hidden.push(id);
      return [];
    }
    if (on !== undefined && !currentOn(dates, day)) return [];
    const seen = draft && seenDraft(id, before, draft);
    return [
      {
        id,
        keyNumber: keyNumberOf(keys, id),
        preferredName: String(person.preferredName),
        employeeId: String(person.employeeId),
        ...(shownFields.has("positionId")
          ? { positionId: String(person.positionId) }
          : {}),
        isManager: person.isManager === true,
        ...comingValuesShown(person, shownFields),
        ...(seesPersonal
          ? {
              startDate: (person.startDate as string | null) ?? null,
              endDate: (person.endDate as string | null) ?? null,
            }
          : {}),
        ...shownReporting(person, before, {
          everyone,
          live,
          seesPersonal: seesReportingSince,
          today: day,
        }),
        ...shownValuesOf(person, (columnId) =>
          shownFields.has(valueField(columnId)),
        ),
        ...comingColumnValuesShown(person, (columnId) =>
          shownFields.has(comingValueField(columnId)),
        ),
        ...(nextShown
          ? { nextChange: nexts.get(id)?.own.drafted ?? null }
          : {}),
        ...(nextShown && nexts.get(id)?.own.moved !== undefined
          ? { nextChangeDrafted: nexts.get(id)?.own.moved }
          : {}),
        ...(seen ? { draft: seen } : {}),
      },
    ];
  });

  // The draft as the actor may see it, or undefined when it changes nothing they see.
  function seenDraft(
    id: string,
    before: Recorded | undefined,
    stored: Draft,
  ): PersonDraft | undefined {
    // In a fixed order, since drafts are stored without one: the details, then the coming values as
    // their columns come, then the columns.
    const rank = (field: string) => {
      const at = fieldOrder.indexOf(field);
      return at === -1 ? fieldOrder.length : at;
    };
    const heldIn = (judged: Draft) => {
      const drafts = draftFields(before, listedDraft(judged));
      return reading === undefined
        ? drafts
        : withStateMoved(drafts, before, drafted(before, judged), reading);
    };
    const fieldsIn = (judged: readonly Draft[]) =>
      [...new Set(judged.flatMap(heldIn))]
        .filter((field) => shownFields.has(field))
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const draft = shownWithBeneath(stored, (one) =>
      fieldsIn([one]).length === 0 ? undefined : one,
    );
    if (draft === undefined) return undefined;
    const fields = fieldsIn([draft]);
    // The fields' values in a version of the person: as they are live, or as a published draft makes
    // them.
    const valuesOf = (sent: readonly string[]) => (version: Recorded) => {
      const liveValues: PersonDraft["live"] & LiveValues = noLiveValues();
      for (const field of sent) {
        if (columnOfComing(field) !== null) continue;
        const fieldId = fieldOfValue(field);
        // The fields are the person's own, named just above.
        /* eslint-disable security/detect-object-injection */
        if (field === "isManager") {
          liveValues.isManager = version.isManager === true;
        } else if (field === "nextChange") {
          const next =
            "nextChange" in version
              ? version.nextChange
              : nexts.get(id)?.own.live;
          liveValues.nextChange = text(next);
        } else if (field === "stateId") {
          // Shown only to those who see the hiring states, as the state the row showed.
          liveValues.stateId = shownState(version, version);
        } else if (fieldId === null) {
          Object.assign(liveValues, { [field]: version[field] ?? null });
        } else {
          // Only the fields of the columns read above are shown.
          const column = allColumns.find(
            ({ id }) => id === fieldId,
          ) as ColumnInfo;
          typeOf(column).showLive(liveValues, fieldId, version[field]);
        }
        /* eslint-enable security/detect-object-injection */
      }
      Object.assign(
        liveValues,
        comingColumnValuesShown(version, (columnId) =>
          sent.some((field) => columnOfComing(field) === columnId),
        ),
      );
      return liveValues;
    };
    const liveValues =
      before === undefined ? noLiveValues() : valuesOf(fields)(before);
    const maker = withLineEditors(makers.get(id), {
      own: nexts.get(id)?.own.by,
      beneath: nexts.get(id)?.beneath?.by,
    });
    // A rejected draft's reason covers all of it, so is shown only to those who see all it holds.
    const reasonShown = (rejected: Draft) =>
      heldIn(ownPart(rejected)).every(
        (field) =>
          seesSensitivity(actor, tierOf(field)) && !unseenLinks.has(field),
      );

    // The day each change from another day in a version of the draft takes effect, for the fields
    // sent of it.
    const daysOf = (judged: Draft, sent: readonly string[]) => {
      const days = Object.fromEntries(
        datedDaysIn(judged.fields).flatMap(([field, , day]) =>
          sent.includes(field) ? [[readerKeyOf(field), day]] : [],
        ),
      );
      return Object.keys(days).length === 0 ? {} : { takesEffect: days };
    };
    const { shared, ...beneath } = sharedVersion(draft, {
      before,
      fieldsIn,
      valuesOf,
      keyOf: readerKeyOf,
      maker,
      reasonShown,
    });
    return {
      action: draft.action,
      changed: takesBack(draft) ? [] : fields.map(readerKeyOf),
      live: liveValues,
      ...(takesBack(draft) ? {} : daysOf(draft, fields)),
      ...(shared === undefined || draft.shared === undefined
        ? {}
        : {
            shared: {
              ...shared,
              ...daysOf(draft.shared, fieldsIn([draft.shared])),
            },
          }),
      ...beneath,
      ...unseenMark(markSight(id), approvesPeople),
      ...draftStanding(draft, maker, { reasonShown }),
      changedBy: fieldEditorsOf(maker, fields, readerKeyOf),
    };
  }

  shown.sort(
    (a, b) =>
      byName.compare(a.preferredName, b.preferredName) ||
      a.id.localeCompare(b.id),
  );
  // A later day shows the hires with their drafts where it shows people's, to those who may make
  // changes from it, and otherwise as approved.
  const hiring =
    on === undefined || on > today
      ? await readHiresIn(database, actor, day, {
          approvedOnly: !withDrafts,
          columns: allColumns,
        })
      : {
          hires: [],
          includedPersonal: false,
          wholePlan: false,
          filled: new Map<string, string>(),
          standingIn: new Set<string>(),
        };
  const hiresFilled =
    on === undefined
      ? hiresFilledShown(hiring.filled, new Set(shown.map(({ id }) => id)))
      : {};
  const fillsShown = Object.keys(hiresFilled).length > 0;
  const teamOf = new Map(
    shown.map(({ id, teamName }) => [id, teamName ?? null]),
  );
  // Feature teams are General, and sent to those who see feature teams, as their page is. What filling
  // each planned hire carries is sent on today, when hires are filled, and only to those who see start
  // and end dates, since approving a fill changes it from the day its person starts.
  const featureTeamsOf = seesBuiltInColumn(actor.permissions, "featureTeams")
    ? await readTeamsOfMembers(
        database,
        day,
        hiring.standingIn.size > 0,
        withDrafts
          ? { actor: { ...actor, dataClasses: access.dataClasses }, today }
          : undefined,
      )
    : undefined;
  const carriedOf =
    featureTeamsOf !== undefined && day === today && seesPersonal
      ? await readTeamsCarried(
          database,
          hiring.hires.map(({ id }) => id),
          today,
          seesField(access, "featureTeamDates"),
        )
      : new Map<string, Person["teamsCarried"]>();
  const withFeatureTeams = (row: Person): Person => {
    if (featureTeamsOf === undefined) return row;
    const carried = carriedOf.get(row.id);
    return {
      ...row,
      featureTeams: featureTeamsOf.get(row.id) ?? [],
      ...(carried === undefined ? {} : { teamsCarried: carried }),
    };
  };
  const beyondSight = withDrafts
    ? await fillsBeyondSight(database, actor, today)
    : new Set<string>();
  // A published draft of a fill the role lacks the sight to decide holds details it can't see,
  // whether or not the viewer's private change stands over it.
  const markedBeyondSight = (row: Person): Person =>
    row.draft !== undefined &&
    (row.draft.unpublished !== true || row.draft.shared !== undefined) &&
    beyondSight.has(draftKey(row.kind ?? "person", row.id))
      ? {
          ...row,
          draft: {
            ...row.draft,
            needsOtherApprover: true,
            holdsUnseen: true,
          },
        }
      : row;
  return {
    people: [
      ...(stateOf === undefined
        ? shown
        : shown.map((row) => ({
            ...row,
            stateId: shownState(
              everyone.get(row.id) as Recorded,
              live.get(row.id),
            ) as string,
          }))),
      ...hiring.hires.map((hire) => hireRow(hire, teamOf)),
    ]
      .map(withFeatureTeams)
      .map(markedBeyondSight),
    columns,
    positionHidden: !shownFields.has("positionId"),
    hiddenRows: hidden.filter((id) => !hiring.standingIn.has(id)).length,
    ...(fillsShown ? { hiresFilled } : {}),
    viewsOf: (sent, filled) =>
      peopleViewsOf(
        {
          personalInPeople:
            seesPersonal ||
            columns.some(({ tier }) => recordsReads(tier)) ||
            (shownFields.has("positionId") &&
              recordsReads(allColumns.positionTier)) ||
            (seesStates && recordsReads(statesTier)),
          personalInHires: hiring.includedPersonal,
          personalInTeamDays:
            seesField(access, "featureTeamDates") &&
            recordsReads(access.dataClasses.featureTeamDates),
          wholePlan: hiring.wholePlan,
          hires: new Set(hiring.hires.map(({ id }) => id)),
          nexts,
          onDay:
            on === undefined
              ? undefined
              : {
                  reorganizations:
                    on > today && seesField(access, "futureReorganizations"),
                  plannedValues:
                    on > today && seesField(access, "plannedValues"),
                },
        },
        sent,
        filled,
      ),
  };
}
