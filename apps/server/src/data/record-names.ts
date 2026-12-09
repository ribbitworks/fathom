// SPDX-License-Identifier: Apache-2.0

// Naming the records that keys in notes and messages name, as their pages name them, and listing the
// records a writer may link with #. A record not shown, one removed and a key naming nothing are all
// answered by kind alone. Part of the data access layer.

import { type Database, users } from "@fathom/db";
import {
  isCodedKey,
  type RecordToLink,
  type NamedKey,
  type NumberedRecordKey,
  opensWith,
  type PageRecordKind,
  pageNeeds,
  discussedKindSchema,
  type RecordKeyKind,
  type RecordKeyOf,
  recordKey,
  recordPage,
  rowCalled,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { readFeatureTeams } from "./feature-team-reads.ts";
import { readLiveHires } from "./hire-reads.ts";
import { seenLists } from "./page-reads.ts";
import { findPrivateRecords, namePrivateRecords } from "./private-keys.ts";
import { recordSensitiveRead } from "./record-views.ts";
import { type Found, shownColumns } from "./record-links.ts";
import { readKeyedRecords } from "./record-keys.ts";
import { createRoleAdministration } from "./role-administration.ts";
import { type PageReads, shownRows, unlessRefused } from "./shown-records.ts";

// A record as a link to it opens, with the name its page shows.
interface Named {
  found: Found;
  name: string;
}

// The records of a kind the reader is shown, among those asked for, by ID.
type Namer = (
  actor: Actor,
  ids: readonly string[],
  reads: PageReads,
) => Promise<ReadonlyMap<string, Named>>;

// A record a page shows, with its key's number and the name the page shows it by.
interface NamedRow {
  id: string;
  keyNumber: number;
  name: string;
}

// The rows of a kind the reader's page shows, each named as that page names it: a row on People
// as People names it, a planned hire by its position where it has no name.
async function namedRows(
  database: Database,
  actor: Actor,
  kind: PageRecordKind,
  reads: PageReads,
): Promise<NamedRow[]> {
  if (kind === "person" || kind === "hire") {
    const rows = await shownRows(database, actor, kind, reads);
    const lists =
      kind === "hire"
        ? ((await unlessRefused(async () => seenLists(database, actor))) ?? [])
        : [];
    return rows.map((row) => ({
      id: row.id,
      keyNumber: row.keyNumber,
      name: rowCalled(row, lists),
    }));
  }
  return (await shownRows(database, actor, kind, reads)).map(
    ({ id, keyNumber, name }) => ({ id, keyNumber, name }),
  );
}

const namedAmong = (
  kind: RecordKeyKind,
  records: readonly { id: string; name: string }[],
  ids: readonly string[],
): Map<string, Named> => {
  const asked = new Set(ids);
  return new Map(
    records
      .filter(({ id }) => asked.has(id))
      .map(({ id, name }) => [id, { found: { kind, id }, name }]),
  );
};

// How each kind's records are named, which the compiler checks names every kind.
export function createRecordNamers(
  database: Database,
): Record<RecordKeyKind, Namer> {
  const shown =
    (kind: PageRecordKind): Namer =>
    async (actor, ids, reads) =>
      namedAmong(kind, await namedRows(database, actor, kind, reads), ids);
  const roleAdministration = createRoleAdministration(database);
  return {
    feature: shown("feature"),
    activity: shown("activity"),
    project: shown("project"),
    proposal: shown("proposal"),
    customer: shown("customer"),
    milestone: shown("milestone"),
    release: shown("release"),
    schedule: shown("schedule"),
    person: shown("person"),
    // A planned hire once filled is named as the person who filled it, to a reader who sees them,
    // as its link opens them.
    hire: async (actor, ids, reads) => {
      const hires = await shown("hire")(actor, ids, reads);
      const filled = new Map(
        [...(await readLiveHires(database, ids))].flatMap(
          ([id, { filledBy }]): [string, string][] =>
            typeof filledBy === "string" ? [[id, filledBy]] : [],
        ),
      );
      const people = await shown("person")(actor, [...filled.values()], reads);
      return new Map(
        ids.flatMap((id): [string, Named][] => {
          const person = people.get(filled.get(id) ?? "");
          const named = person ?? hires.get(id);
          return named === undefined ? [] : [[id, named]];
        }),
      );
    },
    team: async (actor, ids) =>
      namedAmong("team", (await readFeatureTeams(database, actor)).teams, ids),
    list: async (actor, ids) =>
      namedAmong("list", await seenLists(database, actor), ids),
    column: async (actor, ids, reads) =>
      new Map(
        (await shownColumns(database, actor, reads)).flatMap(
          ({ table, fields }) =>
            fields
              .filter(({ id }) => ids.includes(id))
              .map(({ id, name }): [string, Named] => [
                id,
                { found: { kind: "column", id, table }, name },
              ]),
        ),
      ),
    account: async (_actor, ids) =>
      namedAmong(
        "account",
        await database
          .select({ id: users.id, name: users.name })
          .from(users)
          .where(inArray(users.id, [...ids])),
        ids,
      ),
    role: async (actor, ids) =>
      namedAmong("role", await roleAdministration.listRoles(actor), ids),
  };
}

// A planned hire named is a read of the hiring plan, recorded as People records one.
async function recordHireNamed(
  database: Database,
  actor: Actor,
  hire: string | undefined,
): Promise<void> {
  if (hire === undefined) return;
  await recordSensitiveRead(
    database,
    actor,
    { kind: "hire", id: hire },
    actor.dataClasses.hiringPlan,
    "personal-viewed",
  );
}

// Each key's kind, and its record's name where the reader is shown the record, in the order asked,
// each key once.
export async function nameRecords(
  database: Database,
  namers: Record<RecordKeyKind, Namer>,
  actor: Actor,
  keys: readonly RecordKeyOf[],
): Promise<NamedKey[]> {
  const asked = [...new Map(keys.map((key) => [recordKey(key), key])).values()];
  const numbered = asked.filter(
    (key): key is NumberedRecordKey => !isCodedKey(key),
  );
  const recordOf = await readKeyedRecords(database, numbered);
  const reads: PageReads = {};
  const names = new Map<string, string>();
  let hire: string | undefined;
  // Every kind asked for is named, whether or not its keys name a record, so the time taken tells
  // nothing more than the answer does.
  for (const kind of new Set(numbered.map((key) => key.kind))) {
    const ofKind = numbered.filter((key) => key.kind === kind);
    const ids = ofKind.flatMap((key) => recordOf(key) ?? []);
    const named = await unlessRefused(async () =>
      // The kind is always one of the fixed kinds.
      // eslint-disable-next-line security/detect-object-injection
      namers[kind](actor, ids, reads),
    );
    for (const key of ofKind) {
      const record = named?.get(recordOf(key) ?? "");
      if (
        record !== undefined &&
        opensWith(pageNeeds[recordPage(record.found)], actor)
      ) {
        names.set(recordKey(key), record.name);
        if (record.found.kind === "hire") hire ??= record.found.id;
      }
    }
  }
  await recordHireNamed(database, actor, hire);
  const coded = asked.filter(isCodedKey);
  const privateNames = await namePrivateRecords(
    database,
    actor,
    await findPrivateRecords(database, actor, coded),
  );
  return asked.map((key) => {
    const shownKey = recordKey(key);
    const name = names.get(shownKey) ?? privateNames.get(shownKey);
    return name === undefined
      ? { key: shownKey, kind: key.kind }
      : { key: shownKey, kind: key.kind, name };
  });
}

// Every record of the discussed kinds the writer is shown, with its key's number and name, from
// each page read once, for the writer's browser to find among as # is typed.
export async function recordsToLink(
  database: Database,
  actor: Actor,
): Promise<RecordToLink[]> {
  const reads: PageReads = {};
  const records = (
    await Promise.all(
      discussedKindSchema.options
        .filter((kind) => opensWith(pageNeeds[recordPage({ kind })], actor))
        .map(async (kind) =>
          (await namedRows(database, actor, kind, reads)).map((row) => ({
            ...row,
            kind,
          })),
        ),
    )
  ).flat();
  await recordHireNamed(
    database,
    actor,
    records.find(({ kind }) => kind === "hire")?.id,
  );
  return records.map(({ kind, keyNumber, name }) => ({
    kind,
    keyNumber,
    name,
  }));
}
