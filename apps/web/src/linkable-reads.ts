// SPDX-License-Identifier: Apache-2.0

// The reads a page's Record columns name their records from: each linked table's own page's read,
// made only while a column links to the table, and kept in the browser for every page that makes it.

import {
  type Field,
  type LinkedTable,
  linkedTableSchema,
} from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { LinkableRecords } from "./added-columns.ts";
import { freshFor } from "./api.ts";
import { featureTeamsQuery } from "./feature-teams.ts";
import {
  type LinkedRead,
  type LinkedReads,
  linkableFrom,
  readsOf,
  tablesLinked,
} from "./linkable-records.ts";
import { listsQuery, liveLists } from "./lists.ts";
import { peopleQuery } from "./people.ts";
import { projectPlanQuery } from "./projects.ts";
import { releaseStreamsQuery } from "./releases.ts";
import { today } from "./today.ts";

// What a page gives of its own: the reads it has made already, and the tables whose records it
// offers itself, such as People's own people, which are neither read nor made here. Unless read,
// the records are made from what was last read.
export type PageReads = Pick<
  LinkedReads,
  "people" | "hiresFilled" | "plan" | "streams"
> & { own?: readonly LinkedTable[]; read?: boolean };
const noneOwn: readonly LinkedTable[] = [];

// The records the columns' tables offer, but for the page's own.
export function useLinkable(
  // Undefined until read.
  fields: readonly Pick<Field, "linkedTable">[] | undefined,
  { own = noneOwn, read = true, ...given }: PageReads = {},
): LinkableRecords {
  const tables = tablesLinked(fields ?? []).filter(
    (table) => !own.includes(table),
  );
  const givenReads: Partial<Record<LinkedRead, unknown>> = given;
  const uses = (linkedRead: LinkedRead) =>
    tables.some((table) => readsOf(table).includes(linkedRead));
  const needs = (linkedRead: LinkedRead) =>
    read &&
    // The read is always one of the fixed reads.
    // eslint-disable-next-line security/detect-object-injection
    givenReads[linkedRead] === undefined &&
    uses(linkedRead);
  const people = useQuery({
    ...peopleQuery,
    enabled: needs("people"),
    staleTime: freshFor,
  }).data;
  const lists = useQuery({
    ...listsQuery,
    enabled: needs("lists"),
    staleTime: freshFor,
  }).data;
  const plan = useQuery({
    ...projectPlanQuery,
    enabled: needs("plan"),
    staleTime: freshFor,
  }).data;
  const streams = useQuery({
    ...releaseStreamsQuery,
    enabled: needs("streams"),
    staleTime: freshFor,
  }).data?.streams;
  const teams = useQuery({
    ...featureTeamsQuery,
    enabled: needs("teams"),
    staleTime: freshFor,
  }).data?.teams;
  // The tables as one value, and only the reads they use, so the records are made again only when
  // those change.
  const tablesKey = tables.join();
  const peopleShown = uses("people")
    ? (given.people ?? people?.people)
    : undefined;
  const hiresFilled = !uses("people")
    ? undefined
    : given.people === undefined
      ? people?.hiresFilled
      : given.hiresFilled;
  const listsRead = uses("lists") ? lists : undefined;
  const listsShown = useMemo(
    () => (listsRead === undefined ? undefined : liveLists(listsRead)),
    [listsRead],
  );
  const planShown = uses("plan") ? (given.plan ?? plan) : undefined;
  const streamsShown = uses("streams") ? (given.streams ?? streams) : undefined;
  const teamsShown = uses("teams") ? teams : undefined;
  const day = today();
  return useMemo(
    () =>
      linkableFrom(
        linkedTableSchema.options.filter((table) =>
          tablesKey.split(",").includes(table),
        ),
        {
          people: peopleShown,
          hiresFilled,
          lists: listsShown,
          plan: planShown,
          streams: streamsShown,
          teams: teamsShown,
        },
        day,
      ),
    [
      tablesKey,
      peopleShown,
      hiresFilled,
      listsShown,
      planShown,
      streamsShown,
      teamsShown,
      day,
    ],
  );
}
