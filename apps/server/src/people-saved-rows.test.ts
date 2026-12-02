// SPDX-License-Identifier: Apache-2.0

// Integration tests for the rows People's saves answer with, against a migrated PostgreSQL server:
// every row of the table a save changed, as the table now shows it, such as those reporting to a
// manager renamed, the rows it no longer shows named as gone, and a view of Personal details or the
// hiring plan recorded as reading the table records one.

import { accessHistory } from "@fathom/db";
import type { Person, SavedPeople } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type InjectedResponse, ok, testPosition, unique } from "./test-app.ts";
import {
  closeFillTests,
  editor,
  fill,
  hire,
  newPerson,
  person,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const newRequest = () => ({
  preferredName: unique("Fictional Added"),
  employeeId: unique("FA"),
  positionId: testPosition,
  startDate: "2020-01-01",
});

// Saves as the editor, or the account given, leaving the change unpublished, as the page does.
const save = (
  method: "PATCH" | "POST" | "DELETE",
  url: string,
  body?: object,
  who: { cookie: string } = editor,
) => send(who, method, url, body, { publish: false });

const tableNow = async (): Promise<Person[]> =>
  (await ok<{ people: Person[] }>(await send(editor, "GET", "/api/people")))
    .people;

const sorted = (ids: readonly string[]) => [...ids].sort();

// Makes the save given, and checks its answer against the table read before and after it: every
// row it changed or added is answered as the table now shows it, every row it took off is gone, and
// nothing else is gone.
async function answered<Answer extends SavedPeople>(
  saving: () => Promise<InjectedResponse>,
  status = 200,
): Promise<Answer> {
  const before = new Map((await tableNow()).map((row) => [row.id, row]));
  const answer = await ok<Answer>(await saving(), status);
  const after = await tableNow();
  const now = new Map(after.map((row) => [row.id, row]));
  const differing = after
    .filter((row) => !isDeepStrictEqual(row, before.get(row.id)))
    .map(({ id }) => id);
  const answeredIds = answer.rows.changed.map(({ id }) => id);
  expect(answeredIds).toEqual(expect.arrayContaining(differing));
  for (const row of answer.rows.changed) expect(row).toEqual(now.get(row.id));
  const takenOff = [...before.keys()].filter((id) => !now.has(id));
  expect(sorted(answer.rows.gone)).toEqual(sorted(takenOff));
  return answer;
}

const idsOf = (answer: SavedPeople) =>
  sorted(answer.rows.changed.map(({ id }) => id));

describe("the rows People's saves answer with", () => {
  it("answers a change to a person with their row", async () => {
    // Given a live person
    const id = await person();

    // When they are renamed, then the answer holds their row alone
    const answer = await answered(() =>
      save("PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );
    expect(idsOf(answer)).toEqual([id]);
  });

  it("answers a manager's rename with the rows of the people and planned hires reporting to them", async () => {
    // Given a manager, someone reporting to them, and a planned hire to report to them
    const manager = await person();
    const report = await person({ managerId: manager });
    const planned = await hire({ managerId: manager });

    // When the manager is renamed
    const name = unique("Fictional Manager");
    const answer = await answered(() =>
      save("PATCH", `/api/people/${manager}`, { preferredName: name }),
    );

    // Then the answer holds the rows naming them too, with the new name
    expect(idsOf(answer)).toEqual(sorted([manager, report, planned]));
    expect(
      answer.rows.changed.find(({ id }) => id === report)?.manager,
    ).toEqual({ id: manager, preferredName: name });
  });

  it("answers adding people with their rows", async () => {
    // When two people are added, then the answer holds both rows
    const answer = await answered<SavedPeople & { ids: string[] }>(
      () =>
        save("POST", "/api/people", { people: [newRequest(), newRequest()] }),
      201,
    );
    expect(idsOf(answer)).toEqual(sorted(answer.ids));
  });

  it("answers discarding a person's draft with their row as it is live", async () => {
    // Given a live person with a draft renaming them
    const id = await person();
    await ok(
      await save("PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Draft"),
      }),
    );

    // When the draft is discarded, then the answer holds their row without it
    const answer = await answered(() =>
      save("DELETE", `/api/people/${id}/draft`),
    );
    expect(idsOf(answer)).toEqual([id]);
    expect(answer.rows.changed[0]?.draft).toBeUndefined();
  });

  it("answers discarding a person only drafted to be added with them gone", async () => {
    // Given a person drafted to be added, unpublished
    const { ids } = await ok<{ ids: string[] }>(
      await save("POST", "/api/people", { people: [newRequest()] }),
      201,
    );
    const id = String(ids[0]);

    // When the draft is discarded, then the answer names them as gone
    const answer = await answered(() =>
      save("DELETE", `/api/people/${id}/draft`),
    );
    expect(answer.rows).toEqual({ changed: [], gone: [id] });
  });

  it("answers a change to a planned hire with its row", async () => {
    // Given a live planned hire
    const id = await hire();

    // When its target date is changed, then the answer holds its row
    const answer = await answered(() =>
      save("PATCH", `/api/planned-hires/${id}`, { targetDate: "2099-05-01" }),
    );
    expect(idsOf(answer)).toEqual([id]);
  });

  it("answers adding planned hires with their rows", async () => {
    // When a planned hire is added, then the answer holds its row
    const answer = await answered<SavedPeople & { ids: string[] }>(
      () =>
        save("POST", "/api/planned-hires", {
          hires: [{ positionId: testPosition, targetDate: "2099-03-15" }],
        }),
      201,
    );
    expect(idsOf(answer)).toEqual(answer.ids);
  });

  it("answers filling a planned manager with the rows of the hire, the new person, and the hire moved to them", async () => {
    // Given a planned manager with a hire reporting to it
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });

    // When it is filled with someone new
    const starter = newPerson();
    const answer = await answered(() =>
      fill(id, starter, editor, { publish: false }),
    );

    // Then the answer holds the hire's row, the new person's, and the moved hire's
    const added = answer.rows.changed.find(
      ({ preferredName }) => preferredName === starter.preferredName,
    );
    expect(idsOf(answer)).toEqual(sorted([id, report, String(added?.id)]));
  });

  it("answers discarding a fill's draft with the new person gone", async () => {
    // Given a planned hire filled with someone new, unpublished
    const id = await hire();
    const starter = newPerson();
    const filled = await ok<SavedPeople>(
      await fill(id, starter, editor, { publish: false }),
    );
    const added = String(
      filled.rows.changed.find(
        ({ preferredName }) => preferredName === starter.preferredName,
      )?.id,
    );

    // When the hire's draft is discarded, then the new person is gone
    const answer = await answered(() =>
      save("DELETE", `/api/planned-hires/${id}/draft`),
    );
    expect(answer.rows.gone).toEqual([added]);
    expect(idsOf(answer)).toEqual([id]);
  });
});

describe("the views People's saves record", () => {
  const viewsBy = async (id: string, action: string) =>
    (
      await test.connection
        .select({ id: accessHistory.id })
        .from(accessHistory)
        .where(
          and(eq(accessHistory.actorId, id), eq(accessHistory.action, action)),
        )
    ).length;

  it("records a view of Personal details and of the hiring plan as reading the table does", async () => {
    // Given a live person, and a Workforce Administrator who hasn't read the table today
    const id = await person();
    const reader = await test.signedIn("workforce-administrator");

    // When they rename the person
    await ok(
      await save(
        "PATCH",
        `/api/people/${id}`,
        { preferredName: unique("Fictional Viewed") },
        reader,
      ),
    );

    // Then both views are recorded, as reading the table records them
    expect(await viewsBy(reader.id, "personal-viewed")).toBe(1);
    expect(await viewsBy(reader.id, "hiring-plan-viewed")).toBe(1);
  });

  it("records a view of the hiring plan when a planned hire is changed", async () => {
    // Given a live planned hire, and a Workforce Administrator who hasn't read the table today
    const id = await hire();
    const reader = await test.signedIn("workforce-administrator");

    // When they change it, then the view of the hiring plan is recorded
    await ok(
      await save(
        "PATCH",
        `/api/planned-hires/${id}`,
        { targetDate: "2099-06-01" },
        reader,
      ),
    );
    expect(await viewsBy(reader.id, "hiring-plan-viewed")).toBe(1);
  });
});
