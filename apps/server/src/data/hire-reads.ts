// SPDX-License-Identifier: Apache-2.0

// Reading planned hires and their drafts as each reader may see them, a hire as a row of the People
// table, and the facts other records read of hires. Part of the data access layer.

import {
  type Database,
  inChunks,
  listItems,
  people,
  plannedHires,
  type Reader,
  readInChunks,
} from "@fathom/db";
import {
  columnValuesIn,
  type Hire,
  hireCalled,
  type HireDraft,
  type Hires,
  type Person,
  type PersonDraft,
  recordsReads,
  seesEmployment,
  unseenMark,
} from "@fathom/shared";
import { eq, inArray, sql } from "drizzle-orm";
import { type Actor, requirePermission, seesSensitivity } from "../access.ts";
import { columnsWithAdded } from "./added-columns.ts";
import {
  type LiveValues,
  noLiveValues,
  seesColumn,
  typeOf,
} from "./column-types.ts";
import {
  choiceLabels,
  type ColumnInfo,
  fieldOfValue,
  readerKeyOf,
  readColumns,
  readValues,
  type TableColumns,
} from "./values.ts";
import {
  type Draft,
  shownDrafted,
  shownWithBeneath,
  listedDraft,
  ownPart,
  touchedIn,
  type Recorded,
  takesBack,
  type Viewer,
} from "./draft-records.ts";
import { draftMakers } from "./draft-makers.ts";
import {
  draftStanding,
  fieldEditorsOf,
  sharedVersion,
} from "./draft-standing.ts";
import { readDrafts } from "./drafts.ts";
import {
  readRecordsShown,
  sightOfDraft,
  sightToDecide,
} from "./linked-people.ts";
import { keyNumberOf, readKeyNumbers } from "./record-keys.ts";
import { notStarted } from "./people-reads.ts";
import { shownValuesOf } from "./person-fields.ts";
import { unseenColumnFields } from "./person-tiers.ts";
import { text } from "./reporting.ts";
import { readToday } from "./settings.ts";
import {
  expectedMonth,
  expectedShown,
  hireIdOf,
  type HireRow,
  nameOfHire,
  readHireTier,
  recordedHire,
  recordType,
  seesHireField,
} from "./hire-fields.ts";

// The live hires given, or every hire, as recorded, with their values in People's live columns, by
// hire, locked for a change when asked.
export async function readLiveHires(
  reader: Reader,
  ids?: readonly string[],
  lock = false,
  // The columns whose values are read, where the caller has them already; every live one otherwise.
  columnIds?: readonly string[],
): Promise<Map<string, Recorded>> {
  const rows: HireRow[] = [];
  const read = async (chunk?: readonly string[]) => {
    const query = reader
      .select()
      .from(plannedHires)
      .where(
        chunk === undefined ? undefined : inArray(plannedHires.id, [...chunk]),
      )
      .orderBy(plannedHires.id);
    rows.push(...(await (lock ? query.for("update") : query)));
  };
  if (ids === undefined) await read();
  else for (const chunk of inChunks([...ids])) await read(chunk);
  const values = await readValues(
    reader,
    rows.map(({ id }) => id),
    columnIds ?? (await readColumns(reader)).map(({ id }) => id),
    "planned-hire",
  );
  return new Map(
    rows.map((row) => [row.id, recordedHire(row, values.get(row.id))]),
  );
}

export const readHireDrafts = (
  reader: Reader,
  ids?: readonly string[],
  viewer?: Viewer,
) => readDrafts(reader, recordType, ids, viewer);

const byId = new Intl.Collator("en", { sensitivity: "base", numeric: true });

interface Named {
  name: string;
  startDate: string | null;
  started: boolean;
}

async function peopleNamed(
  reader: Reader,
  ids: readonly string[],
  today: string,
): Promise<Map<string, Named>> {
  const found = new Map<string, Named>();
  for (const chunk of inChunks([...new Set(ids)])) {
    const rows = await reader
      .select({
        id: people.id,
        name: people.preferredName,
        startDate: people.startDate,
        endDate: people.endDate,
      })
      .from(people)
      .where(inArray(people.id, chunk));
    for (const { id, name, ...dates } of rows) {
      found.set(id, {
        name,
        startDate: dates.startDate,
        started: !notStarted(dates, today),
      });
    }
  }
  return found;
}

// The hires the actor may see, by ID, for those who see people: the whole hiring plan, as drafts
// make it, for those who also see the hiring plan, which does nothing without seeing people, and
// otherwise the placeholders as they are live, without their drafts. A filled hire is left out once
// its person is seen instead: by readers who see Personal data, or by everyone once the person has
// started.
export async function readHires(
  database: Database,
  actor: Actor,
  asOf?: string,
): Promise<Hires & { includedPersonal: boolean }> {
  requirePermission(actor, "people:view");
  const today = asOf ?? (await readToday(database));
  const { hires, wholePlan, includedPersonal } = await database.transaction(
    (transaction) => readHiresIn(transaction, actor, today),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return { hires, wholePlan, includedPersonal };
}

// The hires read, and, for those who see the whole plan, who filled each hire left out because its
// person is shown instead: the person's identifier, by hire. Then who filled each hire kept as a
// placeholder until they start, whom People doesn't list beside it.
export type HiresRead = Hires & {
  includedPersonal: boolean;
  filled: ReadonlyMap<string, string>;
  standingIn: ReadonlySet<string>;
};

// The hires the actor may see, as readHires sets out, read within a transaction of the caller's.
export async function readHiresIn(
  transaction: Reader,
  actor: Actor,
  today: string,
  {
    approvedOnly = false,
    columns: read,
  }: {
    approvedOnly?: boolean;
    // People's columns with those the actor drafted to be added, where the caller read them already.
    columns?: TableColumns;
  } = {},
): Promise<HiresRead> {
  const wholePlan = seesSensitivity(actor, "hiring-plan");
  const withDrafts = wholePlan && !approvedOnly;
  // Columns drafted to be added are seen only by those who see the whole plan's drafts.
  const columns = withDrafts
    ? (read ?? (await columnsWithAdded(transaction, actor.user.id)))
    : await readColumns(transaction);
  const records = await readRecordsShown(
    transaction,
    actor,
    {
      live: await readLiveHires(
        transaction,
        undefined,
        false,
        columns.map(({ id }) => id),
      ),
      drafts: withDrafts
        ? await readDrafts(transaction, recordType, undefined, actor.user.id, {
            shown: true,
          })
        : new Map<string, Draft>(),
    },
    "people",
    today,
  );
  const { live, drafts: draftsNow } = records;
  const tierOf = await readHireTier(transaction, columns);
  const seesField = seesHireField(
    actor,
    tierOf,
    unseenColumnFields(actor, columns),
  );
  const seesPositions = seesSensitivity(actor, tierOf("positionId"));
  const seesStates = seesSensitivity(actor, tierOf("stateId"));
  // The columns whose values the reader sees on hires.
  const shownColumns = columns.filter((column) => seesColumn(actor, column));
  const shownValue = new Set(shownColumns.map(({ id }) => id));
  // A draft's makers are named only for the changes the reader sees.
  const makers = await draftMakers(
    transaction,
    recordType,
    [...draftsNow.keys()],
    seesField,
    actor,
  );
  const ids = [
    ...live.keys(),
    ...[...draftsNow.keys()].filter((id) => !live.has(id)),
  ];
  // Every hire read is live or drafted, so has a version; one drafted to be removed shows as
  // it is.
  const versions = ids.map((id) => {
    const before = live.get(id);
    const draft = draftsNow.get(id);
    const hire = shownDrafted(before, draft) as Recorded;
    return { id, before, draft, hire };
  });
  // Readers who cannot see start and end dates see only people who have started, so a hire names its
  // manager to them only once the manager has started, as People shows them.
  const seesPersonal = seesEmployment(actor);
  const named = await peopleNamed(
    transaction,
    versions.flatMap(({ hire, before, draft }) =>
      [
        hire.managerId,
        hire.filledBy,
        before?.managerId,
        draft?.shared?.fields.managerId,
      ].filter((personId): personId is string => typeof personId === "string"),
    ),
    today,
  );
  // A planned manager is named as its row is, to everyone who sees its placeholder.
  const managingHires = [
    ...new Set(
      versions.flatMap(({ hire, before, draft }) =>
        [
          hire.managerId,
          before?.managerId,
          draft?.shared?.fields.managerId,
        ].filter(
          (managerId): managerId is string =>
            typeof managerId === "string" && live.has(managerId),
        ),
      ),
    ),
  ];
  const managerPositions = seesPositions
    ? await choiceLabels(
        transaction,
        managingHires.map((managerId) =>
          String(live.get(managerId)?.positionId),
        ),
      )
    : new Map<string, string>();
  const hireManagers = new Map(
    managingHires.map((managerId) => {
      const manager = live.get(managerId) as Recorded;
      return [
        managerId,
        nameOfHire(manager, managerPositions.get(String(manager.positionId))),
      ];
    }),
  );
  const keys = await readKeyNumbers(transaction, "hire");
  // Whether the reader is told of a hire's manager: one planned, or a person People shows them.
  const managerShown = (managerId: string): boolean => {
    const person = named.get(managerId);
    return (
      hireManagers.has(managerId) ||
      (person !== undefined && (seesPersonal || person.started))
    );
  };
  const filled = new Map<string, string>();
  const standingIn = new Set<string>();
  const hires = versions.flatMap(({ id, before, draft, hire }): Hire[] => {
    const filledBy = text(before?.filledBy);
    const filler = filledBy === null ? undefined : named.get(filledBy);
    // A filled hire gives way to its person once they have started, or to readers who see them; one
    // only drafted as filled stays until the fill is approved.
    if (
      filledBy !== null &&
      (seesPersonal ||
        filler === undefined ||
        filler.startDate === null ||
        filler.startDate <= today)
    ) {
      if (wholePlan) filled.set(id, filledBy);
      return [];
    }
    if (filledBy !== null) standingIn.add(filledBy);
    const managerId = text(hire.managerId);
    const managingHire =
      managerId === null ? undefined : hireManagers.get(managerId);
    const shown = managerId !== null && managerShown(managerId);
    const targetDate = text(hire.targetDate);
    return [
      {
        id,
        keyNumber: keyNumberOf(keys, id),
        name: text(hire.name),
        ...hireIdOf(hire),
        ...(seesPositions ? { positionId: String(hire.positionId) } : {}),
        managerId: shown ? managerId : null,
        managerName: shown
          ? text(managingHire ?? named.get(managerId)?.name)
          : null,
        isManager: hire.isManager === true,
        ...expectedShown(
          { fillerStart: filler?.startDate ?? null, targetDate },
          today,
          seesPersonal,
        ),
        ...(seesStates ? { stateId: String(hire.stateId) } : {}),
        ...shownValuesOf(hire, (columnId) => shownValue.has(columnId)),
        ...(wholePlan
          ? {
              targetDate,
              ...draftedFiller(hire, filledBy),
              ...shownDraft(id, before, draft),
            }
          : {}),
      },
    ];
  });

  // Who a hire's draft fills it with, given only to readers who see Personal data, who see the
  // person on People, since they may not have started.
  function draftedFiller(
    hire: Recorded,
    filledBy: string | null,
  ): Pick<Hire, "filler"> {
    const personId = text(hire.filledBy);
    if (personId === null || personId === filledBy) return {};
    return { filler: seesPersonal ? personId : null };
  }

  // A hire's draft as the reader sees it, or none when it changes nothing they may see.
  function shownDraft(
    id: string,
    before: Recorded | undefined,
    stored: Draft | undefined,
  ): { draft?: HireDraft } {
    if (stored === undefined) return {};
    const seen = (field: string) => {
      const fieldId = fieldOfValue(field);
      return fieldId === null ? seesField(field) : shownValue.has(fieldId);
    };
    // A hire's ID is one field to the reader, whichever of the two a draft changes.
    const fieldsIn = (judged: readonly Draft[]) => [
      ...new Set(
        touchedIn(before, judged.map(listedDraft))
          .filter(seen)
          .map((field) =>
            field === "temporaryNumber" ? "requisition" : field,
          ),
      ),
    ];
    const draft = shownWithBeneath(stored, (one) =>
      fieldsIn([one]).length === 0 ? undefined : one,
    );
    if (draft === undefined) return {};
    const fields = fieldsIn([draft]);
    // The fields' values in a version of the hire: live, or as a published draft makes it.
    const valuesOf = (sent: readonly string[]) => (version: Recorded) => {
      const liveValues: HireDraft["live"] & LiveValues = noLiveValues();
      for (const field of sent) {
        const fieldId = fieldOfValue(field);
        if (fieldId !== null) {
          // Only the fields of the columns shown are kept above.
          const column = shownColumns.find(
            ({ id }) => id === fieldId,
          ) as ColumnInfo;
          // The field is the hire's own, named by its draft.
          // eslint-disable-next-line security/detect-object-injection
          typeOf(column).showLive(liveValues, fieldId, version[field]);
        }
        if (field === "name") liveValues.name = text(version.name);
        if (field === "requisition") {
          Object.assign(liveValues, hireIdOf(version));
        }
        if (field === "positionId") {
          liveValues.positionId = String(version.positionId);
        }
        if (field === "targetDate") {
          liveValues.targetDate = text(version.targetDate);
        }
        if (field === "stateId") liveValues.stateId = String(version.stateId);
        if (field === "managerId") {
          const managerId = text(version.managerId);
          liveValues.managerId =
            managerId !== null && managerShown(managerId) ? managerId : null;
        }
        if (field === "isManager") {
          liveValues.isManager = version.isManager === true;
        }
      }
      return liveValues;
    };
    const liveValues =
      before === undefined ? noLiveValues() : valuesOf(fields)(before);
    const maker = makers.get(id);
    // A rejected draft's reason covers all of it, so is shown only to those who see all of it.
    const reasonShown = (rejected: Draft) =>
      sightOfDraft(records, id, seen, ownPart(rejected)) === "all";
    const seenDraft: HireDraft = {
      action: draft.action,
      changed: takesBack(draft) ? [] : fields.map(readerKeyOf),
      live: liveValues,
      ...sharedVersion(draft, {
        before,
        fieldsIn,
        valuesOf,
        keyOf: readerKeyOf,
        maker,
        reasonShown,
      }),
      ...unseenMark(
        sightToDecide(records, id, seen),
        actor.permissions.includes("hiring-plan:approve"),
      ),
      ...draftStanding(draft, maker, { reasonShown }),
      changedBy: fieldEditorsOf(maker, fields, readerKeyOf),
    };
    return { draft: seenDraft };
  }

  // No two hires have the same ID, ignoring letter case, so the order is always the same.
  const shownId = (hire: Hire) => String(hire.requisition ?? hire.temporaryId);
  hires.sort((a, b) => byId.compare(shownId(a), shownId(b)));
  // Whether the placeholders shown hold a position, state, or column's values more sensitive than
  // General.
  const includedPersonal =
    hires.length > 0 &&
    ((seesPositions && recordsReads(tierOf("positionId"))) ||
      (seesStates && recordsReads(tierOf("stateId"))) ||
      shownColumns.some(({ tier }) => recordsReads(tier)));
  return { hires, wholePlan, includedPersonal, filled, standingIn };
}

// A hire's field as the People table names it.
const asPersonField = (field: string) => {
  if (field === "name") return "preferredName";
  if (field === "requisition") return "employeeId";
  if (field === "targetDate") return "startDate";
  return field;
};

// The fields a hire's draft changes, and who last changed each, as the People table names them.
const namedAsPerson = ({
  changed,
  changedBy,
}: Pick<HireDraft, "changed" | "changedBy">) => ({
  changed: changed.map(asPersonField),
  ...(changedBy && {
    changedBy: Object.fromEntries(
      Object.entries(changedBy).map(([field, editor]) => [
        asPersonField(field),
        editor,
      ]),
    ),
  }),
});

// A hire's values in a version of it, as the People table names them.
const asPersonValues = (version: HireDraft["live"]): PersonDraft["live"] => ({
  ...(version.name === undefined ? {} : { preferredName: version.name ?? "" }),
  ...(version.requisition === undefined
    ? {}
    : { employeeId: version.requisition ?? String(version.temporaryId) }),
  ...(version.positionId === undefined
    ? {}
    : { positionId: version.positionId }),
  ...(version.targetDate === undefined
    ? {}
    : { startDate: version.targetDate }),
  ...(version.stateId === undefined ? {} : { stateId: version.stateId }),
  ...(version.managerId === undefined ? {} : { managerId: version.managerId }),
  ...(version.isManager === undefined ? {} : { isManager: version.isManager }),
  values: version.values,
  ...columnValuesIn(version),
});

// A hire as a row of the People table: its name, if any, as its preferred name, its requisition or
// temporary ID as its ID, and its target date, for those who see it, as its start date. Its team is
// its manager's, named as the people given name it.
export function hireRow(
  hire: Hire,
  teamOf: ReadonlyMap<string, string | null>,
): Person {
  // A hire has a requisition, or else a temporary ID.
  const id = String(hire.requisition ?? hire.temporaryId);
  const { draft } = hire;
  return {
    id: hire.id,
    keyNumber: hire.keyNumber,
    kind: "planned-hire",
    preferredName: hire.name ?? "",
    employeeId: id,
    ...(hire.positionId === undefined ? {} : { positionId: hire.positionId }),
    ...(hire.stateId === undefined ? {} : { stateId: hire.stateId }),
    expected: hire.expected,
    ...(hire.undated === true ? { undated: true } : {}),
    ...(hire.targetDate === undefined ? {} : { startDate: hire.targetDate }),
    manager:
      hire.managerId === null
        ? null
        : { id: hire.managerId, preferredName: String(hire.managerName) },
    ...(hire.managerId === null
      ? {}
      : { team: teamOf.get(hire.managerId) ?? null }),
    isManager: hire.isManager,
    values: hire.values,
    ...columnValuesIn(hire),
    ...(draft === undefined
      ? {}
      : {
          draft: {
            ...draft,
            ...namedAsPerson(draft),
            live: asPersonValues(draft.live),
            ...(draft.shared && {
              shared: {
                ...draft.shared,
                ...namedAsPerson(draft.shared),
                fields: asPersonValues(draft.shared.fields),
              },
            }),
          },
        }),
    ...(hire.filler === undefined ? {} : { filler: hire.filler }),
  };
}

export interface HireFacts {
  expected: string;
  targetDate: string | null;
  fillerStart: string | null;
  filledBy: string | null;
  called: string;
  name: string | null;
  shownId: string;
  position: string;
}

// The planned hires filled by any of the people given, each with the person who filled it, by hire.
export const readFillsBy = (
  reader: Reader,
  personIds: readonly string[],
): Promise<Map<string, string>> =>
  readInChunks(personIds, (chunk) =>
    reader
      .select({
        id: plannedHires.id,
        value: sql<string>`${plannedHires.filledBy}`,
      })
      .from(plannedHires)
      .where(inArray(plannedHires.filledBy, chunk)),
  );

// The planned hires given, with what the rules need: the month each is expected, whether it is
// filled, and what it is called where its position is not shown, and its name, ID and position's
// label, for those who name it as People does.
export async function hiresOf(
  reader: Reader,
  ids: readonly string[],
  today: string,
): Promise<Map<string, HireFacts>> {
  const rows = [];
  for (const chunk of inChunks([...new Set(ids)])) {
    rows.push(
      ...(await reader
        .select({
          id: plannedHires.id,
          name: plannedHires.name,
          requisition: plannedHires.requisition,
          temporaryNumber: plannedHires.temporaryNumber,
          targetDate: plannedHires.targetDate,
          filledBy: plannedHires.filledBy,
          fillerStart: people.startDate,
          position: listItems.label,
        })
        .from(plannedHires)
        .innerJoin(listItems, eq(listItems.id, plannedHires.positionId))
        .leftJoin(people, eq(people.id, plannedHires.filledBy))
        .where(inArray(plannedHires.id, chunk))),
    );
  }
  return new Map(
    rows.map((hire) => {
      const { requisition, temporaryId } = hireIdOf(hire);
      const shownId = String(requisition ?? temporaryId);
      return [
        hire.id,
        {
          expected: expectedMonth(hire, today),
          targetDate: hire.targetDate,
          fillerStart: hire.fillerStart,
          filledBy: hire.filledBy,
          called: hireCalled(hire.name, shownId, undefined),
          name: hire.name,
          shownId,
          position: hire.position,
        },
      ];
    }),
  );
}
