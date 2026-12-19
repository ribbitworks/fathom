// SPDX-License-Identifier: Apache-2.0

// The work not yet saved that leaving for another page or tab asks about first, such as a note being
// written or a half-filled new row.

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
  const tab = "tab" in search ? search.tab : undefined;
  return `${pathname} ${typeof tab === "string" ? tab : ""}`;
};

const firstHeld = (work: Register["work"]) =>
  [...work].find(({ current }) => current.question !== undefined)?.current
    .question;

// The router is asked to wait only while something is held, as waiting slows every change of
// address.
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
  const waiting = useRef<() => void>(undefined);
  useBlocker({
    disabled: !held,
    shouldBlockFn: async ({ current, next }) => {
      if (placeOf(current) === placeOf(next)) return false;
      const origin = focusOrigin();
      // A page that asked itself before leaving, as Projects' tabs do, has given its work up just
      // now, which the register hears once React has drawn it.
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
            const held = [...register.work]
              .map(({ current }) => current)
              .filter((work) => work.question !== undefined);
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
  useEffect(() => {
    latest.current = work;
  });
  const holds = work.question !== undefined;
  useEffect(() => {
    register.changed();
  }, [register, holds]);
  useEffect(() => {
    register.work.add(latest);
    register.changed();
    return () => {
      register.work.delete(latest);
      register.changed();
    };
  }, [register]);
}
