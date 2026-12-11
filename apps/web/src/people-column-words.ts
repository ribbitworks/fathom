// SPDX-License-Identifier: Apache-2.0

// People's added columns' values, held apart from a person, in words, for a person's timeline beside
// People and the Org chart, and for the changes Next change names.

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type HeldWords, heldWords } from "./coming-values.tsx";
import { useEffortConversions } from "./effort.ts";
import { useLinkable } from "./linkable-reads.ts";
import { listsQuery } from "./lists.ts";
import type { PeopleData } from "./people.ts";
import { columnsFor } from "./people-grid.tsx";

// The columns are built once a change asks for them, again only once the people or lists change.
export function usePeopleColumnWords(data: PeopleData | undefined): HeldWords {
  const lists = useQuery(listsQuery);
  const linked = useLinkable(data?.fields, {
    people: data?.people,
    hiresFilled: data?.hiresFilled,
    own: ["people"],
  });
  const effort = useEffortConversions(data?.fields);
  const fields = data?.fields;
  const people = data?.people;
  return useMemo(
    () =>
      heldWords(() =>
        fields === undefined || people === undefined || lists.data === undefined
          ? []
          : columnsFor(fields, lists.data, [], true, people, {
              linked,
              effortConversions: effort.conversions,
            }),
      ),
    [fields, people, lists.data, linked, effort.conversions],
  );
}
