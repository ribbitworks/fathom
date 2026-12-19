// SPDX-License-Identifier: Apache-2.0

// What People's table and details panel do to its rows: add, change, remove, discard and resubmit
// people and planned hires, and ask to decide their drafts.

import { type AskDiscard, discardAsking } from "./discard-draft.tsx";
import {
  askedAsShown,
  type ColumnValue,
  columnValueMapsOf,
  type DecidedKind,
  type List,
  type Person,
  type ShownAsAskedMap,
  shownAsAskedMaps,
  type SomeRequestedColumnValues,
} from "@fathom/shared";
import { kept, withoutColumnValues } from "./added-columns.ts";
import { refusedAmong } from "./api.ts";
import { type Decision, decisionFor } from "./draft-decisions.ts";
import { draftSentAgain, pendingDraft, unsavedKeyNumber } from "./drafts.ts";
import {
  createHires,
  deleteHire,
  discardHireDraft,
  hireRequest,
  resubmitHireDraft,
} from "./hires.ts";
import { discardedRecord, withRecordChanged } from "./live-records.ts";
import { liveAmong } from "./people-departed.ts";
import type { PeopleActions } from "./people-grid.tsx";
import {
  addedNames,
  isHire,
  noticeName,
  personOnly,
  type RowRequest,
} from "./people-rows.ts";
import {
  createPeople,
  deletePerson,
  discardDraft,
  resubmitDraft,
  type PeopleData,
} from "./people.ts";
import {
  changedFrom,
  type ChangesFrom,
  personUpdate,
} from "./person-change.ts";
import {
  type RecordSaving,
  type Saved,
  undoChange,
  undoOffered,
} from "./saving.ts";

// Someone or a planned hire being added, as the table shows them before they are saved: a draft
// adding them.
function adding(id: string, request: RowRequest): Person {
  const requested: SomeRequestedColumnValues = request;
  return {
    id,
    keyNumber: unsavedKeyNumber,
    ...withoutColumnValues(request),
    values: request.values,
    links: kept(request.links),
    ...columnValueMapsOf(
      shownAsAskedMaps,
      <Name extends ShownAsAskedMap>(map: Name) => {
        // The map is one of the request's own.
        // eslint-disable-next-line security/detect-object-injection
        const asked = askedAsShown<Name>(requested[map]);
        return asked === undefined ? undefined : kept<ColumnValue<Name>>(asked);
      },
    ),
    // A draft adding someone changes everything, so names nothing in particular.
    draft: pendingDraft("created", { values: {}, links: {} }),
  };
}

// A person drafted to be removed, as the table shows it before it is saved.
function drafted(person: Person): Person {
  return {
    ...person,
    draft: pendingDraft("deleted", { values: {}, links: {} }),
  };
}

export function peopleRecordActions({
  changes: { save, undoable, done },
  askDiscard,
  data,
  lists,
  approves,
  onDecision,
  from,
}: {
  changes: RecordSaving<PeopleData, Person>;
  askDiscard: AskDiscard;
  // The people and lists as last read, which each action reads only once the page has them.
  data: PeopleData | undefined;
  lists: List[] | undefined;
  // The kinds of draft the user's role approves and rejects.
  approves: readonly DecidedKind[];
  onDecision: (decision: Decision, focusBack?: () => void) => void;
  from: ChangesFrom | undefined;
}): Pick<
  PeopleActions,
  "decide" | "add" | "update" | "remove" | "resubmit" | "discard"
> {
  const nameOf = (row: Person) => noticeName(row, lists as List[]);
  return {
    decide: (asking, chosen, all, focusBack) => {
      // Approving names the drafts the choice uses, and rejecting those that use it.
      // Drafts are only decided once the people and lists are loaded.
      const { fields, people } = data as PeopleData;
      onDecision(
        decisionFor(
          asking,
          chosen,
          approves,
          lists as List[],
          { fields, people },
          all,
        ),
        focusBack,
      );
    },
    add: (added, onAdded, onFailed, onRefused) => {
      save({
        next: (data) => ({
          ...data,
          people: [
            ...data.people,
            ...added.map(({ id, request }) => adding(id, request)),
          ],
        }),
        save: async () => {
          // People are added together, then planned hires together, each as one change.
          const requests = added.map(({ request }) => request);
          const people = requests.filter((request) => !isHire(request));
          const hires = requests.filter(isHire);
          // Where each sent was among all those asked, so a refusal names the rows asked.
          const placesOf = (sent: readonly RowRequest[]) =>
            sent.map((request) => requests.indexOf(request));
          const none: Saved<Person> & { ids: string[] } = {
            ids: [],
            changeSetId: null,
          };
          const savedPeople =
            people.length === 0
              ? none
              : await createPeople(people.map(personOnly)).catch(
                  refusedAmong(placesOf(people)),
                );
          // The people just added are taken back where the hires aren't, so none is added twice.
          const savedHires =
            hires.length === 0
              ? none
              : await createHires(hires.map(hireRequest)).catch(
                  async (error: unknown) => {
                    // Whatever becomes of taking them back, the failure named is the add's.
                    if (savedPeople.changeSetId !== null) {
                      await Promise.allSettled([
                        undoChange(savedPeople.changeSetId),
                      ]);
                    }
                    return refusedAmong(placesOf(hires))(error);
                  },
                );
          const ids = new Map([
            ...people.map(
              (request, index) => [request, savedPeople.ids.at(index)] as const,
            ),
            ...hires.map(
              (request, index) => [request, savedHires.ids.at(index)] as const,
            ),
          ]);
          onAdded(requests.map((request) => String(ids.get(request))));
          const changeSetId = savedHires.changeSetId ?? savedPeople.changeSetId;
          // Both answers' rows, where every request made answered with them, standing in for the rows
          // shown while they saved; otherwise the table is read again.
          const answered = [
            ...(people.length === 0 ? [] : [savedPeople.rows]),
            ...(hires.length === 0 ? [] : [savedHires.rows]),
          ];
          return answered.every((rows) => rows !== undefined)
            ? {
                changeSetId,
                rows: {
                  changed: answered.flatMap((rows) => rows.changed),
                  gone: [
                    ...added.map(({ id }) => id),
                    ...answered.flatMap((rows) => rows.gone),
                  ],
                },
              }
            : changeSetId;
        },
        failure: `Fathom could not add ${addedNames(added.map(({ request }) => request))}. Try again in a moment.`,
        onFailed,
        onRefused,
        onSaved: undoable,
      });
    },
    update: (person, given, saving) => {
      // From another day, a change of manager is dated from it, against the person's live line.
      // The details panel dates its changes already, which dating again leaves as they are.
      const change =
        from === undefined ? given : changedFrom(given, person.id, from);
      save({
        ...personUpdate(person, change, nameOf(person)),
        onSaved: undoOffered(undoable, saving),
      });
    },
    // Removing someone live is a draft, shown in place; removing someone only drafted to be added
    // discards them, which takes them out of view.
    remove: (person) => {
      save({
        next: (data) => ({
          ...data,
          people: data.people.map((other) =>
            other.id === person.id ? drafted(other) : other,
          ),
        }),
        save: () =>
          isHire(person) ? deleteHire(person.id) : deletePerson(person.id),
        failure: `Fathom could not remove ${nameOf(person)}.`,
        onSaved: undoable,
      });
    },
    resubmit: (person) => {
      save({
        next: (data) => ({
          ...data,
          people: data.people.map((other) =>
            other.id === person.id ? draftSentAgain(other) : other,
          ),
        }),
        save: () =>
          isHire(person)
            ? resubmitHireDraft(person.id)
            : resubmitDraft(person.id),
        failure: `Fathom could not send the draft of ${nameOf(person)} for approval again.`,
        onSaved: undoable,
      });
    },
    discard: (person, draft) => {
      discardAsking(
        askDiscard,
        {
          draft,
          target: {
            kind: isHire(person) ? "planned-hire" : "person",
            id: person.id,
          },
          name: nameOf(person),
        },
        {
          save: (failure, onSaved) => {
            save({
              next: (data) => ({
                ...data,
                people: withRecordChanged(data.people, person.id, (other) =>
                  discardedRecord(other, (records) =>
                    liveAmong(data.people, records),
                  ),
                ),
              }),
              save: () =>
                isHire(person)
                  ? discardHireDraft(person.id)
                  : discardDraft(person.id),
              failure,
              onSaved,
            });
          },
          done,
        },
      );
    },
  };
}
