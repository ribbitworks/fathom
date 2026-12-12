// SPDX-License-Identifier: Apache-2.0

// The reads a page's Record columns name their records from, and its lookups word them from: each
// linked table's own page's read, made only while a column links to the table, or a lookup shows
// one of its columns, and kept in the browser for every page that makes it; and what a page off the
// plan works its team sizes and end dates out with.

import {
  type Field,
  isTeamCalculatedType,
  type LinkedTable,
  linkedTableSchema,
  type ProjectPlan,
  type Show,
} from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { LinkableRecords } from "./added-columns.ts";
import { freshFor } from "./api.ts";
import { effortConversionsQuery, holdsEffort } from "./effort.ts";
import { featureTeamsQuery } from "./feature-teams.ts";
import {
  type LinkedPlan,
  type LinkedReads,
  linkableFrom,
  readsOf,
  tablesLinked,
} from "./linkable-records.ts";
import { listsQuery, liveLists } from "./lists.ts";
import type { LookupTexts } from "./lookup-cells.ts";
import type { LinkedFields } from "./lookup-fields.tsx";
import {
  columnsReadOf,
  fieldsLookedUp,
  type LookupRead,
  type LookupReads,
  lookupReadsOf,
  lookupTextsFrom,
  tablesLookedUp,
} from "./lookup-texts.ts";
import { peopleQuery } from "./people.ts";
import {
  planChoicesQuery,
  projectPlanQuery,
  teamSourcesOf,
} from "./projects.ts";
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

// The reads the columns use: each as the page gives it, otherwise read while a column uses it, with
// the linked tables' added columns where asked for. Unless read, made from what was last read.
function useReadsUsed<Plan extends LinkedPlan>(
  uses: (read: LookupRead) => boolean,
  {
    read = true,
    ...given
  }: Omit<LookupReads, "plan"> & { plan?: Plan | undefined; read?: boolean },
  withColumns: boolean,
): Omit<LookupReads, "plan"> & { plan?: Plan | ProjectPlan | undefined } {
  const columnsGiven = (part: unknown) => (withColumns ? [part] : []);
  // Made while a column uses the read and the page leaves any of its parts out.
  const makes = (lookupRead: LookupRead, ...parts: readonly unknown[]) =>
    read && uses(lookupRead) && parts.includes(undefined);
  const people = useQuery({
    ...peopleQuery,
    enabled: makes(
      "people",
      given.people,
      ...columnsGiven(given.peopleColumns),
    ),
    staleTime: freshFor,
  }).data;
  const lists = useQuery({
    ...listsQuery,
    enabled: makes("lists", given.lists),
    staleTime: freshFor,
  }).data;
  const plan = useQuery({
    ...projectPlanQuery,
    enabled: makes("plan", given.plan),
    staleTime: freshFor,
  }).data;
  const picks = useQuery({
    ...planChoicesQuery,
    enabled: makes("picks", given.picks),
    staleTime: freshFor,
  }).data;
  const schedules = useQuery({
    ...releaseStreamsQuery,
    enabled: makes(
      "streams",
      given.streams,
      ...columnsGiven(given.streamColumns),
    ),
    staleTime: freshFor,
  }).data;
  const teams = useQuery({
    ...featureTeamsQuery,
    enabled: makes("teams", given.teams),
    staleTime: freshFor,
  }).data?.teams;
  const usesPeople = uses("people");
  const usesStreams = uses("streams");
  return {
    people: usesPeople ? (given.people ?? people?.people) : undefined,
    hiresFilled: !usesPeople
      ? undefined
      : given.people === undefined
        ? people?.hiresFilled
        : given.hiresFilled,
    peopleColumns:
      usesPeople && withColumns ? (given.peopleColumns ?? people) : undefined,
    lists: uses("lists") ? (given.lists ?? lists) : undefined,
    plan: uses("plan") ? (given.plan ?? plan) : undefined,
    picks: uses("picks") ? (given.picks ?? picks) : undefined,
    streams: usesStreams ? (given.streams ?? schedules?.streams) : undefined,
    streamColumns:
      usesStreams && withColumns
        ? (given.streamColumns ?? schedules)
        : undefined,
    teams: uses("teams") ? (given.teams ?? teams) : undefined,
  };
}

// The records the columns' tables offer, but for the page's own.
export function useLinkable(
  // Undefined until read.
  fields: readonly Pick<Field, "linkedTable">[] | undefined,
  { own = noneOwn, ...given }: PageReads = {},
): LinkableRecords {
  const tables = tablesLinked(fields ?? []).filter(
    (table) => !own.includes(table),
  );
  const { people, hiresFilled, lists, plan, streams, teams } = useReadsUsed(
    (lookupRead) =>
      tables.some((table) =>
        readsOf(table).some((linkedRead) => linkedRead === lookupRead),
      ),
    given,
    false,
  );
  // The tables as one value, so the records are made again only when the reads they use change.
  const tablesKey = tables.join();
  const listsShown = useMemo(
    () => (lists === undefined ? undefined : liveLists(lists)),
    [lists],
  );
  const day = today();
  return useMemo(
    () =>
      linkableFrom(
        linkedTableSchema.options.filter((table) =>
          tablesKey.split(",").includes(table),
        ),
        { people, hiresFilled, lists: listsShown, plan, streams, teams },
        day,
      ),
    [tablesKey, people, hiresFilled, listsShown, plan, streams, teams, day],
  );
}

// The words the columns' lookups show, from what the page gives, and otherwise read. Unless read,
// they are made from what was last read.
export function useLookupTexts(
  // Undefined until read.
  fields:
    readonly Pick<Field, "type" | "linkedTable" | "lookupShows">[] | undefined,
  show: Show,
  given: LookupReads & { read?: boolean } = {},
): LookupTexts {
  const tables = tablesLookedUp(fields ?? []);
  const uses = (lookupRead: LookupRead) =>
    (fields ?? []).some(
      ({ type, linkedTable, lookupShows }) =>
        type === "lookup" &&
        linkedTable != null &&
        lookupReadsOf(linkedTable, lookupShows).includes(lookupRead),
    );
  const {
    people,
    hiresFilled,
    peopleColumns,
    lists,
    plan,
    picks,
    streams,
    streamColumns,
    teams,
  } = useReadsUsed(uses, given, true);
  // The plan's own Effort columns are worded in the unit chosen, as are those added.
  const conversions =
    useQuery({
      ...effortConversionsQuery,
      enabled:
        given.read !== false &&
        given.conversions === undefined &&
        (uses("plan") ||
          holdsEffort(
            fieldsLookedUp(tables, { peopleColumns, plan, streamColumns }),
          )),
      staleTime: freshFor,
    }).data ?? undefined;
  const conversionsShown = given.conversions ?? conversions;
  const day = today();
  return useMemo(
    () =>
      lookupTextsFrom(
        {
          people,
          hiresFilled,
          peopleColumns,
          lists,
          plan,
          picks,
          streams,
          streamColumns,
          teams,
          conversions: conversionsShown,
        },
        show,
        day,
      ),
    [
      people,
      hiresFilled,
      peopleColumns,
      lists,
      plan,
      picks,
      streams,
      streamColumns,
      teams,
      conversionsShown,
      show,
      day,
    ],
  );
}

// The columns added to the tables given, each table's read once and kept, as a lookup's dialog reads
// them; none until read.
export function useFieldsOf(tables: readonly LinkedTable[]): readonly Field[] {
  const reads = new Set(tables.map(columnsReadOf));
  const people = useQuery({
    ...peopleQuery,
    enabled: reads.has("people"),
    staleTime: freshFor,
  }).data;
  const plan = useQuery({
    ...projectPlanQuery,
    enabled: reads.has("plan"),
    staleTime: freshFor,
  }).data;
  const streams = useQuery({
    ...releaseStreamsQuery,
    enabled: reads.has("streams"),
    staleTime: freshFor,
  }).data;
  return tables.length === 0
    ? []
    : fieldsLookedUp(tables, {
        peopleColumns: people,
        plan,
        streamColumns: streams,
      });
}

// The columns added to the table a lookup follows, read only while one is being set up.
export function useLinkedFields(table: LinkedTable | undefined): LinkedFields {
  const fields = useFieldsOf(table === undefined ? [] : [table]);
  return (asked) => (asked === table ? fields : []);
}

// What a page off the plan works its team sizes and end dates out with, read only while it has one:
// the planning settings, which the plan's choices carry only to a reader who sees them, and the
// schedules. None without them, so those columns aren't shown, as on the plan's tables.
export function useTeamSources(
  fields: readonly Pick<Field, "type">[] | undefined,
): { team: ReturnType<typeof teamSourcesOf>; loading: boolean } {
  const needed =
    fields?.some(({ type }) => isTeamCalculatedType(type)) === true;
  const choices = useQuery({
    ...planChoicesQuery,
    enabled: needed,
    staleTime: freshFor,
  });
  const streams = useQuery({
    ...releaseStreamsQuery,
    enabled: needed,
    staleTime: freshFor,
  });
  const settings = choices.data?.teamSize;
  const shown = streams.data?.streams;
  const team = useMemo(
    () =>
      teamSourcesOf({
        ...(settings !== undefined && { teamSize: settings }),
        ...(shown !== undefined && { streams: shown }),
      }),
    [settings, shown],
  );
  return {
    team,
    loading: needed && (choices.isPending || streams.isPending),
  };
}
