// SPDX-License-Identifier: Apache-2.0

// Naming the records keys name, as the pages that show them name them, for a page's notes and
// messages. A record the reader isn't shown, one removed and a key naming nothing are all answered
// by their kind alone, and naming records nothing in the access history. Part of the data access
// layer.

import { type Database, users } from "@fathom/db";
import {
  isCodedKey,
  type NamedKey,
  type NumberedRecordKey,
  opensWith,
  type PageRecordKind,
  pageNeeds,
  type Person,
  type RecordKeyKind,
  type RecordKeyOf,
  recordKey,
  recordPage,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { readFeatureTeams } from "./feature-team-reads.ts";
import { readLiveHires } from "./hire-reads.ts";
import { seenLists } from "./page-reads.ts";
import { findPrivateRecords, namePrivateRecords } from "./private-keys.ts";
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

const namedAmong = (
  kind: RecordKeyKind,
  records: readonly { id: string; name: string }[],
  ids: readonly string[],
): Map<string, Named> =>
  new Map(
    records
      .filter(({ id }) => ids.includes(id))
      .map(({ id, name }) => [id, { found: { kind, id }, name }]),
  );

// People shows a planned hire with no name by its ID.
const personName = ({ preferredName, employeeId }: Person) =>
  preferredName === "" ? employeeId : preferredName;

// How each kind's records are named, which the compiler checks names every kind.
export function createRecordNamers(
  database: Database,
): Record<RecordKeyKind, Namer> {
  const shown =
    (kind: Exclude<PageRecordKind, "person" | "hire">): Namer =>
    async (actor, ids, reads) =>
      namedAmong(kind, await shownRows(database, actor, kind, reads), ids);
  const onPeople =
    (kind: "person" | "hire"): Namer =>
    async (actor, ids, reads) =>
      namedAmong(
        kind,
        (await shownRows(database, actor, kind, reads)).map((row) => ({
          id: row.id,
          name: personName(row),
        })),
        ids,
      );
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
    person: onPeople("person"),
    // A planned hire once filled is named as the person who filled it, to a reader who sees them,
    // as its link opens them.
    hire: async (actor, ids, reads) => {
      const hires = await onPeople("hire")(actor, ids, reads);
      const filled = new Map(
        [...(await readLiveHires(database, ids))].flatMap(
          ([id, { filledBy }]): [string, string][] =>
            typeof filledBy === "string" ? [[id, filledBy]] : [],
        ),
      );
      const people = await onPeople("person")(
        actor,
        [...filled.values()],
        reads,
      );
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
      }
    }
  }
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
