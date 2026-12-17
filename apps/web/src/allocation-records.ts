// SPDX-License-Identifier: Apache-2.0

// The rows of Capacity's Allocations as grouped, each with its marks, such as being over.

import type { LoadMark } from "@fathom/shared";
import { useMemo } from "react";
import { marksFrom } from "./allocation-months.tsx";
import {
  allocationMonthRecords,
  type AllocationRow,
} from "./allocation-rows.ts";

type Given = Parameters<typeof allocationMonthRecords>[0];

export function useAllocationRecords({
  sources,
  grouping,
  byWork,
  currentMonth,
  show,
}: Pick<Given, "grouping" | "show"> & {
  sources: Omit<Given, "grouping" | "show"> | undefined;
  byWork: boolean;
  currentMonth: string;
}) {
  // Everyone's whole rows, kept as the grouping changes between none and by work, since grouping by
  // work takes each row's marks from them.
  const wholeNeeded = grouping === undefined || byWork;
  const wholeRecords = useMemo(
    () =>
      sources === undefined || !wholeNeeded
        ? undefined
        : allocationMonthRecords({
            ...sources,
            grouping: undefined,
            show: show,
          }),
    [sources, show, wholeNeeded],
  );
  const records = useMemo(
    () =>
      // Only a table drawn from the sources offers a grouping.
      grouping === undefined || sources === undefined
        ? (wholeRecords ?? [])
        : allocationMonthRecords({ ...sources, grouping, show: show }),
    [sources, grouping, show, wholeRecords],
  );
  // Each whole row's marks, worked out once for both choices, and kept as the grouping changes
  // between none and by work.
  const wholeMarks = useMemo(
    () =>
      sources === undefined || wholeRecords === undefined
        ? undefined
        : new Map(
            wholeRecords.map((row) => [
              row,
              marksFrom(row, sources.teamMonths.months, currentMonth, show),
            ]),
          ),
    [sources, wholeRecords, currentMonth, show],
  );
  // Each row's marks, kept while the view changes otherwise. A row for one feature holds part of
  // someone's month, so it takes the marks of their whole row.
  const marks = useMemo(() => {
    if (sources === undefined || grouping === undefined)
      return wholeMarks ?? new Map<AllocationRow, ReadonlySet<LoadMark>>();
    if (byWork && wholeRecords !== undefined && wholeMarks !== undefined) {
      const ofPerson = new Map(
        wholeRecords.map((row) => [row.personId, wholeMarks.get(row)]),
      );
      return new Map(
        records.map((row) => [
          row,
          // Everyone with a row has a whole row too.
          ofPerson.get(row.personId) as ReadonlySet<LoadMark>,
        ]),
      );
    }
    return new Map(
      records.map((row) => [
        row,
        marksFrom(row, sources.teamMonths.months, currentMonth, show),
      ]),
    );
  }, [
    sources,
    records,
    grouping,
    byWork,
    wholeRecords,
    wholeMarks,
    currentMonth,
    show,
  ]);
  return { records, marks };
}
