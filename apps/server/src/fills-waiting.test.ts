// SPDX-License-Identifier: Apache-2.0

// Integration tests for a fill waiting for approval, against a migrated PostgreSQL server: what it
// keeps of its hire and its person while it waits.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, testPosition } from "./test-app.ts";
import {
  editor,
  proposed,
  send,
  partOfFill,
  approve,
  approved,
  person,
  hire,
  newPerson,
  existing,
  filled,
  startFillTests,
  closeFillTests,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

describe("a fill waiting for approval", () => {
  it("keeps the hire's state, manager, and Has reports as the fill has them", async () => {
    const id = await hire({ isManager: true, managerId: await person() });
    await filled(id, newPerson());

    for (const body of [
      { stateId: proposed },
      { managerId: await person() },
      { isManager: false },
    ]) {
      const response = await send(
        editor,
        "PATCH",
        `/api/planned-hires/${id}`,
        body,
      );
      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toBe(partOfFill);
    }
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-09-01",
      }),
    );
  });

  it("keeps the manager of a hire it moves, and its person's manager and Has reports", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });
    await filled(id, existing(transfer));

    const moved = await send(editor, "PATCH", `/api/planned-hires/${report}`, {
      managerId: await person(),
    });
    const managed = await send(editor, "PATCH", `/api/people/${transfer}`, {
      managerId: await person(),
    });
    const unmarked = await send(editor, "PATCH", `/api/people/${transfer}`, {
      isManager: false,
    });

    for (const response of [moved, managed, unmarked]) {
      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toBe(partOfFill);
    }
  });

  it("leaves a hire drafted to a new manager outside any fill free to change it again", async () => {
    const planned = await hire({ isManager: true });
    const id = await hire({ managerId: planned });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        managerId: await person(),
      }),
    );

    const response = await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      managerId: await person(),
    });

    expect(response.statusCode, response.body).toBe(200);
  });

  it("cannot be named as another hire's manager", async () => {
    const id = await hire({ isManager: true });
    await filled(id, newPerson());
    const other = await hire();

    const added = await send(editor, "POST", "/api/planned-hires", {
      hires: [{ positionId: testPosition, managerId: id }],
    });
    const changed = await send(editor, "PATCH", `/api/planned-hires/${other}`, {
      managerId: id,
    });

    for (const response of [added, changed]) {
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toBe(
        "That planned hire is being filled, so it can't be a manager; once the fill is approved, choose the person who fills it",
      );
    }
  });

  it("keeps a hire it moves from being removed", async () => {
    const id = await hire({ isManager: true });
    const report = await hire({ managerId: id });
    await filled(id, newPerson());

    const response = await send(
      editor,
      "DELETE",
      `/api/planned-hires/${report}`,
    );

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(partOfFill);
  });

  it("keeps its person's line date", async () => {
    const transfer = await person({ isManager: false });
    await filled(await hire({ managerId: await person() }), existing(transfer));

    const response = await send(editor, "PATCH", `/api/people/${transfer}`, {
      managerFrom: "2026-01-05",
    });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(partOfFill);
  });

  it("keeps an undo from putting back a manager change on its person", async () => {
    // Given a transfer whose own manager change was discarded, then a fill that sets nothing on them
    const transfer = await person({ isManager: false });
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        managerId: await person(),
      }),
    );
    const discarded = await ok<{ changeSetId: string }>(
      await send(editor, "DELETE", `/api/people/${transfer}/draft`),
    );
    await filled(await hire(), existing(transfer));

    // When the discard is undone
    const response = await send(
      editor,
      "POST",
      `/api/undo/${discarded.changeSetId}`,
    );

    // Then it is refused, as changing the manager would be
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(partOfFill);
  });

  it("is not approved once its person has left", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire();
    await filled(id, existing(transfer));
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        endDate: "2021-01-01",
      }),
    );
    await approved({ people: [transfer] });

    const response = await approve({ plannedHires: [id] });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toMatch(
      /has left, so can't fill a planned hire$/u,
    );
  });
});
