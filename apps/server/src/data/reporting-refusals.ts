// SPDX-License-Identifier: Apache-2.0

// Refusals of changes that would leave reporting lines wrong: unmarking or removing someone people
// report to, and a team name another team has. Part of the data access layer.

import {
  inChunks,
  people,
  type Reader,
  reportingLines,
  teams,
} from "@fathom/db";
import { inForceOrLater } from "@fathom/shared";
import { and, inArray, notInArray, sql } from "drizzle-orm";
import { ConflictError } from "../errors.ts";
import { draftedPersonValues, rowsTaken } from "./drafted-values.ts";
import { seenByEither } from "./drafts.ts";
import { readLines, reassignReports } from "./reporting.ts";

// Refuses clearing the Has reports mark of people anyone still employed reports to, by a line in
// force or yet to start. When drafting, published drafts naming them as a manager, and the
// editor's own private changes, count too; on approval, each drafted line is checked against its manager when it is approved instead.
export async function refuseUnmarkingManagers(
  reader: Reader,
  ids: readonly string[],
  today: string,
  { drafted, editor }: { drafted: boolean; editor: string | undefined },
): Promise<void> {
  for (const chunk of inChunks([...ids])) {
    const named = await reader
      .select({ personId: reportingLines.personId })
      .from(reportingLines)
      .where(inArray(reportingLines.managerId, chunk));
    const reports = [...new Set(named.map(({ personId }) => personId))];
    const lines = await readLines(reader, reports);
    const employed = new Set<string>();
    for (const part of inChunks(reports)) {
      for (const { id } of await reader
        .select({ id: people.id })
        .from(people)
        .where(
          and(
            inArray(people.id, part),
            sql`(${people.endDate} IS NULL OR ${people.endDate} >= ${today})`,
          ),
        )) {
        employed.add(id);
      }
    }
    const reporting = [...lines].some(
      ([personId, own]) =>
        employed.has(personId) &&
        own.some(
          (line) =>
            line.managerId !== null &&
            chunk.includes(line.managerId) &&
            inForceOrLater(line, own, today),
        ),
    );
    let draftedReports = false;
    for (const viewer of drafted ? seenByEither(editor) : []) {
      const named = await draftedPersonValues(
        reader,
        "managerId",
        chunk,
        [],
        viewer,
      );
      draftedReports ||= named.length > 0;
    }
    if (reporting || draftedReports) {
      throw new ConflictError(reassignReports);
    }
  }
}

export const teamNameTaken = "Another team has that name";

// The rows given whose team name another manager's team has, ignoring letter case, live or in a
// published draft, as Employee IDs are, or that two of them share.
export async function takenTeamNameRows(
  reader: Reader,
  named: readonly { id: string; name: string }[],
  editor: string | undefined,
): Promise<number[]> {
  const names = named.map(({ name }) => name);
  const ids = named.map(({ id }) => id);
  const taken: string[] = [];
  for (const chunk of inChunks([
    ...new Set(names.map((name) => name.toLowerCase())),
  ])) {
    const live = await reader
      .select({ value: teams.name })
      .from(teams)
      .where(
        and(
          inArray(sql`lower(${teams.name})`, chunk),
          notInArray(teams.managerId, ids),
        ),
      );
    const drafted = await draftedPersonValues(
      reader,
      "teamName",
      chunk,
      ids,
      editor,
    );
    taken.push(...[...live, ...drafted].map(({ value }) => value));
  }
  return rowsTaken(names, taken);
}

// Refuses team names that another manager's team has, or that two of the people given share.
export async function refuseTakenTeamNames(
  reader: Reader,
  named: readonly { id: string; name: string }[],
  editor: string | undefined,
): Promise<void> {
  if ((await takenTeamNameRows(reader, named, editor)).length > 0)
    throw new ConflictError(teamNameTaken);
}

// Refuses removing people who are, or were, anyone's manager, live or in a published draft, since
// past lines are kept. Checked when drafted and again when approved.
export async function refuseRemovingManagers(
  reader: Reader,
  ids: readonly string[],
  editor: string | undefined,
): Promise<void> {
  for (const chunk of inChunks([...ids])) {
    const named = await reader
      .select({ one: sql`1` })
      .from(reportingLines)
      .where(inArray(reportingLines.managerId, chunk))
      .limit(1);
    const drafted = await draftedPersonValues(
      reader,
      "managerId",
      chunk,
      [],
      editor,
    );
    if (named.length > 0 || drafted.length > 0) {
      throw new ConflictError(
        "This person can't be removed while anyone reports, has reported, or is drafted to report to them.",
      );
    }
  }
}
