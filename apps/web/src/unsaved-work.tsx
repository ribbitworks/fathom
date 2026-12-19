// SPDX-License-Identifier: Apache-2.0

// What on the page holds work not yet saved, such as a note being written or a half-filled new row,
// so that leaving for another page or tab asks first, and closing the browser warns.

import { useBlocker } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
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
  // Told whenever what is held may have changed.
  changed: () => void;
}

const UnsavedWorkContext = createContext<Register>({
  work: new Set(),
  changed: () => undefined,
});

// The place an address shows: its page, and the page's tab, as a record's details open in place.
export const placeOf = ({
  pathname,
  search,
}: {
  pathname: string;
  search: object;
}) => {
  const { tab } = search as { tab?: unknown };
  return `${pathname} ${typeof tab === "string" ? tab : ""}`;
};

// The question about the first work held, or none.
const firstHeld = (work: Register["work"]) =>
  [...work].find(({ current }) => current.question !== undefined)?.current
    .question;

// Asks about the work held before the page or its tab is left, Discard giving all of it up. The
// router is asked to wait only while something is held, as waiting slows every change of address.
export function UnsavedWorkProvider({ children }: { children: ReactNode }) {
  const [held, setHeld] = useState(false);
  const [register] = useState<Register>(() => {
    const work: Register["work"] = new Set();
    return {
      work,
      changed: () => {
        setHeld(firstHeld(work) !== undefined);
      },
    };
  });
  const question = useDiscardQuestion();
  useBlocker({
    disabled: !held,
    shouldBlockFn: ({ current, next }) => {
      const asked = firstHeld(register.work);
      if (placeOf(current) === placeOf(next) || asked === undefined)
        return false;
      const origin = focusOrigin();
      return new Promise<boolean>((resolve) => {
        question.ask(
          asked,
          () => {
            for (const { current: work } of register.work) work.discard();
            resolve(false);
          },
          () => {
            focusFoundSoon(origin, tableCellOrHeading);
            resolve(true);
          },
        );
      });
    },
    enableBeforeUnload: held,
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
  useEffect(() => {
    latest.current = work;
    register.changed();
  });
  useEffect(() => {
    register.work.add(latest);
    register.changed();
    return () => {
      register.work.delete(latest);
      register.changed();
    };
  }, [register]);
}
