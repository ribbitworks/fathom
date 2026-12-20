// SPDX-License-Identifier: Apache-2.0

// The work not yet saved that leaving for another page or tab asks about first, such as a note being
// written or a half-filled new row.

import { useBlocker } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useDiscardQuestion } from "./discard-question.tsx";
import { focusFoundSoon, focusOrigin } from "./focus.ts";
import { tableCellOrHeading } from "./grid-row.tsx";

export interface UnsavedWork {
  // What to ask before giving it up, while it holds anything.
  question: { title: string; keep: string } | undefined;
  discard: () => void;
}

interface Register {
  work: Set<{ current: UnsavedWork }>;
}

const UnsavedWorkContext = createContext<Register>({ work: new Set() });

// The place an address shows: its page, and the page's tab, as a record's details open in place.
export const placeOf = ({
  pathname,
  search,
}: {
  pathname: string;
  search: object;
}) => {
  const tab = "tab" in search ? search.tab : undefined;
  return `${pathname} ${typeof tab === "string" ? tab : ""}`;
};

const heldIn = (work: Register["work"]) =>
  [...work]
    .map(({ current }) => current)
    .filter((held) => held.question !== undefined);

const firstHeld = (work: Register["work"]) => heldIn(work)[0]?.question;

const focusedField = (): HTMLElement | undefined => {
  const focused = document.activeElement;
  return focused instanceof HTMLElement &&
    focused.matches("input, textarea, [contenteditable='true']")
    ? focused
    : undefined;
};

// Asked as the address changes, since what is held is read then, not as the page is drawn: a field
// may give its value only as leaving takes focus from it, and starting a message draws nothing.
export function UnsavedWorkProvider({ children }: { children: ReactNode }) {
  const [register] = useState<Register>(() => ({ work: new Set() }));
  const question = useDiscardQuestion();
  const waiting = useRef<() => void>(undefined);
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (placeOf(current) === placeOf(next)) return false;
      const field = focusedField();
      // Nothing held goes on at once, since waiting slows every change of address.
      if (field === undefined && firstHeld(register.work) === undefined)
        return false;
      const origin = focusOrigin();
      // A field gives its value as it loses focus, as a click on a link takes it; Back leaves it.
      field?.blur();
      // A field's value given as it blurred, and work a page gave up after asking itself, as a
      // private page's note does, reach the register once React has drawn them.
      await new Promise((drawn) => setTimeout(drawn));
      const asked = firstHeld(register.work);
      if (asked === undefined) return false;
      // A second leaving, such as Back pressed again, takes the place of the one still asked about.
      waiting.current?.();
      return new Promise<boolean>((resolve) => {
        const stay = () => {
          resolve(true);
        };
        waiting.current = stay;
        question.ask(
          asked,
          () => {
            const held = heldIn(register.work);
            resolve(false);
            // Once the new address is in place, so what a discard does to the address, such as
            // closing a note, can't land before it.
            setTimeout(() => {
              for (const work of held) work.discard();
            });
          },
          () => {
            focusFoundSoon(origin, tableCellOrHeading);
            stay();
          },
        );
      });
    },
    enableBeforeUnload: false,
  });
  return (
    <UnsavedWorkContext value={register}>
      {children}
      {question.dialog}
    </UnsavedWorkContext>
  );
}

// Holds work in the page's register while mounted.
export function useUnsavedWork(work: UnsavedWork) {
  const register = useContext(UnsavedWorkContext);
  const latest = useRef(work);
  // Before the browser goes on to the next event, so a value given as a field loses focus is held
  // by the time a click leaves.
  useLayoutEffect(() => {
    latest.current = work;
  });
  useEffect(() => {
    register.work.add(latest);
    return () => {
      register.work.delete(latest);
    };
  }, [register]);
}
