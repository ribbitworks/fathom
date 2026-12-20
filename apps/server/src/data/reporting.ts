// SPDX-License-Identifier: Apache-2.0

// Reporting lines and team names, held as fields of each person and changed through their drafts.
// Part of the data access layer.

import {
  addDays,
  builtInColumnNames,
  bySubject,
  changesNotBefore,
  currentFromStartOn,
  currentRecordOn,
  dayInWords,
  defaultLineFrom,
  inForceOn,
  named,
  notAfterEnd,
  notBeforeStart,
  notOnOtherDay,
  removedWhenApplied,
} from "@fathom/shared";
import {
  inChunks,
  people,
  type Reader,
  reportingLines,
  teams,
  managerMarkOn,
} from "@fathom/db";
import { eq, inArray } from "drizzle-orm";
import { ConflictError, BadRequestError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { readPersonDrafts, removedByDrafts } from "./drafts.ts";

export type LineRow = typeof reportingLines.$inferSelect;

export const reportingFields = [
  "managerId",
  "managerFrom",
  "teamName",
] as const;

export const lineFields = new Set(["managerId", "managerFrom"]);

const reportingSince = named(builtInColumnNames.get("managerFrom"));

export const text = (value: unknown) =>
  typeof value === "string" ? value : null;

// The lines of the people given, or of everyone, by person, earliest first.
export async function readLines(
  reader: Reader,
  personIds?: readonly string[],
): Promise<Map<string, LineRow[]>> {
  const rows: LineRow[] = [];
  const read = async (chunk?: readonly string[]) => {
    rows.push(
      ...(await reader
        .select()
        .from(reportingLines)
        .where(
          chunk === undefined
            ? undefined
            : inArray(reportingLines.personId, [...chunk]),
        )),
    );
  };
  if (personIds === undefined) await read();
  else for (const chunk of inChunks([...personIds])) await read(chunk);
  return bySubject(rows, (row) => row.personId);
}

export interface Team {
  name: string;
  colour: string | null;
}

// The teams of the managers given, or every named team, by manager.
export async function readTeams(
  reader: Reader,
  managerIds?: readonly string[],
): Promise<Map<string, Team>> {
  const rows: (Team & { managerId: string })[] = [];
  const read = async (chunk?: readonly string[]) => {
    rows.push(
      ...(await reader
        .select()
        .from(teams)
        .where(
          chunk === undefined
            ? undefined
            : inArray(teams.managerId, [...chunk]),
        )),
    );
  };
  if (managerIds === undefined) await read();
  else for (const chunk of inChunks([...managerIds])) await read(chunk);
  return new Map(
    rows.map(({ managerId, name, colour }) => [managerId, { name, colour }]),
  );
}

// A person's reporting fields, as recorded: their current line, if they have one, and their own
// team's name, if it has one.
export function reportingOf(
  lines: readonly LineRow[] | undefined,
  team: Team | undefined,
  today: string,
  startDate: string | null,
): Recorded {
  const line = currentFromStartOn(lines ?? [], today, startDate);
  return {
    ...(line === undefined
      ? {}
      : { managerId: line.managerId, managerFrom: line.fromDate }),
    ...(team === undefined ? {} : { teamName: team.name }),
  };
}

// A line as the rules see it: a manager, or none, from a date.
interface Line {
  fromDate: string;
  managerId: string | null;
}

// The line a drafted line takes the place of, if any: one starting the same day, since a person has
// one line a day, or else the current line, when the manager stays and only its date moves.
// Otherwise the drafted line is added, before or after the others, by its day.
function replacedLine<Row extends Line>(
  lines: readonly Row[],
  managerId: string | null,
  from: string,
  today: string,
): Row | undefined {
  const sameDay = lines.find(({ fromDate }) => fromDate === from);
  if (sameDay !== undefined) return sameDay;
  // A planned first line is current here, as checkLine takes it.
  const current = currentRecordOn(lines, today);
  // A line only moves to a later day while it hasn't started itself, as a new employee's first does.
  return current?.managerId === managerId &&
    (from <= today || current.fromDate > today)
    ? current
    : undefined;
}

// A person's lines, earliest first, with a drafted line in place.
// Naming the manager already in force the day before adds no line, and takes back one on that day,
// as setting the old manager again takes back a plan; and a planned line that comes to repeat the
// one before it goes, since it changes nothing.
function withLine<Row extends Line>(
  lines: readonly Row[],
  managerId: string | null,
  from: string,
  today: string,
): (Row | Line)[] {
  const replaced = replacedLine(lines, managerId, from, today);
  const others = lines.filter((line) => line !== replaced);
  const before = others.findLast(({ fromDate }) => fromDate < from);
  const placed: (Row | Line)[] =
    before?.managerId === managerId
      ? others
      : [...others, { fromDate: from, managerId }];
  const sorted = placed.sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  return sorted.filter(
    (line, place) =>
      !(
        line.fromDate > today && sorted[place - 1]?.managerId === line.managerId
      ),
  );
}

// The line a draft changing a person's line gives them: its manager, or the current one when it
// moves only the date, from the date it gives, or the current line's when it changes only the
// manager; none for someone with neither a line nor a date.
export function draftedLine(
  lines: readonly Line[],
  fields: Recorded,
  today: string,
): Line | undefined {
  // A planned first line is current here, as checkLine takes it.
  const current = currentRecordOn(lines, today);
  const fromDate = text(fields.managerFrom) ?? current?.fromDate ?? null;
  if (fromDate === null) return undefined;
  return {
    fromDate,
    managerId:
      "managerId" in fields
        ? text(fields.managerId)
        : (current?.managerId ?? null),
  };
}

// A person's lines, earliest first, with the line a draft changing them gives in place.
export function draftedLines(
  lines: readonly Line[],
  fields: Recorded,
  today: string,
): Line[] {
  const line = draftedLine(lines, fields, today);
  return line === undefined
    ? [...lines]
    : withLine(lines, line.managerId, line.fromDate, today);
}

// What a draft changing a person's line makes of it on a day: the line it gives, and the line in
// force then with it in place, none before any starts; undefined for a draft that gives no line.
export function draftedLineOn(
  lines: readonly Line[],
  fields: Recorded,
  { today, day }: { today: string; day: string },
): { drafted: Line; inForce: Line | undefined } | undefined {
  const drafted = draftedLine(lines, fields, today);
  return drafted === undefined
    ? undefined
    : { drafted, inForce: inForceOn(draftedLines(lines, fields, today), day) };
}

// Who a person reports to, and their team, as a reader sees them: the live manager, once their line
// starts, for those who see only General details, since a draft's manager and one to come are
// Personal, and, for those who see Personal details, since when, and whether the manager has left.
// Managers are found among everyone shown, as drafts make them.
export function shownReporting(
  person: Recorded,
  before: Recorded | undefined,
  {
    everyone,
    live,
    seesPersonal,
    today,
  }: {
    everyone: ReadonlyMap<string, Recorded | undefined>;
    live: ReadonlyMap<string, Recorded>;
    seesPersonal: boolean;
    today: string;
  },
) {
  const liveFrom = text(before?.managerFrom);
  const toCome = liveFrom !== null && liveFrom > today;
  const managerId = seesPersonal
    ? text(person.managerId)
    : toCome
      ? null
      : text(before?.managerId);
  const manager = managerId === null ? undefined : everyone.get(managerId);
  const managerEnd = managerId === null ? null : live.get(managerId)?.endDate;
  return {
    manager:
      managerId === null || manager === undefined
        ? null
        : { id: managerId, preferredName: String(manager.preferredName) },
    team: text(manager?.teamName),
    teamName: text(person.teamName),
    ...(seesPersonal
      ? {
          managerFrom: text(person.managerFrom),
          ...(typeof managerEnd === "string" && managerEnd < today
            ? { managerLeft: true }
            : {}),
        }
      : {}),
    ...comingShown(person, everyone),
  };
}

// A person's coming manager, and the day they come, to a reader sent them.
function comingShown(
  person: Recorded,
  everyone: ReadonlyMap<string, Recorded | undefined>,
) {
  const from = text(person.comingFrom);
  if (from === null) return {};
  const id = text(person.comingManagerId);
  const manager = id === null ? undefined : everyone.get(id);
  return {
    comingManager:
      id === null || manager === undefined
        ? null
        : { id, preferredName: String(manager.preferredName) },
    comingFrom: from,
  };
}

// The date a new line starts from when none is given: today, or the person's start date if it is
// later, so a new employee's first line starts when they do.
export function defaultFrom(person: Recorded, today: string): string {
  return defaultLineFrom(text(person.startDate), today);
}

// A person's reporting fields as a change asks for them: a new manager, or none, from the date given
// or the default, the current line moved to a new date, or a team named or its name removed. Naming
// the current manager again, with no date, changes nothing. A line that starts on the person's start
// date moves with it when the start is put off, so a new employee's start can be.
export function changedReporting(
  person: Recorded,
  change: {
    startDate?: string | null | undefined;
    managerId?: string | null | undefined;
    managerFrom?: string | undefined;
    teamName?: string | null | undefined;
  },
  today: string,
): Recorded {
  const fields: Recorded = {};
  const from = text(person.managerFrom);
  if (
    change.managerFrom !== undefined &&
    change.managerId === undefined &&
    from === null
  ) {
    throw new BadRequestError(
      `This person has no manager yet. Choose a manager, or leave ${reportingSince} empty.`,
    );
  }
  const newManager =
    change.managerId !== undefined &&
    change.managerId !== (text(person.managerId) ?? null);
  const start = text(person.startDate);
  const newStart = change.startDate === undefined ? start : change.startDate;
  const followsStart =
    from !== null &&
    from === start &&
    newStart !== null &&
    newStart > start &&
    change.managerFrom === undefined &&
    !newManager;
  if (newManager || change.managerFrom !== undefined || followsStart) {
    fields.managerId =
      change.managerId === undefined ? person.managerId : change.managerId;
    fields.managerFrom =
      change.managerFrom ??
      (followsStart
        ? newStart
        : defaultFrom({ ...person, startDate: newStart }, today));
  }
  if (change.teamName !== undefined) fields.teamName = change.teamName;
  return fields;
}

// Why someone cannot be named as a manager until marked as one, which takes an approval first.
export const notMarked = ({ preferredName }: { preferredName: string }) =>
  `${preferredName} is not a manager yet. Turn on ${named(builtInColumnNames.get("isManager"))} for ${preferredName}, and get that approved first.`;

// Why someone, or a planned manager, stays a manager while others report to them.
export const reassignReports = "Reassign direct reports first.";

// Whether a draft's fields change a line: its manager, or the date it runs from.
export const changesLineFields = (fields: Recorded) =>
  Object.keys(fields).some((field) => lineFields.has(field));

// Whether a draft changes a person's line.
export const changesLine = (draft: Draft) =>
  draft.action === "created" || changesLineFields(draft.fields);

// What the rules need of a person who may be named as a manager.
export interface Manager {
  preferredName: string;
  startDate: string | null;
  endDate: string | null;
  isManager: boolean;
  // Drafted to be removed, as the editor, when given, sees the drafts.
  removing: boolean;
}

// The live people given, as possible managers, by person.
export async function readManagers(
  reader: Reader,
  ids: readonly (string | null)[],
  editor: string | undefined,
  today: string,
): Promise<Map<string, Manager>> {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  const found = new Map<string, Manager>();
  for (const chunk of inChunks(wanted)) {
    const removing = await removedByDrafts(reader, "person", chunk, editor);
    for (const row of await reader
      .select({
        id: people.id,
        preferredName: people.preferredName,
        startDate: people.startDate,
        endDate: people.endDate,
        isManager: managerMarkOn(people.id, today),
      })
      .from(people)
      .where(inArray(people.id, chunk))) {
      found.set(row.id, { ...row, removing: removing.has(row.id) });
    }
  }
  return found;
}

// Why a line can't start on its day, if it can't: a later day, but for someone's first from their
// start, needs the right to plan reorganizations, and no line starts after the person leaves.
export function lineDayRefusal(
  person: Recorded,
  from: string,
  today: string,
  plansLater: boolean,
): string | undefined {
  if (from > today && from !== text(person.startDate) && !plansLater) {
    return notOnOtherDay("manager", true);
  }
  const end = text(person.endDate);
  return end !== null && from > end ? notAfterEnd(dayInWords(end)) : undefined;
}

// Refuses a line that breaks the rules: one starting before the person does, on a day
// lineDayRefusal refuses, before the line now in force, or, when only its date moves, not after the
// line before it; or to a manager who is not a live person marked as a manager and employed on the
// day it starts, or who is drafted to be removed. Checked when drafted and again when approved,
// against the live people, so a manager is never someone only drafted to be added.
export async function checkLine(
  reader: Reader,
  id: string,
  person: Recorded,
  lines: readonly LineRow[],
  today: string,
  {
    editor,
    known,
    plansLater,
  }: {
    editor: string | undefined;
    known?: ReadonlyMap<string, Manager> | undefined;
    // Whether a line may start on a later day, as a planned reorganization.
    plansLater: boolean;
  },
): Promise<void> {
  const start = text(person.startDate);
  const from = text(person.managerFrom);
  const managerId = text(person.managerId);
  // A planned first line is the one a draft changes, though no manager shows before it, so no draft
  // puts a line before a reorganization already planned.
  const current = currentRecordOn(lines, today);
  const unchanged =
    from === null ||
    (current !== undefined &&
      current.fromDate === from &&
      current.managerId === managerId);
  if (!unchanged && start !== null && from < start) {
    throw new BadRequestError(notBeforeStart(dayInWords(start)));
  }
  const after = unchanged ? lines : withLine(lines, managerId, from, today);
  if (start !== null && after.some(({ fromDate }) => fromDate < start)) {
    throw new BadRequestError(
      `This person has a manager from before that start date. Change ${reportingSince} first.`,
    );
  }
  if (unchanged) return;
  const refused = lineDayRefusal(person, from, today, plansLater);
  if (refused !== undefined) throw new BadRequestError(refused);
  if (current !== undefined) {
    if (managerId !== current.managerId && from < current.fromDate) {
      throw new BadRequestError(
        changesNotBefore("manager", dayInWords(current.fromDate)),
      );
    }
    const before = lines[lines.indexOf(current) - 1];
    if (
      managerId === current.managerId &&
      before !== undefined &&
      from <= before.fromDate
    ) {
      throw new BadRequestError(
        changesNotBefore("manager", dayInWords(addDays(before.fromDate, 1))),
      );
    }
  }
  if (managerId === null) return;
  if (managerId === id) {
    throw new BadRequestError("Nobody can report to themselves.");
  }
  const manager = (
    known ?? (await readManagers(reader, [managerId], editor, today))
  ).get(managerId);
  if (manager === undefined) {
    throw new BadRequestError(
      "Choose a manager from People who has been approved.",
    );
  }
  if (manager.removing) {
    throw new BadRequestError(
      `${manager.preferredName} is drafted to be removed, so can't be anyone's manager.`,
    );
  }
  if (!manager.isManager) throw new BadRequestError(notMarked(manager));
  if (
    (manager.startDate !== null && manager.startDate > from) ||
    (manager.endDate !== null && manager.endDate < from)
  ) {
    throw new BadRequestError(
      `${manager.preferredName} is not employed on ${dayInWords(from)}.`,
    );
  }
}

// Each person's lines as drafts make them for the editor given: published drafts, with the editor's
// unpublished ones in their place. People drafted to be removed have none, unless the removal was
// rejected.
async function linesSeen(
  reader: Reader,
  today: string,
  editor: string,
): Promise<Map<string, Line[]>> {
  const all = new Map<string, Line[]>(await readLines(reader));
  for (const [personId, draft] of await readPersonDrafts(
    reader,
    undefined,
    editor,
  )) {
    if (removedWhenApplied({ draft })) all.delete(personId);
    else if (changesLine(draft)) {
      all.set(
        personId,
        draftedLines(all.get(personId) ?? [], draft.fields, today),
      );
    }
  }
  return all;
}

// Whether following managers up from someone given leads back to them, on any day from the date
// given that a line starts, so a loop in the past, which capacity by manager counts, is refused too.
function loopsFrom(
  lines: ReadonlyMap<string, readonly Line[]>,
  ids: readonly string[],
  from: string,
): boolean {
  const days = new Set([from]);
  for (const own of lines.values()) {
    for (const { fromDate } of own) if (fromDate > from) days.add(fromDate);
  }
  return [...days].some((day) => {
    const managers = new Map(
      [...lines].map(([personId, own]) => [
        personId,
        inForceOn(own, day)?.managerId ?? null,
      ]),
    );
    return ids.some((id) => {
      const seen = new Set<string>();
      for (
        let at = managers.get(id) ?? null;
        at !== null && !seen.has(at);
        at = managers.get(at) ?? null
      ) {
        if (at === id) return true;
        seen.add(at);
      }
      return false;
    });
  });
}

// The first day a drafted line changes who the person reports to: its own date, or, when it moves
// the line in force later, that line's date, from which the line before it is back in force.
function earlier(
  lines: readonly Line[],
  managerId: string | null,
  from: string,
  today: string,
): string {
  const replaced = replacedLine(lines, managerId, from, today);
  return replaced !== undefined && replaced.fromDate < from
    ? replaced.fromDate
    : from;
}

const loopMessage =
  "That manager reports to this person, directly or through others.";

// Refuses a manager who reports to the person, directly or through others, on the day the line
// starts or after, counting every draft as the editor sees them, with the person's own wanted line
// in place of their draft.
export async function refuseLoop(
  reader: Reader,
  editor: string,
  id: string,
  managerId: string | null,
  from: string,
  today: string,
): Promise<void> {
  const seen = await linesSeen(reader, today, editor);
  const own = (await readLines(reader, [id])).get(id) ?? [];
  if (closesLoop(seen, own, { id, managerId, from }, today)) {
    throw new BadRequestError(loopMessage);
  }
}

// Whether a person's wanted line, in place of their own live lines among everyone's lines as seen,
// has anyone report to themselves on any day from the first day it changes who they report to.
export function closesLoop(
  seen: ReadonlyMap<string, readonly Line[]>,
  own: readonly Line[],
  wanted: { id: string; managerId: string | null; from: string },
  today: string,
): boolean {
  const { id, managerId, from } = wanted;
  const lines = new Map(seen);
  lines.set(id, withLine(own, managerId, from, today));
  return loopsFrom(lines, [id], earlier(own, managerId, from, today));
}

// Refuses approving lines that, now applied, make anyone report to themselves on any day from the
// earliest of them.
export async function refuseLoopsLive(
  reader: Reader,
  changed: readonly { id: string; from: string }[],
): Promise<void> {
  const [earliest] = changed.map(({ from }) => from).sort();
  if (earliest === undefined) return;
  const lines = await readLines(reader);
  if (
    loopsFrom(
      lines,
      changed.map(({ id }) => id),
      earliest,
    )
  ) {
    throw new ConflictError(loopMessage);
  }
}

// Refuses dates for people that leave a line naming them as manager starting before they start or
// after they leave. When drafting, the lines are as the editor's drafts leave them, published or
// not, so a manager and their reports can be put off together; on approval, they are the live lines,
// since each drafted line is checked against its manager when it is approved. A manager who leaves
// while people still report to them is only warned about.
export async function refuseReportsOutside(
  reader: Reader,
  changed: readonly { id: string; person: Recorded }[],
  today: string,
  { editor }: { editor: string | undefined },
): Promise<void> {
  const dated = changed.filter(
    ({ person }) =>
      text(person.startDate) !== null || text(person.endDate) !== null,
  );
  if (dated.length === 0) return;
  const lines =
    editor === undefined
      ? await readLines(reader)
      : await linesSeen(reader, today, editor);
  const froms = new Map<string, string[]>();
  for (const own of lines.values()) {
    for (const { managerId, fromDate } of own) {
      if (managerId !== null) {
        froms.set(managerId, [...(froms.get(managerId) ?? []), fromDate]);
      }
    }
  }
  const who =
    editor === undefined
      ? "Someone reports"
      : "Someone reports, or is drafted to report,";
  for (const { id, person } of dated) {
    const start = text(person.startDate);
    const end = text(person.endDate);
    const reportsFrom = froms.get(id) ?? [];
    if (start !== null && reportsFrom.some((from) => from < start)) {
      throw new BadRequestError(
        `${who} to this person from before that start date. Change their ${reportingSince} first.`,
      );
    }
    if (end !== null && reportsFrom.some((from) => from > end)) {
      throw new BadRequestError(
        `${who} to this person from after that end date. Change their ${reportingSince} first.`,
      );
    }
  }
}

// Writes the lines and team names that approved drafts give people, after the people themselves
// are added: a line for a new manager, or a new date for the line in force, and each team name set
// or removed. Each line, and each change to a manager's dates, is checked again against the data as
// it is now.
export async function applyReporting(
  transaction: Transaction,
  wanted: ReadonlyMap<string, { draft: Draft; person: Recorded | undefined }>,
  today: string,
): Promise<void> {
  const changed = [...wanted].filter(
    ([, { draft, person }]) => person !== undefined && changesLine(draft),
  );
  const lines = await readLines(
    transaction,
    changed.map(([id]) => id),
  );
  const managers = await readManagers(
    transaction,
    changed.map(([, { person }]) => text((person as Recorded).managerId)),
    undefined,
    today,
  );
  const moved: { id: string; from: string }[] = [];
  const removed: string[] = [];
  const added: {
    personId: string;
    managerId: string | null;
    fromDate: string;
  }[] = [];
  for (const [id, { person }] of changed) {
    const recorded = person as Recorded;
    const from = text(recorded.managerFrom);
    if (from === null) continue;
    const managerId = text(recorded.managerId);
    const own = lines.get(id) ?? [];
    // Approving needs sight of every class the draft holds, a planned line's included.
    await checkLine(transaction, id, recorded, own, today, {
      editor: undefined,
      known: managers,
      plansLater: true,
    });
    moved.push({ id, from: earlier(own, managerId, from, today) });
    const wantedLines = withLine(own, managerId, from, today);
    const gone = own.filter((line) => !wantedLines.includes(line));
    const made = wantedLines.filter(
      (line): line is Line => !own.includes(line as LineRow),
    );
    // A line moved keeps its row.
    const [kept] = gone;
    const [placed] = made;
    if (gone.length === 1 && made.length === 1 && kept && placed) {
      await transaction
        .update(reportingLines)
        .set({ managerId: placed.managerId, fromDate: placed.fromDate })
        .where(eq(reportingLines.id, kept.id));
      continue;
    }
    removed.push(...gone.map(({ id: lineId }) => lineId));
    added.push(...made.map((line) => ({ personId: id, ...line })));
  }
  for (const chunk of inChunks(removed)) {
    await transaction
      .delete(reportingLines)
      .where(inArray(reportingLines.id, chunk));
  }
  for (const chunk of inChunks(added)) {
    await transaction.insert(reportingLines).values(chunk);
  }
  await refuseReportsOutside(
    transaction,
    [...wanted].flatMap(([id, { draft, person }]) =>
      person !== undefined &&
      draft.action === "changed" &&
      ("startDate" in draft.fields || "endDate" in draft.fields)
        ? [{ id, person }]
        : [],
    ),
    today,
    { editor: undefined },
  );
  const named = [...wanted].flatMap(([id, { draft, person }]) =>
    person !== undefined &&
    (draft.action === "created" || "teamName" in draft.fields)
      ? [{ managerId: id, name: text(person.teamName) }]
      : [],
  );
  const colours = new Map<string, string | null>();
  for (const chunk of inChunks(named.map(({ managerId }) => managerId))) {
    for (const { managerId, colour } of await transaction
      .delete(teams)
      .where(inArray(teams.managerId, chunk))
      .returning({ managerId: teams.managerId, colour: teams.colour })) {
      colours.set(managerId, colour);
    }
  }
  for (const chunk of inChunks(
    named.flatMap(({ managerId, name }) =>
      name === null
        ? []
        : [{ managerId, name, colour: colours.get(managerId) ?? null }],
    ),
  )) {
    await transaction.insert(teams).values(chunk);
  }
  await refuseLoopsLive(transaction, moved);
}
