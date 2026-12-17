// SPDX-License-Identifier: Apache-2.0

// Where focus goes as a record's details open: on the record's name, or on one of its values when
// opened at it, as a Files cell opens them at its files; and back where they were opened from as
// they close.

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  focusInViewSoon,
  focusSoon,
  labelledRowInViewSoon,
  trapFocusesFirst,
  trapsFirst,
} from "./focus.ts";
import { focusRecordCell } from "./grid-row.tsx";
import { valueStore } from "./value-store.ts";

interface Asked {
  recordId: string;
  // The element focus goes to, once drawn, or else the details' title; or the label of the row to
  // bring into view, where focus stays where it is.
  id?: string | undefined;
  keepsFocus: boolean;
}

const asked = valueStore<Asked | undefined>((kept, next) => kept === next);

const pressed = ["pointerdown", "keydown"] as const;

// Asks for focus on an element of a record's details as they next open, or now, while they are
// open. A press before they open is the person moving on, as when leaving a form is refused, so the
// request goes, and never moves focus on a later opening.
export const focusOnOpening = (recordId: string, id?: string): void => {
  ask({ recordId, id, keepsFocus: false });
};

// Leaves focus where it is as a record's details next open, or while they are open, bringing the row
// a label names, if any, into view.
export const showOnOpening = (recordId: string, labelId?: string): void => {
  ask({ recordId, id: labelId, keepsFocus: true });
};

// What is asked for now, to ask for again once a question that stands in the way is answered, since
// answering it is a press too.
export const askedAgain = (): (() => void) => {
  const request = asked.get();
  return () => {
    if (request !== undefined) ask(request);
  };
};

function ask(request: Asked): void {
  asked.set(request);
  const movedOn = () => {
    for (const kind of pressed) {
      document.removeEventListener(kind, movedOn, { capture: true });
    }
    if (asked.get() === request) asked.set(undefined);
  };
  for (const kind of pressed) {
    document.addEventListener(kind, movedOn, { capture: true });
  }
}

// What is asked for of a record's details, if anything, which is then no longer asked for.
function takeAsked(recordId: string): Asked | undefined {
  const wanted = asked.get();
  if (wanted?.recordId !== recordId) return undefined;
  asked.set(undefined);
  return wanted;
}

const markedAsked = "data-asked-focus";

// The record whose details open next without taking focus.
let unfocused: string | undefined;

// Leaves focus where it is as a record's details open, such as once a record added is saved while
// the person is elsewhere on the page.
export function opensUnfocused(recordId: string): void {
  unfocused = recordId;
}

// Puts focus on the element asked for as a record's details open, or are asked again while open,
// else on its title as each record opens. A record being added that is then saved is still the
// same record, so its saving moves nothing.
export function useDetailsFocus(recordId: string, titleId: string) {
  const wanted = useSyncExternalStore(asked.subscribe, asked.get);
  const opened = useRef<string>(undefined);
  useLayoutEffect(() => {
    const request = takeAsked(recordId);
    const shown = `${recordId} ${titleId}`;
    if (request?.keepsFocus === true) {
      if (request.id !== undefined) labelledRowInViewSoon(request.id);
    } else if (request !== undefined) {
      const at = request.id ?? titleId;
      for (const marked of document.querySelectorAll(`[${markedAsked}]`)) {
        marked.removeAttribute(trapsFirst);
        marked.removeAttribute(markedAsked);
      }
      const element = document.getElementById(at);
      trapFocusesFirst(element);
      element?.setAttribute(markedAsked, "");
      focusInViewSoon([at, titleId]);
    } else if (
      opened.current !== shown &&
      !replaces(opened.current, recordId, titleId) &&
      unfocused !== recordId
    ) {
      focusSoon(titleId);
    }
    unfocused = undefined;
    opened.current = shown;
  }, [recordId, titleId, wanted]);
}

// The draft row the record added last stood in for while it saved.
let added: { pending: string; saved: string } | undefined;

export function addedAs(pending: string, saved: string): void {
  added = { pending, saved };
}

// Whether the record shown is the one added last, replacing the draft row shown before it.
const replaces = (
  before: string | undefined,
  recordId: string,
  titleId: string,
) =>
  added !== undefined &&
  added.saved === recordId &&
  before === `${added.pending} ${titleId}`;

// The cell a record's details were opened from, other than its name, as a Files cell opens them.
let openedFrom: { recordId: string; columnKey: string } | undefined;

export function openedFromCell(recordId: string, columnKey: string): void {
  openedFrom = { recordId, columnKey };
}

// Puts focus back where a record's details were opened from as they close: the cell that opened
// them, else the record's name.
export function focusWhereOpened(recordId: string, nameColumn: string): void {
  const columnKey =
    openedFrom?.recordId === recordId ? openedFrom.columnKey : nameColumn;
  openedFrom = undefined;
  focusRecordCell(recordId, columnKey);
}
