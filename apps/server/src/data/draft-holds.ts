// SPDX-License-Identifier: Apache-2.0

// Which of a user's private changes another account's waiting draft holds. Part of the data access
// layer.

import { users } from "@fathom/db";
import { type DraftKind, isDraftKind } from "@fathom/shared";
import { inArray } from "drizzle-orm";
import { type Actor, seesSensitivity, storedTier } from "../access.ts";
import type { Transaction } from "./changes.ts";
import {
  everything,
  type Maker,
  type MakerSight,
  type MakersTold,
  publishedMakers,
} from "./draft-makers.ts";
import { type Draft, wantsNoDraft } from "./draft-records.ts";
import { seesTeamField } from "./feature-team-sight.ts";
import { draftTiers } from "./person-tiers.ts";
import {
  checkedByField,
  claimedFields,
  type Seen,
  seenByOthers,
} from "./private-conflicts.ts";
import { parentsOf, type Row, type Versions } from "./private-versions.ts";
import { valuesOf } from "./rejected-drafts.ts";
import { changeKey } from "./unpublished-uses.ts";

export type DraftRow = Row & { recordType: DraftKind };

// Whose waiting draft holds a private change, by the names the user is told, none where they are
// told nobody's, and when that draft was last submitted.
export interface Hold {
  names: string[];
  submittedAt: Date;
}

// The accounts other than the user whose waiting draft holds the values a private change changes:
// every one with a value in it where the change, or the draft, means the whole record, such as a
// removal or an addition, and otherwise those whose values it claims too, back to live included.
export function holdersOf(
  row: DraftRow,
  waiting: Draft,
  maker: Maker | undefined,
  userId: string,
  changed: ReadonlySet<string> = new Set(Object.keys(row.startedFrom)),
): string[] {
  const whole = !checkedByField(row, waiting);
  return [...valuesOf(row.recordType, waiting, maker)].flatMap(
    ([holder, fields]) =>
      holder !== userId &&
      (whole || Object.keys(fields).some((field) => changed.has(field)))
        ? [holder]
        : [],
  );
}

interface Waiting {
  row: DraftRow;
  draft: Draft;
  // The fields of the change that claim the draft's values.
  claimed: ReadonlySet<string>;
}

// Whether the user sees a field of a record as its waiting draft has it. Only people and feature teams
// have fields that go together in classes of their own.
const seesIn = (
  actor: Actor,
  { people: { columns } }: Versions,
  { recordType }: Row,
  { live, published }: Seen,
): ((field: string) => boolean) => {
  if (recordType === "feature-team") return seesTeamField(actor);
  if (recordType !== "person") return () => true;
  const tierOf = draftTiers(columns, live, published);
  return (field) => seesSensitivity(actor, tierOf(field));
};

// Whether a private change takes away the addition the draft given makes.
const takesAddition = (row: Row, published: Draft | undefined): boolean =>
  published?.action === "created" && wantsNoDraft(row);

// Whether a private change takes away a new milestone only because its project is being removed, by
// the keys of the projects the user's changes remove. It waits for nobody, since it can't stay
// without its project; it waits with the project where that removal is held.
export const goesWithProject = (
  row: Row,
  published: Draft,
  removedProjects: ReadonlySet<string>,
): boolean =>
  row.recordType === "milestone" &&
  takesAddition(row, published) &&
  parentsOf({ ...row, fields: published.fields }).some((project) =>
    removedProjects.has(changeKey(project)),
  );

// The rows given whose record has another's waiting draft, with that draft.
const waitingAmong = (
  actor: Actor,
  versions: Versions,
  rows: readonly Row[],
): Waiting[] => {
  const removedProjects = new Set(
    rows
      .filter(
        (row) =>
          row.recordType === "project" &&
          (row.action === "deleted" ||
            takesAddition(row, seenByOthers(versions, row).published)),
      )
      .map(changeKey),
  );
  return rows.flatMap((row) => {
    const seen = seenByOthers(versions, row);
    const { live, published } = seen;
    return isDraftKind(row.recordType) &&
      published?.state === "waiting" &&
      !goesWithProject(row, published, removedProjects)
      ? [
          {
            row: { ...row, recordType: row.recordType },
            draft: published,
            claimed: claimedFields(
              row,
              live,
              seesIn(actor, versions, row, seen),
            ),
          },
        ]
      : [];
  });
};

// A draft without the fields whose maker the user isn't told of, so none is put down to another.
export const withMakersTold = (
  draft: Draft,
  everyone: Maker | undefined,
  told: Maker | undefined,
): Draft => ({
  ...draft,
  fields: Object.fromEntries(
    Object.entries(draft.fields).filter(
      ([field]) =>
        everyone?.fieldEditorIds.has(field) !== true ||
        told?.fieldEditorIds.has(field) === true,
    ),
  ),
});

// The holders of each held change, by change key, from the makers read with the sight given, leaving
// out what everyone's makers, when given, say someone the user isn't told of changed.
async function holdersRead(
  transaction: Transaction,
  actor: Actor,
  waiting: readonly Waiting[],
  sight: MakerSight,
  toldOf: MakersTold,
  everyone?: ReadonlyMap<string, Maker>,
): Promise<{ held: Map<string, string[]>; makers: Map<string, Maker> }> {
  const makers = await publishedMakers(
    transaction,
    actor,
    waiting.map(({ row }) => row),
    () => sight,
    toldOf,
  );
  const held = new Map(
    waiting.flatMap(({ row, draft, claimed }): [string, string[]][] => {
      const key = changeKey(row);
      const maker = makers.get(key);
      const known = withMakersTold(draft, everyone?.get(key), maker);
      const found = holdersOf(row, known, maker, actor.user.id, claimed);
      return found.length === 0 ? [] : [[key, found]];
    }),
  );
  return { held, makers };
}

// Everyone's changes to a draft decide whether it holds a change, so a value the user doesn't see,
// or isn't told of, still holds.
const holdersAll = (
  transaction: Transaction,
  actor: Actor,
  waiting: readonly Waiting[],
) => holdersRead(transaction, actor, waiting, everything, "everyone");

// The keys of the private changes given that another account's waiting draft holds.
export async function heldKeys(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  rows: readonly Row[],
): Promise<string[]> {
  const waiting = waitingAmong(actor, versions, rows);
  if (waiting.length === 0) return [];
  return [...(await holdersAll(transaction, actor, waiting)).held.keys()];
}

// The holds on the private changes given, by change key. A holder is named only where the user is
// told who changed it, so a draft that holds nothing they see names nobody.
export async function readHolds(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  rows: readonly Row[],
): Promise<Map<string, Hold>> {
  const waiting = waitingAmong(actor, versions, rows);
  if (waiting.length === 0) return new Map();
  const { held, makers } = await holdersAll(transaction, actor, waiting);
  const told = (
    await holdersRead(
      transaction,
      actor,
      waiting,
      (_field, tier) => seesSensitivity(actor, storedTier(tier)),
      "viewer",
      makers,
    )
  ).held;
  const ids = [...new Set([...told.values()].flat())];
  const names = new Map(
    ids.length === 0
      ? []
      : (
          await transaction
            .select({ id: users.id, name: users.name })
            .from(users)
            .where(inArray(users.id, ids))
        ).map(({ id, name }) => [id, name]),
  );
  return new Map(
    [...held.keys()].map((key) => [
      key,
      {
        // Every holder is an account, whose name is read above.
        names: (told.get(key) ?? []).map((id) => String(names.get(id))),
        // A change is held only where its draft's makers were read.
        submittedAt: (makers.get(key) as Maker).madeAt,
      },
    ]),
  );
}
