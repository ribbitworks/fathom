// SPDX-License-Identifier: Apache-2.0

// The day the People page shows: the people read on it, the count naming it, and what may be
// changed from it.

import type { Person } from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { formatDay } from "./day-formats.ts";
import { HiddenCount } from "./hidden-rows-shown.tsx";
import { peopleQueryOn } from "./people.ts";
import { changesFromDay, changingOnDay } from "./people-live.ts";
import type { PeoplePageProps } from "./people-page-props.ts";
import { isHire, peopleFirst } from "./people-rows.ts";
import { useTodaysPeople } from "./person-editing.tsx";
import { today } from "./today.ts";

// A day kept on one line where a long count wraps.
const wholeDay = (day: string) => day.replaceAll(" ", "\u00a0");

export function usePeopleDay({
  day,
  dates,
  canEdit,
  open,
}: {
  // The day asked for, today while undefined.
  day: string | undefined;
  dates: PeoplePageProps["dates"];
  canEdit: boolean;
  open: string | undefined;
}) {
  // Today as the page opened, which People shows until another day is chosen.
  const [opened] = useState(today);
  const query = useQuery(peopleQueryOn(day));
  // The day the people shown are as of, today while undefined, which stays the last one loaded while
  // another day's loads, so the rows, their count and what may be changed on them all agree.
  const [shownDay, setShownDay] = useState(day);
  if (
    query.data !== undefined &&
    !query.isPlaceholderData &&
    shownDay !== day
  ) {
    setShownDay(day);
  }
  const hiddenRows = query.data?.hiddenRows;
  // The rows hidden from the role are people, so they are said after the count of people. Given
  // the rows shown, it counts those shown of all.
  const countOn = useCallback(
    (rows: readonly Person[], shown?: readonly Person[]) => {
      const counted = peopleFirst(
        isHire,
        rows,
        hiddenRows !== undefined,
        shown,
      );
      return (
        <>
          {counted.people}
          <HiddenCount hidden={hiddenRows} />
          {counted.rest} on {wholeDay(formatDay(shownDay ?? opened))}
        </>
      );
    },
    [shownDay, opened, hiddenRows],
  );
  // Changes to rows, columns, and anything undated are made on today.
  const changesRows = canEdit && shownDay === undefined;
  // Not while another day's people stay on screen as the day's load, since a change is dated
  // against the people shown.
  const changesFrom =
    shownDay !== undefined &&
    canEdit &&
    dates?.changes === true &&
    !query.isPlaceholderData
      ? shownDay
      : undefined;
  const todays = useTodaysPeople({
    day: shownDay,
    changesFrom,
    people: query.data?.people,
    open,
  });
  // Kept the same while the same columns change, though the route gives them anew each drawing.
  const changingKey =
    dates?.changing === undefined
      ? undefined
      : changingOnDay(
          dates.changing,
          dates.changesValues === true,
          query.data?.fields ?? [],
        ).join(" ");
  const changing = useMemo(
    () =>
      changingKey === undefined
        ? undefined
        : changingKey.split(" ").filter((key) => key !== ""),
    [changingKey],
  );
  const from = useMemo(
    () =>
      changesFromDay(
        changesFrom,
        todays.data?.people,
        query.data?.people,
        changing,
      ),
    [changesFrom, todays.data, query.data, changing],
  );
  return {
    query,
    shownDay,
    opened,
    countOn,
    changesRows,
    changesFrom,
    todays,
    changing,
    from,
  };
}
