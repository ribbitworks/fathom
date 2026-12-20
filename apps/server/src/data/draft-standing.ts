// SPDX-License-Identifier: Apache-2.0

// What every read of a draft says about it: who made it, where it stands, the submitted draft
// beneath a private change, and the rule for who may discard a draft that every kind starts from.
// Part of the data access layer.

import { type ClassAccess, type DraftKind, seesField } from "@fathom/shared";

import type { Maker } from "./draft-makers.ts";
import {
  type Draft,
  type Recorded,
  takesBack,
  touchedIn,
} from "./draft-records.ts";

// Whether a discard of the user's private change over a published draft only others made takes that
// whole draft, each maker's part going back to them, rather than the private change alone: a role
// not told of a team's later days can't leave the draft as they see it, so no submitted work is lost.
export const discardsWhole = (kind: DraftKind, access: ClassAccess): boolean =>
  kind === "feature-team" && !seesField(access, "featureTeamDates");

// Whether discarding the user's private change leaves the published draft beneath to its makers.
export const leftToOthers = (
  maker: Maker | undefined,
  { whole = false }: { whole?: boolean } = {},
): boolean => !whole && maker?.published?.changedByUser === false;

const discardRefusal = "Only someone who changed this draft can discard it.";

// Why a user may not discard a draft, or undefined when they may: only one who changed it since it
// was last approved or discarded discards it, since others who disagree reject it.
export const ownDiscardRefusal = (
  changedByUser: boolean,
): string | undefined => (changedByUser ? undefined : discardRefusal);

// The marks a draft carries for the viewer: whether they may discard it, and, where they submitted
// a change to it and may not approve their own, that another approver must.
export const viewerMarks = (
  maker: Maker | undefined,
  discardable: boolean,
) => ({
  ...(discardable ? { discardable: true } : {}),
  ...(maker?.needsOtherApprover === true ? { needsOtherApprover: true } : {}),
});

// The marks of a draft of a kind outside the plan's records, which only the rule for everyone's
// drafts decides.
export const ownMarks = (maker: Maker | undefined) =>
  viewerMarks(
    maker,
    ownDiscardRefusal(maker?.changedByUser === true) === undefined,
  );

// Who last changed each field of a draft, by the name the reader knows it by, which is the field's
// own unless keyOf names it otherwise.
export const fieldEditorsOf = (
  maker: Maker | undefined,
  fields: readonly string[],
  keyOf: (field: string) => string = (field) => field,
): Record<string, string | null> =>
  editorsOf(maker?.fieldEditors, fields, keyOf);

// Who last changed each field given, from those who changed it, by the name the reader knows it by.
export const editorsOf = (
  editors: ReadonlyMap<string, string | null> | undefined,
  fields: readonly string[],
  keyOf: (field: string) => string,
): Record<string, string | null> =>
  Object.fromEntries(
    fields.map((field) => [keyOf(field), editors?.get(field) ?? null]),
  );

// The fields a read sends for the published draft a private change stands over, by the kind's own
// rule: those of the private change and of that draft, each judged by its own action, since the
// private change leaves out a field it sets back to live, whose waiting value would then go unseen.
export const sharedFieldsOf = (
  draft: Draft,
  fieldsIn: (judged: readonly Draft[]) => readonly string[],
): readonly string[] =>
  draft.shared === undefined ? [] : fieldsIn([draft, draft.shared]);

// The published draft a private one stands over, as a read sends it beside the private one: what it
// does, its state, the record's values as it makes them, who last changed each field in it, who made
// it, whether only others made it, and, once rejected, why, where the reader may see it; and whether
// the private one takes it back.
export function sharedVersion<Values>(
  draft: Draft,
  {
    before,
    fieldsIn,
    valuesOf,
    keyOf = (field) => field,
    editorsIn = (fields) => (editors) => editorsOf(editors, fields, keyOf),
    maker,
    reasonShown = () => true,
    discardedWhole = false,
  }: {
    before: Recorded | undefined;
    // The fields the drafts given change, by the kind's own rule, as stored.
    fieldsIn: (judged: readonly Draft[]) => readonly string[];
    valuesOf: (fields: readonly string[]) => (version: Recorded) => Values;
    // A field's key, as the reader names it.
    keyOf?: (field: string) => string;
    editorsIn?: (
      fields: readonly string[],
    ) => (
      editors: ReadonlyMap<string, string | null> | undefined,
    ) => Record<string, string | null>;
    maker: Maker | undefined;
    reasonShown?: (judged: Draft) => boolean;
    discardedWhole?: boolean;
  },
): {
  shared?: {
    action: Draft["action"];
    state: Draft["state"];
    fields: Values;
    changed: string[];
    changedBy: Record<string, string | null>;
    reason?: string;
    othersOnly?: true;
  } & ReturnType<typeof makersNamed>;
  takesBack?: true;
} {
  const { shared } = draft;
  if (shared === undefined) return {};
  const fields = sharedFieldsOf(draft, fieldsIn);
  return {
    shared: {
      action: shared.action,
      state: shared.state,
      fields: valuesOf(fields)({ ...before, ...shared.fields }),
      changed: fields.map(keyOf),
      changedBy: editorsIn(fields)(maker?.sharedFieldEditors),
      ...makersNamed(maker?.published),
      ...(leftToOthers(maker, { whole: discardedWhole })
        ? { othersOnly: true as const }
        : {}),
      ...(shared.state === "rejected" &&
      shared.reason !== null &&
      reasonShown(shared)
        ? { reason: shared.reason }
        : {}),
    },
    ...(takesBack(draft) ? { takesBack: true as const } : {}),
  };
}

// Who last changed a draft, with the role they acted as and when, as every read of one names them.
export const madeOf = (
  maker: Pick<Maker, "madeBy" | "madeAs" | "madeAt"> | undefined,
) => ({
  madeBy: maker?.madeBy ?? null,
  madeAs: maker?.madeAs ?? null,
  madeAt: maker?.madeAt.toISOString() ?? null,
});

// The same, with everyone who changed it, first to last.
const makersNamed = (maker: Maker["published"]) => ({
  ...madeOf(maker),
  editors: maker?.editors ?? [],
});

// What every read of a draft sends after what the draft changes, in one order for every kind. A read
// whose reader may not see a whole draft says so with reasonShown, asked of the rejected draft whose
// reason it is, as sharedVersion asks it of the published draft beneath.
export function draftStanding<
  Judged extends Pick<Draft, "state" | "reason" | "unpublished" | "shared">,
>(
  draft: Judged,
  maker: Maker | undefined,
  {
    reasonShown = () => true,
    marks = ownMarks(maker),
  }: {
    reasonShown?: (judged: Judged) => boolean;
    marks?: ReturnType<typeof viewerMarks>;
  } = {},
) {
  // A private change over a submitted draft the reader isn't told of names only its own maker.
  const alone = draft.unpublished === true && draft.shared === undefined;
  const named =
    alone && maker !== undefined
      ? { ...maker, editors: [maker.madeBy] }
      : maker;
  return {
    state: draft.state,
    ...(draft.state === "rejected" &&
    draft.reason !== null &&
    reasonShown(draft)
      ? { reason: draft.reason }
      : {}),
    ...(draft.unpublished === true ? { unpublished: true as const } : {}),
    ...makersNamed(named),
    ...marks,
  };
}

// A draft of a configuration record, such as a list, a choice or a column, as a read sends it: the
// fields it changes, in the record's own order, with their live values, and the published draft
// a private change stands over, so a discard can say it takes that away too.
export function fieldsDraftOut<Live extends Record<string, unknown>>(
  fieldNames: readonly string[],
  live: Recorded | undefined,
  draft: Draft,
  maker: Maker | undefined,
) {
  const changedIn = (judged: readonly Draft[]) => {
    const touched = touchedIn(live, judged);
    return fieldNames.filter((field) => touched.includes(field));
  };
  const valuesOf = (fields: readonly string[]) => (version: Recorded) =>
    Object.fromEntries(
      // The fields are the record's own, named just above.
      // eslint-disable-next-line security/detect-object-injection
      fields.map((field) => [field, version[field]]),
    ) as Partial<Live>;
  const changed = changedIn([draft]);
  return {
    action: draft.action,
    changed,
    live: live === undefined ? {} : valuesOf(changed)(live),
    ...sharedVersion(draft, {
      before: live,
      fieldsIn: changedIn,
      valuesOf,
      maker,
    }),
    ...draftStanding(draft, maker),
    changedBy: fieldEditorsOf(maker, changed),
  };
}
