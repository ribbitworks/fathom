// SPDX-License-Identifier: Apache-2.0

// Why the user's own private changes can't be submitted yet, while another account's waiting draft
// holds them, for the controls that submit them and the marks on their rows.

import type { DraftsAsked } from "@fathom/shared";
import { createContext, useContext } from "react";

export interface Held {
  // Why Submit of what is asked for is turned off, given what it asks for.
  reasonOf: (asked: DraftsAsked) => string | undefined;
  // Why each change waits, by key.
  reasons: ReadonlyMap<string, { reason: string; submittedAt: string }>;
}

// None where the user makes no drafts.
export const HeldContext = createContext<Held | undefined>(undefined);

// The key of the user's own private change in the row being drawn, if it has one.
export const HeldKey = createContext<string | undefined>(undefined);

export const useHeldReason = () => useContext(HeldContext)?.reasonOf;

// Why the private change in the row being drawn can't be submitted yet, which its marks' tips add.
export function useHeldTip(): string | undefined {
  const key = useContext(HeldKey);
  const held = useContext(HeldContext);
  return key === undefined ? undefined : held?.reasons.get(key)?.reason;
}
