// SPDX-License-Identifier: Apache-2.0

// Saving changes on a page whose data is loaded as one query, with Undo.

import type { QueryKey } from "@tanstack/react-query";
import {
  hashKey,
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  describeProblem,
  notFoundStatus,
  type Refusal,
  refusalOf,
  sendJsonFor,
} from "./api.ts";
import { focusSoon } from "./focus.ts";
import {
  changeMade,
  closeUndoNotice,
  isLatestChange,
  notifyFailure,
  notifySuccess,
  notifyUndoable,
} from "./notices.tsx";
import { changesOf } from "./saves-settled.ts";
import { useSteady } from "./steady.ts";
import { unpublishedQuery } from "./unpublished-read.ts";
import { savedSchema, type RowsTouched } from "@fathom/shared";

export const undoFailure =
  "Fathom could not undo the change. Try again in a moment.";

// Asks the server to undo a change set, and returns the change set that undid it.
export async function undoChange(changeSetId: string): Promise<string | null> {
  return (
    await sendJsonFor(
      "POST",
      `/api/undo/${encodeURIComponent(changeSetId)}`,
      {},
      savedSchema,
    )
  ).changeSetId;
}

// A save's answer: the change set it was saved in, with the rows it touched or all the page's data
// where the server sends either, so the page can show them without reading its data again.
export interface Saved<Row, Data = never> {
  changeSetId: string | null;
  rows?: RowsTouched<Row> | undefined;
  data?: Data | undefined;
}

// The change set a save was made in, for a page that reads its data again after it.
export const changeSetOf = async (
  saved: Promise<{ changeSetId: string | null }>,
): Promise<string | null> => (await saved).changeSetId;

const answerOf = <Row, Data>(
  saved: string | null | Saved<Row, Data>,
): Saved<Row, Data> =>
  typeof saved === "object" && saved !== null ? saved : { changeSetId: saved };

// A change that shows at once and saves in the background: how the data will look, how to save it,
// returning the change set it was saved in, with the rows it touched or the data as saved where it
// has either, what to do once saved, and what to do if it fails.
export interface Change<Data, Row = never> {
  next: (data: Data) => Data;
  save: () => Promise<string | null | Saved<Row, Data>>;
  failure: string;
  // Given the change set, and the data as it was just before the change.
  onSaved?: (changeSetId: string | null, before: Data) => void;
  onFailed?: () => void;
  // Shows the server's refusal of a value under its field, in place of a notification, saying
  // whether it could: false when the field isn't shown.
  onRefused?: ((refusal: Refusal) => boolean) | undefined;
  // The field a change is made in, which a refusal naming no field of its own is about.
  about?: string;
}

// Fields that are typed in and keep their own undo, the note editor among them.
const typedField = [
  "textarea",
  "input:not([type])",
  ...["text", "search", "email", "url", "tel", "password", "number"].map(
    (type) => `input[type="${type}"]`,
  ),
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

// Whether the key press is in a field with something typed in it, whose own undo takes Cmd+Z. An
// empty one leaves Cmd+Z to the page, so a change made from it, such as adding a choice, can be
// undone without leaving it.
function inTypedText(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || !target.matches(typedField)) {
    return false;
  }
  const text =
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
      ? target.value
      : target.textContent;
  return text !== "";
}

// Whether the key press is in a dialog over the page, such as one opened from the sidebar, which the
// page's changes are behind. A side panel covering a narrow screen is the page's own, so its changes
// are undone as on a wide one.
export const modalOverPage = '[aria-modal="true"]:not([data-side-panel])';
const inModal = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(modalOverPage) !== null;

// Whether a key press asks to undo the latest change, rather than the typing in a field. A field
// that handles the keys itself, such as the note editor, has already undone its typing, so may be
// empty by the time the page hears them.
export function isUndo(event: KeyboardEvent): boolean {
  return (
    !event.defaultPrevented &&
    !inModal(event.target) &&
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    event.key.toLowerCase() === "z" &&
    !inTypedText(event.target)
  );
}

// A change's undo, with the change's count, as changeMade gave it. It declines where what it would
// undo has changed since, leaving the keys to do what they would.
interface LatestUndo {
  run: () => void;
  change: number;
  declines?: () => boolean;
}

interface OfferedUndo {
  undo: LatestUndo;
  blocked: () => boolean;
  path: string;
}

// The latest change's undo, kept for the page rather than for what made it, such as a menu, which
// may close before the keys are pressed. Only the latest change can be undone, so one is enough.
let offered: OfferedUndo | undefined;

// Forgets the undo offered, as tests do between them, since they share one page.
export function forgetUndo() {
  offered = undefined;
}
let listening = false;

function onUndoKeys(event: KeyboardEvent) {
  const offer = offered;
  if (
    offer === undefined ||
    offer.blocked() ||
    offer.path !== location.pathname ||
    !isUndo(event) ||
    !isLatestChange(offer.undo.change)
  ) {
    return;
  }
  offered = undefined;
  if (offer.undo.declines?.() === true) return;
  event.preventDefault();
  offer.undo.run();
}

// Undoes a change by Cmd+Z or Ctrl+Z from anywhere on the page it was made on, while no change has
// been made since, here or elsewhere, and nothing blocks it, as a dialog over the page does. An
// older change's, answered late, is not offered, so it never takes a newer one's place. Gives back
// a withdrawal of the offer, for what made it to call once it no longer applies.
export function offerUndo(
  undo: LatestUndo,
  blocked: () => boolean = () => false,
): () => void {
  if (!listening) {
    document.addEventListener("keydown", onUndoKeys);
    listening = true;
  }
  if (!isLatestChange(undo.change)) return () => undefined;
  const offer = { undo, blocked, path: location.pathname };
  offered = offer;
  return () => {
    if (offered === offer) offered = undefined;
  };
}

// Offers a change's undo while the component offering it is shown.
function useUndoKeys(undo: LatestUndo | undefined, blocked = false) {
  const isBlocked = useSteady(() => blocked);
  useEffect(
    () => (undo === undefined ? undefined : offerUndo(undo, isBlocked)),
    [undo, isBlocked],
  );
}

// What the saves to some data leave to do once none is still saving: the answers to merge in, each
// save's after the one before it, and whether the data must be read again instead.
interface Waiting {
  merges: ((data: unknown) => unknown)[];
  rereads: boolean;
  // The changes shown that the server hasn't answered yet, in the order made.
  unanswered: Set<Unanswered>;
}

interface Unanswered {
  queryKey: QueryKey;
  next: (data: unknown) => unknown;
}

// Kept for the data rather than the page, since a save may finish on another page showing it.
const waitingByClient = new WeakMap<QueryClient, Map<string, Waiting>>();

function waitingFor(client: QueryClient, queryKey: QueryKey): Waiting {
  const byKey = waitingByClient.get(client) ?? new Map<string, Waiting>();
  waitingByClient.set(client, byKey);
  const key = hashKey(queryKey);
  const waiting = byKey.get(key) ?? {
    merges: [],
    rereads: false,
    unanswered: new Set(),
  };
  byKey.set(key, waiting);
  return waiting;
}

const reapplying = new WeakSet<QueryClient>();

// Takes a change the server answered out of those shown on a read.
function settleShown(client: QueryClient, shown: Unanswered): void {
  waitingFor(client, shown.queryKey).unanswered.delete(shown);
}

// A read that lands while changes save holds none of them, so they are shown on it again, in the
// order made, whichever page reads it. Until the save settles, an Undo's change shows the data as
// it was before the change undone, and a read made once the server has saved a change but before
// it answers shows that change twice.
function reapplyOnRead(client: QueryClient): void {
  if (reapplying.has(client)) return;
  reapplying.add(client);
  client.getQueryCache().subscribe((event) => {
    if (
      event.type !== "updated" ||
      event.action.type !== "success" ||
      event.action.manual === true
    ) {
      return;
    }
    const unanswered = waitingByClient
      .get(client)
      ?.get(event.query.queryHash)?.unanswered;
    if (unanswered === undefined || unanswered.size === 0) return;
    client.setQueryData(event.query.queryKey as QueryKey, (data: unknown) =>
      [...unanswered].reduce((shown, { next }) => next(shown), data),
    );
  });
}

// Whether the data is being read, or is due to be: a read a save cancels must be made after it, and
// one begun before the save may hold the data from before it.
const beingRead = (client: QueryClient, queryKey: QueryKey): boolean =>
  client
    .getQueryCache()
    .findAll({ queryKey, exact: true })
    .some(({ state }) => state.isInvalidated || state.fetchStatus !== "idle");

// Whether a change offers Undo once saved, as every change does unless said otherwise, such as
// removing a file, which asks first instead.
export interface Saving {
  undoable: boolean;
}

// What a saved change does about Undo: offers it, or, where it offers none, takes away any older
// change's, so Cmd+Z can't reach past it.
export const undoOffered =
  <Data>(
    undoable: (changeSetId: string | null, before: Data) => void,
    saving: Saving | undefined,
  ) =>
  (changeSetId: string | null, before: Data) => {
    undoable(saving?.undoable === false ? null : changeSetId, before);
  };

// A change as sent, with when it was made.
type Sent<Data, Row> = Change<Data, Row> & { made: number };

// Changes to the data under one query key. A failed change goes back to the data as it was just
// before it, which briefly hides any later changes still waiting to save until the data is reloaded.
// Once no change is still saving, what the saves answered with is shown, where every save answered
// with the data or with rows the page can merge; otherwise the data is reloaded. Either way rows do
// not flicker. Undo is offered for the latest saved change, from anywhere on the page but
// not while it is blocked, as behind a dialog.
export function useSaving<Data, Row = never>({
  queryKey,
  removed,
  blocked,
  refreshes = [],
  merge,
}: {
  queryKey: QueryKey;
  // Merges the rows a save touched into the data, for a page whose saves answer with them.
  merge?: ((data: Data, rows: RowsTouched<Row>) => Data) | undefined;
  // Other data the changes alter, reloaded with it, such as the org chart drawn from the people.
  refreshes?: readonly QueryKey[];
  // What to say when something changed has been removed by someone else.
  removed: string;
  blocked: boolean;
}) {
  const queryClient = useQueryClient();
  const changeKey = changesOf(queryKey);
  // The latest change's undo, with the change's count, which is undone only while no change has
  // been made since, here or elsewhere on the page.
  const [undo, setUndo] = useState<LatestUndo>();

  // The count of the change saved last, as made, so only the latest change made can be undone, even
  // when an earlier one finishes saving after it.
  const savedLast = useRef(0);

  const change = useMutation({
    mutationKey: changeKey,
    scope: { id: JSON.stringify(queryKey) },
    mutationFn: ({ save }: Sent<Data, Row>) => save(),
    onMutate: async ({ next }) => {
      if (beingRead(queryClient, queryKey)) {
        waitingFor(queryClient, queryKey).rereads = true;
      }
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData(queryKey) as Data;
      queryClient.setQueryData(queryKey, next(before));
      const shown: Unanswered = {
        queryKey,
        next: next as (data: unknown) => unknown,
      };
      reapplyOnRead(queryClient);
      waitingFor(queryClient, queryKey).unanswered.add(shown);
      return { before, shown };
    },
    onError: (error, { failure, onFailed, onRefused, about }, context) => {
      settleShown(queryClient, (context as { shown: Unanswered }).shown);
      waitingFor(queryClient, queryKey).rereads = true;
      queryClient.setQueryData(queryKey, (context as { before: Data }).before);
      onFailed?.();
      const refusal = refusalOf(error, about);
      if (refusal !== undefined && onRefused?.(refusal) === true) return;
      notifyFailure(
        error instanceof ApiError && error.status === notFoundStatus
          ? removed
          : describeProblem(error, failure),
      );
    },
    onSuccess: (saved, { onSaved, made }, context) => {
      settleShown(queryClient, context.shown);
      savedLast.current = made;
      const { changeSetId, rows, data: answered } = answerOf(saved);
      const waiting = waitingFor(queryClient, queryKey);
      if (answered !== undefined) {
        waiting.merges.push(() => answered);
      } else if (merge !== undefined && rows !== undefined) {
        waiting.merges.push((data) => merge(data as Data, rows));
      } else {
        waiting.rereads = true;
      }
      onSaved?.(changeSetId, context.before);
    },
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey: changeKey }) > 1) return;
      const waiting = waitingFor(queryClient, queryKey);
      const { merges } = waiting;
      const rereads = waiting.rereads || beingRead(queryClient, queryKey);
      waiting.merges = [];
      waiting.rereads = false;
      if (!rereads) {
        queryClient.setQueryData(queryKey, (data: unknown) =>
          data === undefined
            ? data
            : merges.reduce<unknown>((merged, merge) => merge(merged), data),
        );
      }
      // Every change is the user's own until they publish it, so their count of changes moves too.
      await Promise.all([
        // What is read under the data's key, such as a person's timeline, is always read again.
        queryClient.invalidateQueries({
          queryKey,
          predicate: ({ queryHash }) =>
            rereads || queryHash !== hashKey(queryKey),
        }),
        queryClient.invalidateQueries({ queryKey: unpublishedQuery.queryKey }),
        ...refreshes.map((key) =>
          queryClient.invalidateQueries({ queryKey: key }),
        ),
      ]);
    },
  });

  useUndoKeys(undo, blocked);

  // Undoes a saved change set, showing the data as it was before it at once.
  const revert = (before: Data, changeSetId: string, onUndone?: () => void) => {
    change.mutate({
      made: changeMade(),
      next: () => before,
      save: () => undoChange(changeSetId),
      failure: undoFailure,
      ...(onUndone ? { onSaved: onUndone } : {}),
    });
  };

  // Makes a saved change set undoable until the next change, putting focus on what the undo
  // changes, and returns the undo. A newer change closes an older change's notification.
  const offer = (
    changeSetId: string,
    before: Data,
    focus?: string,
    onUndone?: () => void,
  ): (() => void) => {
    const change = savedLast.current;
    if (isLatestChange(change)) closeUndoNotice();
    const run = () => {
      setUndo(undefined);
      revert(before, changeSetId, onUndone);
      if (focus !== undefined) focusSoon(focus);
    };
    setUndo({ run, change });
    return run;
  };

  // Offers Undo for a change, by Cmd+Z or Ctrl+Z. A change that saved nothing has nothing to undo,
  // and leaves nothing older to undo either.
  const undoable = (
    changeSetId: string | null,
    before: Data,
    focus?: string,
    onUndone?: () => void,
  ): void => {
    if (changeSetId === null) {
      closeUndoNotice();
      setUndo(undefined);
      return;
    }
    offer(changeSetId, before, focus, onUndone);
  };

  // Says what was done when it took something out of view, offering Undo there too. Changes seen in
  // place, such as an added or moved item, need no notification.
  const done = (
    message: string,
    changeSetId: string | null,
    before: Data,
    focus?: string,
    onUndone?: () => void,
  ) => {
    if (changeSetId === null) return;
    const undo = offer(changeSetId, before, focus, onUndone);
    // A change made since has its own Undo, so this one only says what was done.
    if (isLatestChange(savedLast.current)) notifyUndoable(message, undo);
    else notifySuccess(message);
  };

  return {
    save: (next: Change<Data, Row>) => {
      change.mutate({ ...next, made: changeMade() });
    },
    // A change a dialog already saved, with what the save answered: shown at once, then, once no
    // other change is saving, merged from the answer where it holds rows or reloaded where not.
    shown: (
      next: Change<Data, Row>["next"],
      saved: string | null | Saved<Row, Data> = null,
      onSaved?: Change<Data, Row>["onSaved"],
    ) => {
      change.mutate({
        next,
        save: () => Promise.resolve(saved),
        failure: "",
        ...(onSaved ? { onSaved } : {}),
        made: changeMade(),
      });
    },
    undoable,
    done,
  };
}

// What a page's saving gives the actions on its records, for a page whose saves answer with rows of
// the type given.
export type RecordSaving<Data, Row = never> = Pick<
  ReturnType<typeof useSaving<Data, Row>>,
  "save" | "undoable" | "done"
>;
