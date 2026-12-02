// SPDX-License-Identifier: Apache-2.0

// Integration tests for the rows People's saves answer with, against a migrated PostgreSQL server:
// each the row as the table now shows it, with the rows showing it, such as those reporting to a
// manager renamed, and a view of Personal details recorded as reading the table records one.

import { accessHistory } from "@fathom/db";
import type { Person, SavedPeople } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, testPosition, unique } from "./test-app.ts";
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

// Saves as the editor, leaving the change unpublished, as the page does.
const save = (
  method: "PATCH" | "POST" | "DELETE",
  url: string,
  body?: object,
) => send(editor, method, url, body, { publish: false });

const tableNow = async (): Promise<Person[]> =>
  (await ok<{ people: Person[] }>(await send(editor, "GET", "/api/people")))
    .people;

// Each row answered is the row the table shows once the save is made.
async function expectShownAsAnswered(answer: SavedPeople) {
  const now = await tableNow();
  for (const row of answer.rows.changed) {
    expect(row).toEqual(now.find(({ id }) => id === row.id));
  }
}

const idsOf = (answer: SavedPeople) =>
  answer.rows.changed.map(({ id }) => id).sort();

describe("the rows People's saves answer with", () => {
  it("answers a change to a person with their row as the table now shows it", async () => {
    // Given a live person
    const id = await person();

    // When they are renamed
    const answer = await ok<SavedPeople>(
      await save("PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );

    // Then the answer holds their row as the table shows it, and nothing gone
    expect(idsOf(answer)).toEqual([id]);
    expect(answer.rows.gone).toEqual([]);
    await expectShownAsAnswered(answer);
  });

  it("answers a manager's rename with the rows of the people and planned hires reporting to them", async () => {
    // Given a manager, someone reporting to them, and a planned hire to report to them
    const manager = await person();
    const report = await person({ managerId: manager });
    const planned = await hire({ managerId: manager });

    // When the manager is renamed
    const name = unique("Fictional Manager");
    const answer = await ok<SavedPeople>(
      await save("PATCH", `/api/people/${manager}`, {
        preferredName: name,
      }),
    );

    // Then the answer holds the rows naming them too, with the new name
    expect(idsOf(answer)).toEqual([manager, report, planned].sort());
    expect(
      answer.rows.changed.find(({ id }) => id === report)?.manager,
    ).toEqual({ id: manager, preferredName: name });
    await expectShownAsAnswered(answer);
  });

  it("answers adding people with their rows", async () => {
    // When two people are added
    const response = await save("POST", "/api/people", {
      people: [newRequest(), newRequest()],
    });

    // Then the answer holds both rows
    const answer = await ok<SavedPeople & { ids: string[] }>(response, 201);
    expect(idsOf(answer)).toEqual([...answer.ids].sort());
    await expectShownAsAnswered(answer);
  });

  it("answers discarding a person's draft with their row as it is live", async () => {
    // Given a live person with a draft renaming them
    const id = await person();
    await ok(
      await save("PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Draft"),
      }),
    );

    // When the draft is discarded
    const answer = await ok<SavedPeople>(
      await save("DELETE", `/api/people/${id}/draft`),
    );

    // Then the answer holds their row without the draft
    expect(idsOf(answer)).toEqual([id]);
    expect(answer.rows.changed[0]?.draft).toBeUndefined();
    await expectShownAsAnswered(answer);
  });

  it("answers a change to a planned hire with its row", async () => {
    // Given a live planned hire
    const id = await hire();

    // When its target date is changed
    const answer = await ok<SavedPeople>(
      await save("PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-05-01",
      }),
    );

    // Then the answer holds its row
    expect(idsOf(answer)).toEqual([id]);
    await expectShownAsAnswered(answer);
  });

  it("answers adding planned hires with their rows", async () => {
    // When a planned hire is added
    const response = await save("POST", "/api/planned-hires", {
      hires: [{ positionId: testPosition, targetDate: "2099-03-15" }],
    });

    // Then the answer holds its row
    const answer = await ok<SavedPeople & { ids: string[] }>(response, 201);
    expect(idsOf(answer)).toEqual(answer.ids);
    await expectShownAsAnswered(answer);
  });

  it("answers filling a planned hire with the hire's row and the new person's", async () => {
    // Given a live planned hire
    const id = await hire();

    // When it is filled with someone new
    const starter = newPerson();
    const answer = await ok<SavedPeople>(
      await fill(id, starter, editor, { publish: false }),
    );

    // Then the answer holds the hire's row and the new person's
    expect(answer.rows.changed.map(({ id: row }) => row)).toContain(id);
    expect(
      answer.rows.changed.some(
        ({ preferredName }) => preferredName === starter.preferredName,
      ),
    ).toBe(true);
    await expectShownAsAnswered(answer);
  });

  it("records a view of Personal details when the rows answered hold them", async () => {
    // Given a live person, and a Workforce Administrator who hasn't read the table today
    const id = await person();
    const reader = await test.signedIn("workforce-administrator");
    const viewed = async () =>
      (
        await test.connection
          .select({ id: accessHistory.id })
          .from(accessHistory)
          .where(
            and(
              eq(accessHistory.actorId, reader.id),
              eq(accessHistory.action, "personal-viewed"),
            ),
          )
      ).length;
    expect(await viewed()).toBe(0);

    // When they rename the person
    await ok(
      await send(
        reader,
        "PATCH",
        `/api/people/${id}`,
        { preferredName: unique("Fictional Viewed") },
        { publish: false },
      ),
    );

    // Then the view is recorded, as reading the table records it
    expect(await viewed()).toBe(1);
  });
});
