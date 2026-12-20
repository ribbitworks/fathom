// SPDX-License-Identifier: Apache-2.0

// Integration tests, against a migrated PostgreSQL server, for putting back a planned hire's live
// columns as a change set had them, which no request reaches while approving can't be undone, and
// the managers and Has reports refused once the data has changed since.

import { defaultClasses } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "./access.ts";
import { putBackLive, type Undone } from "./data/undo-records.ts";
import { ConflictError } from "./errors.ts";
import { ok } from "./test-app.ts";
import {
  approved,
  closeFillTests,
  editor,
  filled,
  hire,
  liveHire,
  newPerson,
  person,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const undoer = (): Actor => ({
  user: { id: editor.id, name: "Fictional Editor", email: "" },
  roleId: null,
  dataClasses: defaultClasses,
  permissions: [
    "people:view",
    "hiring-plan:view",
    "hiring-plan:edit",
    "confidential:view",
    "confidential:edit",
  ],
});

const undone = (
  id: string,
  old: Record<string, unknown>,
  action: Undone["action"] = "changed",
): Undone => ({
  recordType: "planned-hire",
  id,
  action,
  draft: false,
  old: new Map(Object.entries(old)),
});

const putBack = (record: Undone) =>
  test.connection.transaction((transaction) =>
    putBackLive(transaction, undoer(), [record]),
  );

// Changes a live hire and approves the change.
async function changedLive(id: string, body: object): Promise<void> {
  await ok(await send(editor, "PATCH", `/api/planned-hires/${id}`, body));
  await approved({ plannedHires: [id] });
}

describe("putting back a planned hire's live change", () => {
  it("puts back its name, its Manager? and a planned manager", async () => {
    const plannedManager = await hire({ isManager: true });
    const id = await hire({
      name: "Fictional Before",
      managerId: plannedManager,
      isManager: true,
    });
    await changedLive(id, {
      name: "Fictional After",
      managerId: await person(),
      isManager: false,
    });

    await putBack(
      undone(id, {
        name: "Fictional Before",
        managerId: plannedManager,
        isManager: true,
      }),
    );

    expect(await liveHire(id)).toMatchObject({
      name: "Fictional Before",
      managerId: null,
      managerHireId: plannedManager,
      isManager: true,
    });
  });

  it("puts back a person as its manager in the person's column", async () => {
    const manager = await person();
    const id = await hire({ managerId: await hire({ isManager: true }) });

    await putBack(undone(id, { managerId: manager }));

    expect(await liveHire(id)).toMatchObject({
      managerId: manager,
      managerHireId: null,
    });
  });

  it("puts back having no manager", async () => {
    const id = await hire({ managerId: await hire({ isManager: true }) });

    await putBack(undone(id, { managerId: null }));

    expect(await liveHire(id)).toMatchObject({
      managerId: null,
      managerHireId: null,
    });
  });

  it("makes a removed hire again with its planned manager", async () => {
    const plannedManager = await hire({ isManager: true });
    const id = await hire({
      name: "Fictional Removed",
      managerId: plannedManager,
    });
    const row = await liveHire(id);
    await ok(await send(editor, "DELETE", `/api/planned-hires/${id}`));
    await approved({ plannedHires: [id] });

    await putBack(
      undone(
        id,
        {
          name: row?.name,
          temporaryNumber: row?.temporaryNumber,
          positionId: row?.positionId,
          targetDate: row?.targetDate,
          stateId: row?.stateId,
          managerId: plannedManager,
          isManager: false,
        },
        "deleted",
      ),
    );

    expect(await liveHire(id)).toMatchObject({
      name: "Fictional Removed",
      managerId: null,
      managerHireId: plannedManager,
    });
  });

  it("is refused clearing Has reports while a hire reports to it", async () => {
    const id = await hire({ isManager: true });
    await hire({ managerId: id });

    await expect(
      putBack(undone(id, { isManager: false })),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("is refused once the planned manager it puts back is removed, being filled, or reports to the hire", async () => {
    const movedFrom = async (plannedManager: string) => {
      const id = await hire({ isManager: true, managerId: plannedManager });
      await changedLive(id, { managerId: await person() });
      return { id, plannedManager };
    };
    const removed = await movedFrom(await hire({ isManager: true }));
    await ok(
      await send(
        editor,
        "DELETE",
        `/api/planned-hires/${removed.plannedManager}`,
      ),
    );
    await approved({ plannedHires: [removed.plannedManager] });
    const beingFilled = await movedFrom(await hire({ isManager: true }));
    await filled(beingFilled.plannedManager, newPerson());
    const reporting = await movedFrom(await hire({ isManager: true }));
    await changedLive(reporting.plannedManager, { managerId: reporting.id });

    for (const { id, plannedManager } of [removed, beingFilled, reporting]) {
      await expect(
        putBack(undone(id, { managerId: plannedManager })),
      ).rejects.toBeInstanceOf(ConflictError);
      expect((await liveHire(id))?.managerHireId).toBeNull();
    }
  });
});
