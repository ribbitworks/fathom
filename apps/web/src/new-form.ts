// SPDX-License-Identifier: Apache-2.0

// The state of a page's New form and of the record it adds.

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { addedAs } from "./details-focus.ts";
import { pendingId } from "./grid-drafts.ts";

type Refused = readonly { column: string; message: string }[];

type Adding = {
  place: string;
  pending: string;
  saved?: string | undefined;
  // What the address opened when Add was chosen: once it opens anything else, the add is left.
  openedAt: string | undefined;
};

// Opens a record once, as its address is first known.
export function useOpenOnce(
  address: string | undefined,
  onOpen: ((address: string) => void) | undefined,
): void {
  const asked = useRef<string>(undefined);
  const open = useEffectEvent((known: string) => {
    onOpen?.(known);
  });
  useEffect(() => {
    if (address === undefined) {
      asked.current = undefined;
      return;
    }
    // React runs an effect twice in development.
    if (asked.current === address) return;
    asked.current = address;
    open(address);
  }, [address]);
}

export function useNewForm<Form extends { refused?: Refused | undefined }>({
  place,
  opened,
  addressOf,
  onOpen,
  newId = pendingId,
}: {
  // Where the record is added, such as a page's tab or day; showing another place leaves the add.
  place: string;
  opened: string | undefined;
  // The address's value for the saved record, once the page's records hold it.
  addressOf: (saved: string) => string | undefined;
  onOpen: ((address: string) => void) | undefined;
  newId?: () => string;
}) {
  const [form, setForm] = useState<Form>();
  // Each New starts a form afresh, with none of a discarded one's fields.
  const [forms, setForms] = useState(0);
  const [adding, setAdding] = useState<Adding>();
  const address =
    adding?.saved === undefined ? undefined : addressOf(adding.saved);
  if (
    adding !== undefined &&
    (adding.place !== place ||
      (opened !== adding.openedAt && opened !== address) ||
      (address !== undefined && opened === address))
  ) {
    setAdding(undefined);
  }
  const shownPending = useRef<string>(undefined);
  useLayoutEffect(() => {
    shownPending.current = adding?.pending;
    return () => {
      shownPending.current = undefined;
    };
  }, [adding?.pending]);
  useOpenOnce(address, onOpen);
  // Whether a refused add's form opened again, to take the refusal of a value under its field.
  const reopened = useRef(false);
  return {
    form,
    key: forms,
    // The record whose details show: the draft row's while it saves, then the saved record's.
    shown:
      adding === undefined
        ? undefined
        : address === undefined
          ? adding.pending
          : adding.saved,
    start: (first: Form) => {
      setAdding(undefined);
      setForms((count) => count + 1);
      setForm(first);
    },
    update: (change: (current: Form) => Form) => {
      setForm((current) => current && change(current));
    },
    close: () => {
      setForm(undefined);
    },
    // Lets the record being added go, as another is shown.
    leave: () => {
      setAdding(undefined);
    },
    // Closes the form and shows the record's details, giving the ID its draft row takes and what to
    // do with the server's answer: a failure opens the form again while the details still show.
    add: (entered: Form) => {
      const pending = newId();
      setForm(undefined);
      setAdding({ place, pending, openedAt: opened });
      return {
        id: pending,
        onSaved: ([saved]: readonly (string | undefined)[]) => {
          if (saved !== undefined) addedAs(pending, saved);
          setAdding((current) =>
            current?.pending === pending ? { ...current, saved } : current,
          );
        },
        onFailed: () => {
          reopened.current = shownPending.current === pending;
          setAdding(undefined);
          if (reopened.current) {
            setForm({ ...entered, refused: undefined });
          }
        },
      };
    },
    // Names a refusal of a value that came once the form had closed in the form opened again, saying
    // whether it did.
    refusedClosed: (found: Refused) => {
      const named = reopened.current;
      reopened.current = false;
      if (named) {
        setForm((current) => current && { ...current, refused: found });
      }
      return named;
    },
  };
}
