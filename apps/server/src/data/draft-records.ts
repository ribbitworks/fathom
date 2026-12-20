// SPDX-License-Identifier: Apache-2.0

// A draft and the record it makes: the fields it changes, how sensitive it is, and the changes it
// records when its rejection is cleared. Part of the data access layer.

import { drafts, fieldOfValue, privateChanges } from "@fathom/db";
import { type DraftKind, type Tier } from "@fathom/shared";
import { mostSensitive } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { type Change, stableJson } from "./changes.ts";
import { typeOf } from "./column-types.ts";
import { type Together, wholeChoices } from "./together.ts";
import type { ColumnInfo } from "./values.ts";

// A record as the change history records it, such as a person's details and each column's choices,
// left out when none are chosen.
export type Recorded = Record<string, unknown>;

export type DraftRow = typeof drafts.$inferSelect;
type UnpublishedRow = typeof privateChanges.$inferSelect;

// The user whose own unpublished drafts are read in place of the published ones, or undefined to
// read the published drafts alone, as Approvers decide them.
export type Viewer = string | undefined;

export interface Draft {
  action: Change["action"];
  fields: Recorded;
  state: "waiting" | "rejected";
  reason: string | null;
  // Rises with each draft made, so records drafted to be added keep the order they were drafted in.
  sequence: number;
  // Whether the draft holds the viewer's own changes, not yet published.
  unpublished?: boolean;
  // For the viewer's own changes over a published draft, that draft, as everyone else sees it.
  shared?: Draft;
  // Whether the viewer is told only part of the draft, as of a team's later lead, so may not decide
  // it.
  toldInPart?: boolean;
}

// Refuses sending a draft for approval again unless it was rejected.
export function requireRejected(
  draft: Draft | undefined,
): asserts draft is Draft {
  if (draft?.state !== "rejected") {
    throw new ConflictError("Only a rejected draft can be resubmitted.");
  }
  if (draft.unpublished === true) {
    throw new ConflictError(
      "This rejected change is back with its maker; submit it instead.",
    );
  }
}

// A rejected draft is back with its makers until they send it again, so it is approved neither
// itself nor with a draft that uses it.
export function refuseRejected(found: Iterable<Draft | undefined>): void {
  for (const draft of found) {
    if (draft?.state === "rejected") {
      throw new ConflictError(
        "A draft here, or one these depend on, was rejected. They can be approved once it's resubmitted.",
      );
    }
  }
}

export const draftUnseen = (what: string) =>
  `A draft here ${what} this role can't see, so an Approver who sees them must decide it.`;

export const unseenDraft = draftUnseen("holds details");

// The history field that holds a rejected draft's reason, which waiting drafts do not have.
export const rejectedField = "rejected";

// Values as stored, so lists of choices compare by what they hold.
export const same = (first: unknown, second: unknown) =>
  stableJson(first ?? null) === stableJson(second ?? null);

// A person's choices for a column, cleared when there are none.
const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (Array.isArray(value) && value.length === 0);

// A person with columns that have nothing chosen left out, as the history records them.
export function tidy(record: Recorded): Recorded {
  return Object.fromEntries(
    Object.entries(record).filter(
      ([field, value]) => fieldOfValue(field) === null || !isEmpty(value),
    ),
  );
}

export function toDraft(row: DraftRow): Draft {
  return {
    action: row.action as Change["action"],
    fields: row.fields,
    state: row.state === "rejected" ? "rejected" : "waiting",
    reason: row.reason,
    sequence: row.sequence,
  };
}

// What a private change keeps as its reason where its maker may not see the rejection's: it stays
// rejected, with nothing to show. A rejection always gives a reason, so none is ever this.
export const reasonWithheld = "";

// Why a private change was rejected, as its maker may be told, or null for none.
export const reasonTold = (reason: string | null): string | null =>
  reason === reasonWithheld ? null : reason;

// An unpublished draft waits for approval once published, whatever the draft it replaces; one given
// back to its maker by a rejection stays rejected, for its reason, until then.
export function toUnpublished(row: UnpublishedRow): Draft {
  return {
    action: row.action as Change["action"],
    fields: row.fields,
    state: row.reason === null ? "waiting" : "rejected",
    reason: reasonTold(row.reason),
    sequence: row.sequence,
    unpublished: true,
  };
}

// The unpublished draft of a record whose user wants no draft of it, so publishing removes the
// published one.
export const noDraft = { action: "changed", fields: {} } as const;

export const wantsNoDraft = (row: { action: string; fields: Recorded }) =>
  row.action === "changed" && Object.keys(row.fields).length === 0;

// Whether a draft is the viewer's own change taking back the published draft it stands over.
export const takesBack = (draft: Draft): draft is Draft & { shared: Draft } =>
  draft.unpublished === true &&
  draft.shared !== undefined &&
  wantsNoDraft(draft);

// The draft whose fields a read sends values of: for a taking back, which changes nothing itself,
// the draft it takes back, so the reader is shown what goes.
export const listedDraft = (draft: Draft): Draft =>
  takesBack(draft) ? draft.shared : draft;

// A draft, and the published one beneath a private change, for what reads both.
export const withShared = (draft: Draft): Draft[] =>
  draft.shared === undefined ? [draft] : [draft, draft.shared];

// The part of a draft its maker changed: for a private change, the fields that differ from the
// published draft it stands over, whose own fields it otherwise holds.
export function ownPart(draft: Draft): Draft {
  const { shared, ...alone } = draft;
  if (shared?.action !== draft.action) return alone;
  const theirs = new Map(Object.entries(shared.fields));
  return {
    ...alone,
    fields: Object.fromEntries(
      Object.entries(draft.fields).filter(
        ([field, value]) =>
          !theirs.has(field) || !same(theirs.get(field), value),
      ),
    ),
  };
}

// A draft as a rule shows it to a reader, undefined where it leaves nothing to show, with the
// published draft beneath a private change shown by the same rule. Every rule on what a reader is
// shown of a draft is applied with this, so the draft beneath never tells more than it would alone.
// A private change left changing nothing over one still shown takes back all the reader sees of it.
export function shownWithBeneath(
  draft: Draft,
  show: (one: Draft) => Draft | undefined,
): Draft | undefined {
  const { shared, ...alone } = draft;
  if (shared === undefined) return show(draft);
  const beneath = show(shared);
  const own = show(alone);
  if (own === undefined && beneath === undefined) return undefined;
  const mine = ownPart(draft);
  // A rejection's reason is for what its maker changed, whatever others have submitted since.
  const reason = wantsNoDraft(mine)
    ? draft.reason
    : (show(mine)?.reason ?? null);
  if (beneath === undefined) {
    return own === undefined || wantsNoDraft(own)
      ? undefined
      : { ...own, reason };
  }
  return { ...(own ?? { ...alone, ...noDraft }), reason, shared: beneath };
}

// The same for each draft of those given.
export const eachShown = (
  drafts: ReadonlyMap<string, Draft>,
  show: (id: string, one: Draft) => Draft | undefined,
): Map<string, Draft> =>
  new Map(
    [...drafts].flatMap(([id, draft]): [string, Draft][] => {
      const shown = shownWithBeneath(draft, (one) => show(id, one));
      return shown === undefined ? [] : [[id, shown]];
    }),
  );

// For each field a user's private change makes its own, the value it started from: as the
// published draft had it, or the live record where that doesn't change it. Fields kept from before
// stay theirs, from the value they first started from; a field becomes theirs once the draft wanted
// differs in it from the one they saw, a field cleared to nothing included. Those it goes with become
// theirs with it, though as they were, so nothing decided later changes part of their choice.
export function startedFrom(
  kept: Recorded,
  wanted: Pick<Draft, "fields">,
  seen: Pick<Draft, "fields"> | undefined,
  published: Pick<Draft, "fields"> | undefined,
  live: Recorded | undefined,
  together: Together = (field) => [field],
): Recorded {
  const changed = new Set(Object.keys(kept));
  const fields = new Set([
    ...Object.keys(wanted.fields),
    ...Object.keys(seen?.fields ?? {}),
  ]);
  // The fields are the drafts' own, read just above.
  /* eslint-disable security/detect-object-injection */
  for (const field of fields) {
    const both =
      Object.hasOwn(wanted.fields, field) ===
      Object.hasOwn(seen?.fields ?? {}, field);
    if (both && same(wanted.fields[field], seen?.fields[field])) continue;
    changed.add(field);
  }
  const from = { ...kept };
  for (const field of wholeChoices(together, changed)) {
    if (Object.hasOwn(from, field)) continue;
    from[field] =
      published !== undefined && Object.hasOwn(published.fields, field)
        ? published.fields[field]
        : (live?.[field] ?? null);
  }
  /* eslint-enable security/detect-object-injection */
  return from;
}

// Whether a user's private change holds the whole draft rather than its own fields over the
// published one: a change that names no field it started from, such as a record its maker adds, or
// an addition or removal in place of a draft of another action.
export const holdsWholeDraft = (
  change: { action: string; startedFrom: Readonly<Record<string, unknown>> },
  publishedAction: string | undefined,
): boolean =>
  Object.keys(change.startedFrom).length === 0 ||
  (change.action !== "changed" && change.action !== publishedAction);

// A user's private change over the published draft it started from, or none when it leaves the
// record as it is live. The fields its maker changed are the keys of what they started from, unless
// it holds the whole draft. A change stands over the live record where no published draft changes
// it, as once that is discarded or replaced by a removal.
export function withOwnFields(
  published: Draft | undefined,
  row: UnpublishedRow,
): Draft | undefined {
  const own = Object.keys(row.startedFrom);
  const over = published?.action === row.action ? published.fields : undefined;
  const fields = holdsWholeDraft(row, published?.action)
    ? row.fields
    : Object.fromEntries([
        ...Object.entries(over ?? {}).filter(([field]) => !own.includes(field)),
        ...Object.entries(row.fields).filter(([field]) => own.includes(field)),
      ]);
  const draft = { action: row.action, fields };
  return wantsNoDraft(draft) ? undefined : toUnpublished({ ...row, fields });
}

// The action that takes a record from one version to another.
export function actionTo(
  before: Recorded | undefined,
  after: Recorded | undefined,
): Change["action"] {
  if (before === undefined) return "created";
  return after === undefined ? "deleted" : "changed";
}

// The person as their draft makes them: undefined once removed, or before they are added.
export function drafted(
  live: Recorded | undefined,
  draft: Draft | undefined,
): Recorded | undefined {
  if (draft === undefined) return live;
  if (draft.action === "created") return draft.fields;
  // A change or removal of someone no longer live, as when seed data is removed, makes no one.
  if (draft.action === "deleted" || live === undefined) return undefined;
  return tidy({ ...live, ...draft.fields });
}

// A record as a read shows it: as its draft makes it, or as it is where the draft removes it. Where
// the viewer's private discard takes back a waiting addition, which makes no record, the row shows
// the record as that addition makes it, beside the addition itself.
export const shownDrafted = (
  live: Recorded | undefined,
  draft: Draft | undefined,
): Recorded | undefined =>
  drafted(live, draft) ??
  live ??
  (draft !== undefined && takesBack(draft)
    ? drafted(undefined, draft.shared)
    : undefined);

// What a draft holds for a field it empties: no choices for a column's, so it is not taken for
// unchanged.
export const emptied = (field: string): [] | null =>
  fieldOfValue(field) === null ? null : [];

// The draft that makes a live person, or no one, into the person wanted: undefined when nothing
// differs. A column cleared in a draft holds no choices, so it is not taken for unchanged.
export function draftBetween(
  live: Recorded | undefined,
  wanted: Recorded | undefined,
): Pick<Draft, "action" | "fields"> | undefined {
  if (wanted === undefined) {
    return live === undefined ? undefined : { action: "deleted", fields: {} };
  }
  if (live === undefined) return { action: "created", fields: tidy(wanted) };
  const fields: Recorded = {};
  for (const field of new Set([...Object.keys(live), ...Object.keys(wanted)])) {
    // The fields are the person's own, read just above.
    /* eslint-disable security/detect-object-injection */
    if (!same(live[field], wanted[field])) {
      fields[field] = wanted[field] ?? emptied(field);
    }
    /* eslint-enable security/detect-object-injection */
  }
  return Object.keys(fields).length === 0
    ? undefined
    : { action: "changed", fields };
}

// The fields a draft touches: those an added or removed person has a value in, or those a change
// makes differ, as the change history records them.
export function draftFields(
  live: Recorded | undefined,
  draft: Draft,
): string[] {
  if (draft.action === "changed") return Object.keys(draft.fields);
  return Object.entries(draft.action === "created" ? draft.fields : { ...live })
    .filter(([, value]) => value !== null)
    .map(([field]) => field);
}

// The fields any of the drafts given changes, each by its own action, in the order they come.
export const touchedIn = (
  live: Recorded | undefined,
  drafts: readonly Draft[],
): string[] => [
  ...new Set(drafts.flatMap((draft) => draftFields(live, draft))),
];

// How sensitive a draft is: as its most sensitive field, which a rejection's reason takes too.
export function draftTier(
  tierOf: (field: string) => Tier,
  live: Recorded | undefined,
  draft: Draft,
): Tier {
  return mostSensitive(draftFields(live, draft).map(tierOf));
}

// The changes recorded for a rejected draft whose reason is cleared, as when it is changed again or
// discarded, so it waits for approval again.
export function clearedRejection(
  id: string,
  tierOf: (field: string) => Tier,
  live: Recorded | undefined,
  draft: Draft | undefined,
  recordType: DraftKind = "person",
): Change[] {
  // A change given back keeps its reason until it is submitted or discarded.
  return draft?.state === "rejected" && draft.unpublished !== true
    ? [
        {
          recordType,
          recordId: id,
          action: "changed",
          field: rejectedField,
          tier: draftTier(tierOf, live, draft),
          oldValue: draft.reason,
          newValue: null,
          draft: true,
        },
      ]
    : [];
}

// The change rejecting a draft for a reason, at its tier; none when it is already rejected for it.
export function rejectionChange(
  recordType: DraftKind,
  id: string,
  draft: Draft,
  reason: string,
  tier: Tier,
): Change[] {
  return draft.state === "rejected" && draft.reason === reason
    ? []
    : [
        {
          recordType,
          recordId: id,
          action: "changed",
          field: rejectedField,
          tier,
          oldValue: draft.state === "rejected" ? draft.reason : null,
          newValue: reason,
          draft: true,
        },
      ];
}

// Changes marked as changes to drafts.
export const asDraft = (made: readonly Change[]): Change[] =>
  made.map((change) => ({ ...change, draft: true }));

// Whether the columns hold a person as recorded: each value one its column's type holds, as
// column-types.ts sets out, and a value in every required column given, every one unless given.
export function fitsColumns(
  columns: readonly ColumnInfo[],
  listOf: ReadonlyMap<string, string>,
  person: Recorded,
  required: readonly ColumnInfo[] = columns.filter((column) => column.required),
): boolean {
  const known = new Set(columns.map(({ id }) => id));
  const strayValue = Object.keys(person).some((field) => {
    const columnId = fieldOfValue(field);
    return columnId !== null && !known.has(columnId);
  });
  return (
    !strayValue &&
    columns.every((column) => {
      const value = person[`value:${column.id}`];
      const type = typeOf(column);
      return (
        (!required.includes(column) || type.count(value) > 0) &&
        type.fits(column, value, listOf)
      );
    })
  );
}
