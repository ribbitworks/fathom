// SPDX-License-Identifier: Apache-2.0

// People, through the server's API, with the drafts of people and their approval, and the features
// People's Record columns link to. Each change returns the change set it was saved in, which
// undoing it names, or null when nothing changed.

import {
  type Field,
  type PersonChange,
  type PersonRequest,
  peopleColumnsSchema,
  mergeRows,
  type Person,
  peopleSchema,
  type RowsTouched,
  savedPeopleSchema,
  savedSchema,
} from "@fathom/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { IdentifiedChoice } from "./identified.ts";
import { linkableRecords } from "./linkable-records.ts";
import { projectPlanQuery } from "./projects.ts";
import { z } from "zod";
import { dayQuery, getJson, sendDeleteFor, sendJsonFor } from "./api.ts";
import type { Saved } from "./saving.ts";

export type PeopleData = z.infer<typeof peopleSchema>;

export const peopleQuery = queryOptions({
  queryKey: ["people"],
  queryFn: () => getJson("/api/people", peopleSchema),
});

// People on another day, under the people's key, or today's with none, keeping what is shown while
// another day's loads.
export const peopleQueryOn = dayQuery("people", "/api/people", peopleSchema);

// People's added columns alone, under the people's key, so whatever reloads the people reloads them.
export const peopleColumnsQuery = queryOptions({
  queryKey: [...peopleQuery.queryKey, "columns"],
  queryFn: () => getJson("/api/people/columns", peopleColumnsSchema),
});

const personPath = (id: string) => `/api/people/${encodeURIComponent(id)}`;

// A save's answer about people, read again in full where it gives no rows.
export const savedPeopleAnswer = savedPeopleSchema.partial({ rows: true });

// Adds people, all saved together, and gives their identifiers, the change set they were saved in
// and the rows they touched.
export async function createPeople(
  people: PersonRequest[],
): Promise<Saved<Person> & { ids: string[] }> {
  return sendJsonFor(
    "POST",
    "/api/people",
    { people },
    savedPeopleAnswer.extend({ ids: z.array(z.string()) }),
  );
}

// Each save but removing someone answers with the rows it touched, as People now shows them.
export async function updatePerson(
  id: string,
  change: PersonChange,
): Promise<Saved<Person>> {
  return sendJsonFor("PATCH", personPath(id), change, savedPeopleAnswer);
}

// Drafts removing a person, or discards the draft of someone only drafted to be added.
export async function deletePerson(id: string): Promise<string | null> {
  return (await sendDeleteFor(personPath(id), savedSchema)).changeSetId;
}

export async function discardDraft(id: string): Promise<Saved<Person>> {
  return sendDeleteFor(`${personPath(id)}/draft`, savedPeopleAnswer);
}

// Sends a rejected draft for approval again, unchanged.
export async function resubmitDraft(id: string): Promise<Saved<Person>> {
  return sendDeleteFor(`${personPath(id)}/draft/rejection`, savedPeopleAnswer);
}

// People's data with the rows a save touched merged in.
export const withSavedPeople = (
  data: PeopleData,
  rows: RowsTouched<Person>,
): PeopleData => ({ ...data, people: mergeRows(data.people, rows) });

const noFeatures: IdentifiedChoice[] = [];

// The features a People Record column may link to, read only while one of the columns given links
// to Features, which the server sends only to a role that sees them.
export function useLinkedFeatures(
  fields: readonly Pick<Field, "linkedTable">[],
): IdentifiedChoice[] {
  const plan = useQuery({
    ...projectPlanQuery,
    enabled: fields.some(({ linkedTable }) => linkedTable === "features"),
  });
  return plan.data === undefined
    ? noFeatures
    : linkableRecords(plan.data.features);
}
