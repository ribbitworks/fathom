// SPDX-License-Identifier: Apache-2.0

// Grouping a table's rows by the choices a column holds.

import type { Column, GridRecord, RowGrouping } from "./record-table.ts";
import { type GroupsHold, rankOfNone, type RowGroup } from "./row-groups.ts";
import { emptiedWords } from "./draft-marks.ts";
import type { Choice } from "@fathom/shared";

export const holdsChoices = <Rec extends GridRecord, Change>(
  column: Column<Rec, Change>,
) => column.kind === "choice";

export function byChoice<Rec extends GridRecord, Change>(
  column: Column<Rec, Change>,
  {
    headingOf = ({ label }) => label,
    holds = "list",
  }: { headingOf?: (choice: Choice) => string; holds?: GroupsHold } = {},
): RowGrouping<Rec> {
  return byChoices({
    key: column.key,
    label: column.label,
    ...(column.emptyLabel === undefined
      ? {}
      : { emptyLabel: column.emptyLabel }),
    holds,
    choices: column.choices.map((choice) => ({
      id: choice.id,
      label: headingOf(choice),
      ...(column.choiceFilledIn?.(choice.id) === true
        ? { filledIn: true }
        : {}),
    })),
    chosenIn: (record) => column.value(record) as string[],
    ...(column.choiceColour === undefined
      ? {}
      : { colourOf: column.choiceColour }),
  });
}

// A heading per choice a row holds, in the choices' order, then one for none.
export function byChoices<Rec>({
  key,
  label,
  emptyLabel,
  holds,
  choices,
  chosenIn,
  colourOf,
}: {
  key: string;
  label: string;
  emptyLabel?: string;
  holds: GroupsHold;
  choices: readonly { id: string; label: string; filledIn?: boolean }[];
  chosenIn: (record: Rec) => readonly string[];
  colourOf?: (id: string) => RowGroup["colour"];
}): RowGrouping<Rec> {
  const none: RowGroup = {
    key: "no-choice",
    label: emptiedWords(label, emptyLabel),
    rank: rankOfNone,
  };
  return {
    key,
    label,
    holds,
    of: (record) => {
      const chosen = new Set(chosenIn(record));
      const [first = none, ...rest] = choices.flatMap((choice, rank) =>
        chosen.has(choice.id)
          ? [
              {
                key: choice.id,
                label: choice.label,
                choice: choice.id,
                rank,
                ...(choice.filledIn === true ? { filledIn: true } : {}),
                ...(colourOf === undefined
                  ? {}
                  : { colour: colourOf(choice.id) }),
              },
            ]
          : [],
      );
      return [first, ...rest];
    },
  };
}
