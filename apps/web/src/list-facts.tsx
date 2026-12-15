// SPDX-License-Identifier: Apache-2.0

// The facts and notes a list's panel shows about the list itself.

import type { BuiltInList, List } from "@fathom/shared";
import { FactBox } from "./status-mark.tsx";

// What a list Fathom builds in is for, shown under its choices; the organization's own description
// of it shows under its name, as for any list.
// Fathom filled the list in, so those who may change it are first told it is theirs to change.
export function builtInNote(key: BuiltInList, mayChange: boolean): string {
  const invitation = mayChange
    ? "These can be renamed, added to, or retired.\n"
    : "";
  switch (key) {
    case "hiring-states":
      return `${invitation}Proposed: not yet approved.\nOpen: approved.\nHired: filled, or in People and not left.\nLeft: end date passed.\nKeep at least one of each.`;
    case "positions":
      return `${invitation}Every person and planned hire has one of these positions.\nKeep at least one.`;
    case "proposal-statuses":
      return `${invitation}Every proposal has one of these statuses.\nKeep at least one.`;
    case "feature-statuses":
      return `${invitation}Possible: may come; no feature team needed yet.\nPlanned and In progress: need a feature team.\nDone: finished.\nCancelled: won't be built.\nKeep at least one of each.`;
    case "feature-priorities":
      return `${invitation}How much a feature matters, highest first.\nKeep at least one.`;
    case "feature-sizes":
      return `${invitation}A feature's rough size, before it is estimated, smallest first.\nKeep at least one.`;
    case "feature-risks":
      return `${invitation}How much could go wrong in building a feature, lowest first.\nKeep at least one.`;
  }
}

// The facts about a list: whether Fathom builds it in, so it cannot be retired or removed.
export function ListFacts({ list }: { list: List }) {
  return list.builtIn && <FactBox>Built in</FactBox>;
}
