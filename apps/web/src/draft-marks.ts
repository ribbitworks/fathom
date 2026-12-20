// SPDX-License-Identifier: Apache-2.0

// Which draft marks a record, its values and its parts, and the words its dot stands for, shared by
// every page's marks.

import { type DraftState, type Show, takenBack } from "@fathom/shared";

// The word for the user's own changes nobody else sees yet, wherever they are named.
export const privateWord = "Private";

export interface DraftLike {
  action?: "created" | "changed" | "deleted" | undefined;
  state: DraftState;
  reason?: string | undefined;
  // Whether a change retires the record, or restores it, when it does either.
  retiring?: boolean;
  // Whether it moves an item to another place in its list.
  moved?: boolean;
  // Whether it holds the user's own private changes, which only they see until they submit them.
  unpublished?: boolean | undefined;
  // Whether it is the user's private change taking back the published draft it stands over.
  takesBack?: boolean | undefined;
  // Whether that only sets its values back to the live ones, where the draft under it isn't given.
  setsBack?: boolean | undefined;
  // The published draft a private change stands over.
  shared?: { action?: string | undefined } | undefined;
}

// A draft as far as telling whether it leaves its record not live.
export type AddingDraft =
  | {
      action?: string | undefined;
      takesBack?: boolean | undefined;
      shared?: { action: string; othersOnly?: true | undefined } | undefined;
      unpublished?: boolean | undefined;
    }
  | undefined;

// Whether a draft is the user's private change standing over a published draft.
export const overPublished = <
  Draft extends { unpublished?: boolean | undefined; shared?: unknown },
>(
  draft: Draft | undefined,
): draft is Draft & { shared: NonNullable<Draft["shared"]> } =>
  draft?.unpublished === true && draft.shared !== undefined;

// Whether a draft is the user's private discard of a published draft adding its record, which is
// still not live.
export const takesBackAdding = (draft: AddingDraft): boolean =>
  draft?.takesBack === true && draft.shared?.action === "created";

// Whether a draft is the user's private change keeping values the published draft under it gives:
// every private change over one but the discard of a record that draft adds, which keeps none.
export const keepsSharedValues = (draft: AddingDraft): boolean =>
  overPublished(draft) && !takesBackAdding(draft);

// Whether a record is only drafted to be added, so not live: by its own draft, or by the waiting
// draft the user's private discard takes back.
export const notYetLive = (draft: AddingDraft): boolean =>
  draft?.action === "created" || takesBackAdding(draft);

// Whether a record is live and no draft removes it, so it may be retired, removed or recoloured.
export const staysLive = (draft: AddingDraft): boolean =>
  !notYetLive(draft) && draft?.action !== "deleted";

// Whether discarding a draft takes its record away: an addition, the user's own or a submitted one
// they made part of, which a discard takes away for everyone at once.
export const discardRemoves = (draft: AddingDraft): boolean =>
  draft?.action === "created" ||
  (draft?.shared?.action === "created" && draft.shared.othersOnly !== true);

export const takenBackIn = (
  draft: Pick<DraftLike, "state"> | undefined,
  show: Show,
): boolean => show === "drafts" && takenBack(draft);

export const keptIn =
  (show: Show) =>
  <Draft extends Pick<DraftLike, "state">>(
    draft: Draft | undefined,
  ): draft is Draft =>
    draft !== undefined && !takenBackIn(draft, show);

const takesBack = (draft: DraftLike): boolean => draft.takesBack === true;

// Whether a private change only sets a published draft's values back to the live ones.
export const setsBack = (
  draft: Pick<DraftLike, "takesBack" | "setsBack" | "shared">,
): boolean =>
  draft.takesBack === true &&
  (draft.setsBack === true || draft.shared?.action === "changed");

// What a private change taking back the published draft does: sets the values it changes back to
// live, or takes away the record it adds or the removal it makes.
const takingBackWords = (draft: DraftLike): string =>
  setsBack(draft) ? "Draft: set back" : "Discards the draft";

// Whether a view shows drafts beside live, with tints, semibold changed values and Live rows.
export const besideLive = (show: Show): boolean => show === "both";

// Whether a draft tints its row, column or card, where the view tints drafts: a private change has
// its violet ring alone, since a tint would mark the whole row as waiting for approval.
export const tintsBeside = (draft: Pick<DraftLike, "unpublished">): boolean =>
  draft.unpublished !== true;

export type DraftTint = "waiting" | "rejected";

// A record's tint, beside live only, as partsMark marks its drafts: a private change still waiting
// counts for nothing, since nobody else sees it, while one a rejection gave back to the user leaves
// the record untinted, as their own.
export function partsTint(
  drafts: readonly (DraftLike | undefined)[],
  show: Show,
): DraftTint | undefined {
  if (!besideLive(show)) return undefined;
  const mark = partsMark(
    drafts.filter(
      (draft) =>
        draft !== undefined &&
        (tintsBeside(draft) || draft.state === "rejected"),
    ),
  );
  if (mark === undefined || !tintsBeside(mark)) return undefined;
  return mark.state === "rejected" ? "rejected" : "waiting";
}

// A row's tint, with the drafts marking its parts or values: none while its own draft is private.
export const draftTint = (
  draft: DraftLike | undefined,
  show: Show,
  parts: readonly (DraftLike | undefined)[] = [],
): DraftTint | undefined =>
  draft === undefined || !tintsBeside(draft)
    ? undefined
    : partsTint([draft, ...parts], show);

const rejectedWord = "Rejected";

// What a change to a record does, where nothing more names it.
export const changedWord = "changed";

// A menu's items for the user's own draft: submitting their private changes, and discarding them,
// or a rejected draft.
export const submitWords = "Submit for approval…";

// A draft as far as telling what discarding it takes away: whether it is the user's private change,
// and the submitted draft it stands over, where the draft names one.
export type DiscardedDraft =
  | {
      unpublished?: boolean | undefined;
      shared?:
        | { action?: string | undefined; othersOnly?: true | undefined }
        | undefined;
    }
  | undefined;

// Whether discarding a draft takes away only the user's private change: with no submitted draft
// under it, which a discard would take away for everyone at once too, or over one only others made,
// which stays waiting.
export const discardsPrivately = (draft: DiscardedDraft): boolean =>
  draft?.unpublished === true &&
  (draft.shared === undefined || draft.shared.othersOnly === true);

export const discardWords = (draft: DiscardedDraft): string =>
  discardsPrivately(draft) ? "Discard private change" : "Discard draft…";

// A record's name, and whether its draft adds it where the draft alone doesn't say, or the words
// naming the draft where there is no name.
export type DiscardNamed =
  { name: string; adding?: boolean } | { subject: string };

// The draft a discard is about, in the words its notification gives.
export const draftSubject = (name: string, adding: boolean): string =>
  adding ? `the draft adding ${name}` : `the draft of ${name}`;

// What a discard's question names, where "the draft" before what it adds would repeat its Discard,
// such as Discard adding Harbor 4?
export const askedSubject = (name: string, adding: boolean): string =>
  adding ? `adding ${name}` : draftSubject(name, false);

// A draft as a question deciding it names it, saying whether it adds or removes its record, such as
// removing the milestone Pilot release, since approving can't be undone.
export const decidedName = (
  name: string,
  draft: Pick<DraftLike, "action"> | undefined,
): string => {
  if (draft?.action === "created") return askedSubject(name, true);
  return draft?.action === "deleted" ? `removing ${name}` : name;
};

export const discardedWords = (subject: string): string =>
  `Discarded ${subject}.`;

// What a draft does to its item, in a word, where it does more than change a value.
type ChangeWord =
  "moved" | "added" | "removed" | "reordered" | "retired" | "restored";

export function changeWord(draft: DraftLike): ChangeWord | undefined {
  if (draft.moved === true) return "moved";
  if (draft.action === "created") return "added";
  if (draft.action === "deleted") return "removed";
  if (draft.action === undefined) return "reordered";
  if (draft.retiring !== undefined) {
    return draft.retiring ? "retired" : "restored";
  }
  return undefined;
}

// What a waiting draft does to an item, as Live's words name it.
const waitingChanges: Record<ChangeWord, string> = {
  moved: "A move",
  added: "Its addition",
  removed: "Its removal",
  reordered: "A new order",
  retired: "Its retirement",
  restored: "Its restoration",
};

// What kind of change waits for an item, where the view shows only what is live, so the change is
// named without showing it, as Live's tip and an exported file say it.
export function waitingWords(draft: DraftLike): string {
  if (draft.unpublished === true)
    return "A private change isn't submitted yet.";
  const change = changeWord(draft);
  const waiting =
    // The key is one of the union's own.
    // eslint-disable-next-line security/detect-object-injection
    change === undefined ? "A change" : waitingChanges[change];
  return `${waiting} is waiting for approval.`;
}

export const rejectedChangeWords = "A change was rejected.";

// Live's words where the view shows only what is live, before what a draft will do to it.
export const liveWords = (words: string): string => `Live. ${words}`;
export const liveWaitingWords = (draft: DraftLike): string =>
  liveWords(waitingWords(draft));

// What a record's menu calls its draft above the lines saying what it does: what it does while only
// the user sees it, after its violet ring, waiting for approval, or rejected, naming what was
// rejected.
export function draftHeading(draft: DraftLike): string {
  if (draft.state === "rejected") return draftWords(draft);
  // A private change says what it does, as the mark's tip does, a changed value included.
  if (takesBack(draft)) return takingBackWords(draft);
  if (draft.unpublished === true) {
    return `Draft: ${changeWord(draft) ?? changedWord}`;
  }
  return "Waiting for approval";
}

// What a draft is, in words, naming what it does, so a rejected one still says what was rejected.
export function draftWords(draft: DraftLike): string {
  if (takesBack(draft)) return takingBackWords(draft);
  const change = changeWord(draft);
  if (draft.state === "rejected") {
    const rejected =
      change === undefined ? rejectedWord : `${rejectedWord}, ${change}`;
    return draft.reason === undefined
      ? rejected
      : `${rejected}: ${draft.reason}`;
  }
  return change === undefined ? "Draft" : `Draft: ${change}`;
}

// What a value was before a draft changed it, as wasWords gives it, or null where it was empty.
export type Was = string | null;

// What a draft's change says of a value: when it takes effect, who made it, and what the value was,
// where each is known.
export interface Change {
  from?: string | undefined;
  by?: string | undefined;
  was?: Was | undefined;
  // Whether the draft leaves the value empty, so the tip says so, since nothing shows in its place.
  emptied?: boolean | undefined;
  // The draft's change in words, where the value doesn't say what the draft does, said in place of
  // what the value was.
  named?: string | undefined;
}

// The words a draft's dot stands for: its tip, and what is read aloud after the item it marks, with
// what the value was, when the change takes effect and who made it, where those are known, and a
// rejection's reason last, since it is a sentence of its own.
export function draftTip(
  draft: DraftLike,
  { from, by, was, emptied = false, named }: Change = {},
): string {
  const words = draftWords({ ...draft, reason: undefined });
  const told = [
    named === undefined
      ? wasPhrase(words, was, emptied)
      : `${words}${words === "Draft" ? ":" : ","} ${named}`,
    ...(draft.unpublished === true ? ["private"] : []),
    ...(from === undefined ? [] : [`from ${from}`]),
    ...(by === undefined ? [] : [`by ${by}`]),
  ].join(", ");
  return draft.state === "rejected" && draft.reason !== undefined
    ? `${told}: ${draft.reason}`
    : told;
}

// What a draft did to a value, after the draft's words: emptied it, filled it in, or changed it.
function wasPhrase(words: string, was: Was | undefined, emptied: boolean) {
  if (was === undefined) return words;
  if (emptied && was !== null) return `${words}, emptied, was ${was}`;
  const change = was === null ? "filled in" : `changed from ${was}`;
  return `${words}${words === "Draft" ? ":" : ","} ${change}`;
}

// A value as it was before a draft changed it, as a dot's tip names it: quoted, cut short when long,
// or null when it was empty, since the draft then fills it in rather than changing it.
export function wasWords(words: string): Was {
  if (words === "") return null;
  return `“${words.length > wasLength ? `${words.slice(0, wasLength - 1)}…` : words}”`;
}

// The words for none inside a sentence, such as "no description".
export function noneInSentence(name: string, emptyLabel?: string): string {
  const none = emptiedWords(name, emptyLabel);
  return none.charAt(0).toLowerCase() + none.slice(1);
}

const wasLength = 40;

// What kind of change a draft is, where its dot cannot say it: shown in a box after the item.
export function draftKind(draft: DraftLike): string | undefined {
  if (draft.state === "rejected") return undefined;
  if (draft.moved === true) return "Moved";
  if (draft.action === undefined) return "Reordered";
  if (draft.retiring !== undefined) {
    return draft.retiring ? "Retired" : "Restored";
  }
  return undefined;
}

// The draft a value is marked with when the record's draft changes it, apart from the record's own
// marks in its row's slot: the draft's state, and whether it is the user's own and unpublished, but
// not the kind of change, which belongs to the record.
// The value as it is live, in the record's Live row, is marked Live wherever this marks it.
export function changedValue(
  draft: (DraftLike & { changed: readonly string[] }) | undefined,
  ...fields: (string | undefined)[]
): DraftLike | undefined {
  return draft?.action === "changed" &&
    fields.some((field) => field !== undefined && draft.changed.includes(field))
    ? {
        action: "changed",
        state: draft.state,
        reason: draft.reason,
        unpublished: draft.unpublished,
      }
    : undefined;
}

// A record's own mark, in its row's slot: its draft, unless the draft only changes values the row
// shows, each marked by its own dot, so the slot would only repeat them.
export function recordMark<
  Draft extends DraftLike & { changed?: readonly string[] },
>(draft: Draft | undefined, shown: ReadonlySet<string>): Draft | undefined {
  return draft?.action === "changed" &&
    draft.changed !== undefined &&
    draft.changed.length > 0 &&
    draft.changed.every((field) => shown.has(field))
    ? undefined
    : draft;
}

// The mark of drafts in a record's parts, such as a list's choices or a stream's releases, before
// them: rejected and private where a rejection gave any back to the user, since only they can act on
// it; otherwise waiting while any waits, private where those are all the user's own, and rejected
// only once every one was. Drafts applied leaves rejected drafts out, as it shows them taken back.
export function partsMark(
  drafts: readonly (DraftLike | undefined)[],
  show: Show = "both",
): DraftLike | undefined {
  const counted = drafts.filter(keptIn(show));
  if (
    counted.some(
      ({ state, unpublished }) => state === "rejected" && unpublished === true,
    )
  ) {
    return { action: "changed", state: "rejected", unpublished: true };
  }
  const waiting = counted.filter(({ state }) => state === "waiting");
  if (waiting.length > 0) {
    // Private where every part still to come is the user's own private change.
    return waiting.every(({ unpublished }) => unpublished === true)
      ? { action: "changed", state: "waiting", unpublished: true }
      : { action: "changed", state: "waiting" };
  }
  return counted.length > 0
    ? { action: "changed", state: "rejected" }
    : undefined;
}

// The mark of the drafts that change whether committed work is staffed: allocations' drafts, never
// the record's own, so theirs mark it, and only where they change it. None where only live is shown.
export function staffedMark(
  record: {
    staffed: boolean;
    staffedLive: boolean;
    staffedDrafts?: readonly DraftLike[] | undefined;
  },
  show: Show = "both",
): DraftLike | undefined {
  if (show === "live" || record.staffed === record.staffedLive)
    return undefined;
  return partsMark(record.staffedDrafts ?? [], show);
}

// A column's name inside a sentence: its first letter lower-cased for a name written as a phrase,
// as in "needed by" or "proposal ID", and kept for an abbreviation, as in "ID", or a name whose
// later words are capitalized, as an added column's "Fictional Score".
export function inSentence(name: string): string {
  const [first = "", ...later] = name.split(" ");
  const asNamed =
    first.slice(1) !== first.slice(1).toLowerCase() ||
    later.some((word) => /^\p{Lu}\p{Ll}/u.test(word));
  return asNamed ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

// The words for an empty value, where a sentence or heading names it, such as a Group by heading or a
// person's timeline: a column's own words for none, or else "No" and the value's name, as in "No
// needed by".
export function emptiedWords(name: string, emptyLabel?: string): string {
  return emptyLabel ?? `No ${inSentence(name)}`;
}
