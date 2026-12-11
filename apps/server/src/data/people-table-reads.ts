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
  unseenMark,
} from "@fathom/shared";
import { hiresFilledShown, hiringPlanShown } from "./hires-filled.ts";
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
  draftFields,
  type Recorded,
} from "./draft-records.ts";
import {
  draftMakers,
  draftStanding,
  fieldEditorsOf,
  type Maker,
} from "./draft-makers.ts";
import { fillsBeyondSight } from "./fills.ts";
import { readPersonDrafts } from "./drafts.ts";
import { columnsWithAdded } from "./added-columns.ts";
import {
  type LiveValues,
  noLiveValues,
  seesColumn,
  typeOf,
} from "./column-types.ts";
import { readRecordsShown, sightOfDraft } from "./linked-people.ts";
import { readToday } from "./settings.ts";
import { readTeamsCarried } from "./feature-team-fills.ts";
import { readTeamsOfMembers } from "./feature-team-reads.ts";
import { hireRow, readHiresIn } from "./hire-reads.ts";
import { keyNumberOf, readKeyNumbers } from "./record-keys.ts";
import { draftedLineOn, readLines, shownReporting, text } from "./reporting.ts";
import {
  columnOfComing,
  comingDayField,
  comingValueField,
  type DatedDayField,
  datedDayFieldsOf,
  datedFieldsOn,
  detailOfField,
  valueDayField,
  withTodaysDetails,
} from "./dated-changes.ts";
import {
  comingColumnValuesShown,
  comingValueFields,
  comingValuesShown,
  plannedValuesAsComing,
  readPlannedValues,
  withComingValues,
} from "./coming-values.ts";
import {
  plannedAsComing,
  withComingLine,
  daysSeen,
  withoutUnseenDays,
} from "./planned-lines.ts";
import { type ColumnInfo, valueField } from "./values.ts";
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
import { listedToday } from "./listed-people.ts";
import { shownStateOf, withStateMoved } from "./shown-states.ts";
import { currentOn, readLive } from "./people-reads.ts";
import { nextChangeOf, type Revealed } from "./next-change.ts";
import { readTimelines, type TimelineRead } from "./person-timeline-reads.ts";

export interface PeopleRead {
  people: Person[];
  columns: ColumnInfo[];
  // Whether what was read included anyone's Personal details, which the access history records.
  includedPersonal: boolean;
  // Whether the actor cannot see the Positions list's tier, so the people read have no positions.
  positionHidden: boolean;
  // Whether what was read included planned hires' details beyond their placeholders, which the
  // access history records apart.
  hiringPlanViewed: boolean;
  // Whether what was read included planned reorganizations, which the access history records apart.
  reorganizationsViewed: boolean;
  // Whether it included planned values, such as a coming Position, which it records apart too.
  plannedValuesViewed: boolean;
  // Today, for those who see the hiring plan: who filled each hire left out because its person is
  // read instead, by hire.
  hiresFilled?: Record<string, string>;
}

const byName = new Intl.Collator("en", { sensitivity: "base" });

// Everyone the actor may see, by preferred name, as their drafts make them, with the columns whose
// values they may see, and each draft as they may see it, followed by the planned hires they see,
// as readHires sets out, by ID. A person a draft removes is shown as they are, with the draft.
// Users who cannot see Personal details see only those current today, so the list reveals no start
// or end date, and receive no dates. Each person's state means Hired, or Left once their end date
// has passed.
export async function readPeople(
  database: Database,
  actor: Actor,
  asOf?: string,
): Promise<PeopleRead> {
  const today = asOf ?? (await readToday(database));
  // People and their drafts are read as of one moment, so an approval saved meanwhile is seen
  // whole or not at all.
  return database.transaction(
    (transaction) => readPeopleIn(transaction, actor, today),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// People on another day: those employed then, as their manager, team, and state were then, with
// every planned hire not yet filled on a later day and none on an earlier one, since past plans are
// not kept. Other days need the classes the Org chart's do, and show drafts only to those who may
// make changes from the day, as the Org chart does.
export async function readPeopleOn(
  database: Database,
  actor: Actor,
  day: string,
  asOf?: string,
): Promise<PeopleRead> {
  const today = asOf ?? (await readToday(database));
  if (day === today) return readPeople(database, actor, today);
  requireView(
    actor,
    day > today ? "orgChartFutureDates" : "orgChartOtherDates",
  );
  const read = await database.transaction(
    (transaction) => readPeopleIn(transaction, actor, today, day),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  // Another day tells who was or will be employed then, which is Personal.
  return { ...read, includedPersonal: true };
}

// Drafts as they stand on another day: a drafted line counts only from its date, as the Org chart
// draws it, so a manager changed from a later day is no draft on the days before.
async function draftsOn(
  reader: Transaction,
  stored: ReadonlyMap<string, Draft>,
  live: ReadonlyMap<string, Recorded>,
  {
    today,
    day,
    dated,
  }: { today: string; day: string; dated: readonly DatedDayField[] },
): Promise<Map<string, Draft>> {
  const planned = await readPlannedValues(reader, today);
  const drafts = await withTodaysDetails(reader, stored, today);
  const changesLine = (draft: Draft) =>
    draft.action === "changed" &&
    ("managerId" in draft.fields || "managerFrom" in draft.fields);
  const lines = await readLines(
    reader,
    [...drafts].flatMap(([id, draft]) => (changesLine(draft) ? [id] : [])),
  );
  return new Map(
    [...drafts].flatMap(([id, draft]): [string, Draft][] => {
      const before = live.get(id);
      if (before === undefined) return [[id, draft]];
      const inForce = datedFieldsOn(draft.fields, {
        day,
        today,
        planned: planned.get(id),
        dated,
      });
      if (!changesLine(draft)) {
        return draft.action !== "changed" || Object.keys(inForce).length > 0
          ? [[id, { ...draft, fields: inForce }]]
          : [];
      }
      const rest = Object.fromEntries(
        Object.entries(inForce).filter(
          ([field]) => field !== "managerId" && field !== "managerFrom",
        ),
      );
      const on = draftedLineOn(lines.get(id) ?? [], draft.fields, {
        today,
        day,
      });
      const managerId = on?.inForce?.managerId ?? null;
      const from = on?.inForce?.fromDate ?? on?.drafted.fromDate;
      // Having no manager on the day is unchanged whatever date the drafted line starts from.
      const unchanged =
        from === undefined ||
        (managerId === text(before.managerId) &&
          (managerId === null || from === text(before.managerFrom)));
      const fields = unchanged
        ? rest
        : { ...rest, managerId, managerFrom: from };
      return Object.keys(fields).length === 0
        ? []
        : [[id, { ...draft, fields }]];
    }),
  );
}

// A line's manager and day are one change, and so are its coming manager and day today, and the same
// for Position and Has reports, and State with the end date that moves it: a field the stored draft
// doesn't name, worked out for the day shown, is credited to whoever changed the others.
const changedTogether = [
  ["managerId", "managerFrom", "comingManagerId", "comingFrom"],
  ["positionId", "positionFrom", "comingPositionId", "comingPositionFrom"],
  ["isManager", "isManagerFrom", "comingIsManager", "comingIsManagerFrom"],
  ["endDate", "stateId"],
];

// Each field's editor, with the fields changed together, and Next change credited to whoever changed
// the day that moved it.
function withLineEditors(
  maker: Maker | undefined,
  nextBy: string | undefined,
): Maker | undefined {
  if (maker === undefined) return undefined;
  const editors = new Map(maker.fieldEditors);
  // A column's value and day, and its coming value and day today, are one change too.
  const columnIds = new Set(
    [...editors.keys()].flatMap(
      (field) => fieldOfValue(detailOfField(field)) ?? [],
    ),
  );
  for (const keys of [
    ...changedTogether,
    ...[...columnIds].map((id) => [
      valueField(id),
      valueDayField(id),
      comingValueField(id),
      comingDayField(id),
    ]),
  ]) {
    const editor = keys.find((field) => editors.has(field));
    if (editor === undefined) continue;
    for (const field of keys) {
      // The editor is one of the fields held, just found.
      if (!editors.has(field)) {
        editors.set(field, editors.get(editor) as string | null);
      }
    }
  }
  if (nextBy !== undefined) {
    // The field is one the draft changes, so it has an editor.
    editors.set("nextChange", editors.get(nextBy) as string | null);
  }
  return { ...maker, fieldEditors: editors };
}

// People and their drafts as today shows them to a reader who sees future reorganizations: each
// person with their coming manager, and a change of manager planned for a later day as a change to it.
async function withComingLines(
  reader: Transaction,
  live: ReadonlyMap<string, Recorded>,
  drafts: ReadonlyMap<string, Draft>,
  today: string,
): Promise<{ live: Map<string, Recorded>; drafts: Map<string, Draft> }> {
  const lines = await readLines(reader);
  const linesOf = (id: string) => lines.get(id) ?? [];
  return {
    live: new Map(
      [...live].map(([id, person]) => [
        id,
        withComingLine(person, linesOf(id), today),
      ]),
    ),
    drafts: new Map(
      [...drafts].map(([id, draft]): [string, Draft] => {
        const person = live.get(id);
        return [
          id,
          person === undefined
            ? draft
            : plannedAsComing(draft, person, linesOf(id), today),
        ];
      }),
    ),
  };
}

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
): Promise<PeopleRead> {
  const day = on ?? today;
  const allColumns = await columnsWithAdded(database, actor.user.id);
  // Judged by the classes read with the columns, so rows and their fields follow the same classes.
  const access = {
    permissions: actor.permissions,
    dataClasses: allColumns.dataClasses,
  };
  const seesPersonal = seesEmployment(access);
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
  const draftsReadAll = withDrafts
    ? await readPersonDrafts(database, undefined, actor.user.id)
    : new Map<string, Draft>();
  const draftsAll = withoutUnseenDays(
    draftsReadAll,
    (id) => text(read.get(id)?.startDate),
    today,
    daysSeen(access),
  );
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
    ? new Map(
        [...draftsAll].map(([id, draft]) => {
          const person = read.get(id);
          return [
            id,
            person === undefined
              ? draft
              : plannedValuesAsComing(draft, person, planned.get(id), today),
          ];
        }),
      )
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
  const ids = [
    ...live.keys(),
    ...[...draftsNow.keys()].filter((id) => !live.has(id)),
  ];
  const everyone = new Map(
    ids.map((id) => [
      id,
      drafted(live.get(id), draftsNow.get(id)) ?? live.get(id),
    ]),
  );
  const timelines = nextShown
    ? await readTimelines(
        database,
        { ...actor, dataClasses: access.dataClasses },
        [...live.keys()],
        today,
        {
          drafts: draftsReadAll,
          columns: allColumns,
          people: [...live].map(([id, person]) => ({
            id,
            start: text(person.startDate),
            end: text(person.endDate),
          })),
        },
      )
    : new Map<string, TimelineRead>();
  // Each person's Next change, live and as their draft makes it, where the day shown shows drafts.
  const nexts = new Map(
    (nextShown ? ids : []).map((id) => {
      const next = nextChangeOf(timelines.get(id)?.days ?? [], day, {
        today,
        plannedReports: timelines.get(id)?.plannedReports === true,
      });
      return [
        id,
        withDrafts
          ? next
          : {
              ...next,
              drafted: next.live,
              moved: undefined,
              by: undefined,
              revealedDrafted: next.revealedLive,
            },
      ];
    }),
  );
  const nextMoved = (id: string) =>
    nexts.get(id)?.drafted !== nexts.get(id)?.live;
  // A person whose draft moves their Next change, as their timeline marks it, though none of its
  // other changes applies on the day shown, such as a line from a later day, has a draft of it alone.
  const rowDrafts = new Map([
    ...[...draftsAll].flatMap(([id, draft]): [string, Draft][] =>
      !draftsNow.has(id) && draft.action === "changed" && nextMoved(id)
        ? [[id, { ...draft, fields: {} }]]
        : [],
    ),
    ...draftsNow,
  ]);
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
  const shown = ids.flatMap((id): Person[] => {
    const before = live.get(id);
    const draft = rowDrafts.get(id);
    // A draft that removes someone shows them as they are; one that adds nobody is never kept.
    const person = drafted(before, draft) ?? before;
    if (person === undefined) return [];
    // Another day lists those employed then; today lists whom the reader's dates allow, judged by the
    // live dates while a draft waits, so a draft changing only Personal dates reveals nothing.
    const dates = before ?? person;
    if (
      on === undefined
        ? !listedToday(seesPersonal, dates, day)
        : !currentOn(dates, day)
    ) {
      return [];
    }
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
          seesPersonal: seesPersonal && seesField(access, "managerHistory"),
          today: day,
        }),
        ...shownValuesOf(person, (columnId) =>
          shownFields.has(valueField(columnId)),
        ),
        ...comingColumnValuesShown(person, (columnId) =>
          shownFields.has(comingValueField(columnId)),
        ),
        ...(nextShown ? { nextChange: nexts.get(id)?.drafted ?? null } : {}),
        ...(nextShown && nexts.get(id)?.moved !== undefined
          ? { nextChangeDrafted: nexts.get(id)?.moved }
          : {}),
        ...(seen ? { draft: seen } : {}),
      },
    ];
  });

  // The draft as the actor may see it, or undefined when it changes nothing they see.
  function seenDraft(
    id: string,
    before: Recorded | undefined,
    draft: Draft,
  ): PersonDraft | undefined {
    // In a fixed order, since drafts are stored without one: the details, then the coming values as
    // their columns come, then the columns.
    const rank = (field: string) => {
      const at = fieldOrder.indexOf(field);
      return at === -1 ? fieldOrder.length : at;
    };
    const drafts = draftFields(before, draft);
    const held = [
      ...(reading === undefined
        ? drafts
        : withStateMoved(drafts, before, drafted(before, draft), reading)),
      ...(nextMoved(id) ? ["nextChange"] : []),
    ];
    const fields = held
      .filter((field) => shownFields.has(field))
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    if (fields.length === 0) return undefined;
    // The fields' values in a version of the person: as they are live, or as a published draft makes
    // them.
    const valuesIn = (version: Recorded) => {
      const liveValues: PersonDraft["live"] & LiveValues = noLiveValues();
      for (const field of fields) {
        if (columnOfComing(field) !== null) continue;
        const fieldId = fieldOfValue(field);
        // The fields are the person's own, named just above.
        /* eslint-disable security/detect-object-injection */
        if (field === "isManager") {
          liveValues.isManager = version.isManager === true;
        } else if (field === "nextChange") {
          liveValues.nextChange = nexts.get(id)?.live ?? null;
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
          fields.some((field) => columnOfComing(field) === columnId),
        ),
      );
      return liveValues;
    };
    const liveValues = before === undefined ? noLiveValues() : valuesIn(before);
    const { shared } = draft;
    const maker = makers.get(id);

    return {
      action: draft.action,
      changed: fields.map((field) => fieldOfValue(field) ?? field),
      live: liveValues,
      ...(shared === undefined
        ? {}
        : {
            shared: {
              state: shared.state,
              fields: valuesIn({ ...before, ...shared.fields }),
              changedBy: fieldEditorsOf(
                maker && {
                  ...maker,
                  fieldEditors:
                    maker.sharedFieldEditors ??
                    new Map<string, string | null>(),
                },
                fields,
                (field) => fieldOfValue(field) ?? field,
              ),
            },
          }),
      ...unseenMark(sightOfDraft(records, id, seesDraftField), approvesPeople),
      ...draftStanding(draft, maker, {
        reasonShown: () =>
          held.every(
            (field) =>
              seesSensitivity(actor, tierOf(field)) && !unseenLinks.has(field),
          ),
      }),
      changedBy: fieldEditorsOf(
        withLineEditors(maker, nexts.get(id)?.by),
        fields,
        (field) => fieldOfValue(field) ?? field,
      ),
    };
  }

  shown.sort(
    (a, b) =>
      byName.compare(a.preferredName, b.preferredName) ||
      a.id.localeCompare(b.id),
  );
  // A later day shows the hires as approved, since nothing is changed then.
  const hiring =
    on === undefined || on > today
      ? await readHiresIn(database, actor, day, {
          approvedOnly: on !== undefined,
          columns: allColumns,
        })
      : {
          hires: [],
          includedPersonal: false,
          wholePlan: false,
          filled: new Map<string, string>(),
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
    ? await readTeamsOfMembers(database, day)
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
  // A published draft of a fill the role lacks the sight to decide holds details it can't see.
  const markedBeyondSight = (row: Person): Person =>
    row.draft !== undefined &&
    row.draft.unpublished !== true &&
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
  // Whether a Next change shown reveals what the access history records.
  const nextReveals = (revealed: Revealed) =>
    shown.some(
      ({ id }) =>
        nexts.get(id)?.revealedDrafted.has(revealed) === true ||
        nexts.get(id)?.revealedLive.has(revealed) === true,
    );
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
    includedPersonal:
      (shown.length > 0 &&
        (seesPersonal ||
          columns.some(({ tier }) => recordsReads(tier)) ||
          (shownFields.has("positionId") &&
            recordsReads(allColumns.positionTier)) ||
          (seesStates && recordsReads(statesTier)))) ||
      hiring.includedPersonal,
    ...(fillsShown ? { hiresFilled } : {}),
    hiringPlanViewed:
      hiringPlanShown({
        wholePlan: hiring.wholePlan,
        hires: hiring.hires.length,
        filled: hiresFilled,
      }) || nextReveals("hiringPlan"),
    reorganizationsViewed:
      nextReveals("reorganizations") ||
      (on === undefined
        ? shown.some(
            ({ comingFrom, draft }) =>
              comingFrom !== undefined ||
              typeof draft?.live.comingFrom === "string",
          )
        : on > today && seesField(access, "futureReorganizations")),
    plannedValuesViewed:
      nextReveals("plannedValues") ||
      (on === undefined
        ? shown.some(
            ({
              comingPositionFrom,
              comingIsManagerFrom,
              comingValuesFrom,
              draft,
            }) =>
              comingPositionFrom !== undefined ||
              comingIsManagerFrom !== undefined ||
              comingValuesFrom !== undefined ||
              typeof draft?.live.comingPositionFrom === "string" ||
              typeof draft?.live.comingIsManagerFrom === "string" ||
              draft?.live.comingValuesFrom !== undefined,
          )
        : on > today && seesField(access, "plannedValues")),
  };
}
