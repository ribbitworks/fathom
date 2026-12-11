// SPDX-License-Identifier: Apache-2.0

// Integration tests for a fill's draft, against a migrated PostgreSQL server: approving,
// rejecting, discarding, resubmitting and undoing it as one draft, a fill waiting for approval, other
// users' changes, and a hire with a rejected draft.

import { type ChangeHistory, startingRoles } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  generalApprover,
  ok,
  rejectedInPlace,
  testPosition,
  unique,
  type User,
} from "./test-app.ts";
import {
  test,
  editor,
  proposed,
  send,
  partOfFill,
  approve,
  approved,
  reject,
  person,
  hire,
  fill,
  newPerson,
  existing,
  filled,
  rowOf,
  rowNamed,
  hireOf,
  liveHire,
  startFillTests,
  closeFillTests,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

describe("a fill's draft", () => {
  it("is rejected whole when any part of it is rejected", async () => {
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });
    const body = newPerson();
    await filled(id, body);
    const added = String((await rowNamed(body.preferredName))?.id);

    await ok(await reject({ people: [added] }));

    expect((await hireOf(id))?.draft?.state).toBe("rejected");
    expect((await hireOf(report))?.draft?.state).toBe("rejected");
    expect((await rowOf(added))?.draft?.state).toBe("rejected");
  });

  it("is submitted again whole from any part of it", async () => {
    const id = await hire();
    const body = newPerson();
    await filled(id, body);
    await ok(await reject({ plannedHires: [id] }));
    const added = String((await rowNamed(body.preferredName))?.id);

    await ok(
      await send(editor, "POST", "/api/unpublished/publish", {
        drafts: { people: [added] },
      }),
    );

    expect((await hireOf(id))?.draft?.state).toBe("waiting");
    expect((await rowOf(added))?.draft?.state).toBe("waiting");
  });

  it("is resubmitted whole from any part of it, rejected where it stands", async () => {
    const id = await hire();
    const body = newPerson();
    await filled(id, body);
    const added = String((await rowNamed(body.preferredName))?.id);
    for (const record of [
      { type: "planned-hire", id },
      { type: "person", id: added },
    ]) {
      await rejectedInPlace(test, record, "Fictional reason");
    }

    await ok(
      await send(editor, "DELETE", `/api/people/${added}/draft/rejection`),
    );

    expect((await hireOf(id))?.draft?.state).toBe("waiting");
    expect((await rowOf(added))?.draft?.state).toBe("waiting");
  });

  it("is taken out of the rest of the fill's drafts when any part is discarded, keeping their other changes", async () => {
    // Given a planned manager whose own draft moves its target date, filled by a transfer
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-06-01",
      }),
    );
    await filled(id, existing(transfer));

    // When the transfer's draft is discarded
    await ok(await send(editor, "DELETE", `/api/people/${transfer}/draft`));

    // Then the hire keeps its new target date but is no longer filled, and its hire is back under it
    const kept = await hireOf(id);
    expect(kept?.filler).toBeUndefined();
    expect(kept?.draft?.changed).toEqual(["targetDate"]);
    expect((await hireOf(report))?.draft).toBeUndefined();
    expect((await rowOf(transfer))?.draft).toBeUndefined();
  });

  it("leaves the rest of the fill's drafts with their makers when someone else discards any part", async () => {
    // Given a planned manager whose own draft moves its target date, filled by a transfer, and
    // another editor's change to the transfer's draft
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-06-01",
      }),
    );
    await filled(id, existing(transfer));
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await send(other, "PATCH", `/api/people/${transfer}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );

    // When the other editor discards the transfer's draft
    await ok(await send(other, "DELETE", `/api/people/${transfer}/draft`));

    // Then the hire's draft is still its maker's: needing another approver, and theirs to discard
    expect((await hireOf(id))?.draft).toMatchObject({
      discardable: true,
      needsOtherApprover: true,
    });
    expect(
      (await send(editor, "DELETE", `/api/planned-hires/${id}/draft`))
        .statusCode,
    ).toBe(200);
  });

  it("is undone whole after any part is discarded, the drafts it kept included", async () => {
    // Given a planned manager whose own draft moves its target date, filled by a transfer, and the
    // transfer's draft discarded
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-06-01",
      }),
    );
    await filled(id, existing(transfer));
    const fillOf = async () => {
      const kept = await hireOf(id);
      return [
        kept?.filler,
        kept?.draft?.changed,
        (await rowOf(transfer))?.draft?.changed,
      ];
    };
    const before = await fillOf();
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(editor, "DELETE", `/api/people/${transfer}/draft`),
    );

    // When the discard is undone
    await ok(await send(editor, "POST", `/api/undo/${changeSetId}`));

    // Then the whole fill is back
    expect(await fillOf()).toEqual(before);
  });

  it("puts a transfer's manager back when discarded from the hire, keeping their other changes", async () => {
    // Given a transfer filling a hire under another manager, then renamed in the same draft
    const before = await person();
    const transfer = await person({ isManager: false, managerId: before });
    const id = await hire({ managerId: await person() });
    await filled(id, existing(transfer));
    const renamed = unique("Fictional Renamed");
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        preferredName: renamed,
      }),
    );

    // When the hire's draft is discarded
    await ok(await send(editor, "DELETE", `/api/planned-hires/${id}/draft`));

    // Then the transfer keeps their new name, under their manager as before
    const kept = await rowOf(transfer);
    expect(kept?.preferredName).toBe(renamed);
    expect(kept?.manager?.id).toBe(before);
    expect(kept?.draft?.changed).toEqual(["preferredName"]);
  });

  it("leaves its discarder's other change to the fill's record counting, published with the discard", async () => {
    // Given Dan, who may not approve his own, renaming a transfer moved under a hire's manager by
    // filling it, then discarding the hire's draft, which takes the fill out of the transfer's
    // draft
    const dan = await test.signedIn([
      "people:view",
      "people:edit",
      "people:approve",
      "personal:view",
      "personal:edit",
      "confidential:view",
      "confidential:edit",
      "hiring-plan:view",
      "hiring-plan:edit",
      "hiring-plan:approve",
    ]);
    const transfer = await person({
      isManager: false,
      managerId: await person(),
    });
    const id = await hire({ managerId: await person() });
    await filled(id, existing(transfer));
    const each = { publish: false };
    await ok(
      await send(
        dan,
        "PATCH",
        `/api/people/${transfer}`,
        { preferredName: unique("Fictional Renamed") },
        each,
      ),
    );
    // Only someone who changed the hire's draft may discard it.
    await ok(
      await send(
        dan,
        "PATCH",
        `/api/planned-hires/${id}`,
        { targetDate: "2099-06-01" },
        each,
      ),
    );
    await ok(
      await send(dan, "DELETE", `/api/planned-hires/${id}/draft`, {}, each),
    );
    await ok(await send(dan, "POST", "/api/unpublished/publish"));

    // When Dan approves the transfer's draft alone
    const approving = await send(dan, "POST", "/api/drafts/approval", {
      people: [transfer],
    });

    // Then he is refused, his rename still standing
    expect(approving.statusCode, approving.body).toBe(403);
    expect(errorOf(approving)).toBe(
      "Drafts changed by the approver need another approver",
    );
  });

  it("discards the whole draft of the record asked for, and a person the fill adds", async () => {
    const id = await hire({ managerId: await person() });
    const body = newPerson();
    await filled(id, body);

    await ok(await send(editor, "DELETE", `/api/planned-hires/${id}/draft`));

    expect((await hireOf(id))?.draft).toBeUndefined();
    expect(await rowNamed(body.preferredName)).toBeUndefined();
  });

  it("is discarded while someone else is changing part of it, unpublished", async () => {
    const id = await hire({ isManager: true });
    const report = await hire({ managerId: id });
    await filled(id, newPerson());
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await send(
        other,
        "PATCH",
        `/api/planned-hires/${report}`,
        { targetDate: "2099-07-01" },
        { publish: false },
      ),
    );

    await ok(await send(editor, "DELETE", `/api/planned-hires/${id}/draft`));

    expect((await hireOf(id))?.filler).toBeUndefined();
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("is not discarded or resent through its person by a role that may not change the hiring plan", async () => {
    const id = await hire();
    const body = newPerson();
    await filled(id, body);
    const added = String((await rowNamed(body.preferredName))?.id);
    const peopleOnly = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
    ]);

    const response = await send(
      peopleOnly,
      "DELETE",
      `/api/people/${added}/draft`,
    );

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "This draft is part of filling a planned hire, which this role can't change",
    );
  });

  it("is not discarded through its person by a role that doesn't change the hiring plan's class", async () => {
    const id = await hire();
    const body = newPerson();
    await filled(id, body);
    const added = String((await rowNamed(body.preferredName))?.id);
    const withoutClass = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
      "hiring-plan:view",
      "hiring-plan:edit",
    ]);

    const response = await send(
      withoutClass,
      "DELETE",
      `/api/people/${added}/draft`,
    );

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "This draft is part of filling a planned hire, which this role can't change",
    );
  });

  it("is not approved through its person by an Approver who approves people but not planned hires", async () => {
    const id = await hire();
    const body = newPerson();
    await filled(id, body);
    const added = String((await rowNamed(body.preferredName))?.id);
    const peopleApprover = await test.signedIn([
      "people:view",
      "personal:view",
      "people:approve",
    ]);

    const response = await approve({ people: [added] }, peopleApprover);

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "This draft is part of filling a planned hire, which this role can't decide",
    );
    expect((await liveHire(id))?.filledBy).toBeNull();
  });

  it("names a new person a fill adds in the change history only to those who see Personal details", async () => {
    // Given a planned manager, with a hire reporting to it, filled with someone who starts later
    const id = await hire({ isManager: true });
    await hire({ managerId: id });
    const body = newPerson();
    const changeSetId = await filled(id, body);
    const recordsSeen = async (who: User) => {
      const { entries } = await ok<ChangeHistory>(
        await send(who, "GET", "/api/changes"),
      );
      return entries.find((entry) => entry.id === changeSetId)?.records ?? [];
    };
    // Only the hire filled changes who fills it, and only its report its manager.
    const value = (
      records: Awaited<ReturnType<typeof recordsSeen>>,
      field: string,
    ) =>
      records
        .flatMap((record) =>
          record.kind === "planned-hire" ? record.fields : [],
        )
        .find((one) => one.field === field)?.newValue;
    const withoutPersonal = await test.signedIn(generalApprover);

    // Then the editor sees the person, who fills the hire and manages its report
    const edited = await recordsSeen(editor);
    expect(edited.some(({ name }) => name === body.preferredName)).toBe(true);
    expect(value(edited, "filledBy")).toBe(body.preferredName);
    expect(value(edited, "managerId")).toBe(body.preferredName);
    // And the Project Manager sees the hires changed, but nobody named
    const seen = await recordsSeen(withoutPersonal);
    expect(seen.some(({ name }) => name === body.preferredName)).toBe(false);
    expect(value(seen, "filledBy")).toBeNull();
    expect(value(seen, "managerId")).toBeNull();
  });

  it("names someone already in Fathom who fills a hire in the change history only to those who see Personal details", async () => {
    const transfer = await person({ isManager: false });
    const changeSetId = await filled(await hire(), existing(transfer));
    const filler = async (who: User) => {
      const { entries } = await ok<ChangeHistory>(
        await send(who, "GET", "/api/changes"),
      );
      return entries
        .find((entry) => entry.id === changeSetId)
        ?.records.flatMap(({ fields }) => fields)
        .find(({ field }) => field === "filledBy")?.newValue;
    };
    const withoutPersonal = await test.signedIn(generalApprover);

    expect(await filler(editor)).not.toBeNull();
    expect(await filler(withoutPersonal)).toBeNull();
  });

  it("is not rejected by an Approver who does not see Personal details", async () => {
    const id = await hire();
    await filled(id, newPerson());
    const withoutPersonal = await test.signedIn(generalApprover);

    const response = await send(
      withoutPersonal,
      "POST",
      "/api/drafts/rejection",
      {
        plannedHires: [id],
        reason: "Fictional reason",
      },
    );

    expect(response.statusCode).toBe(403);
    expect((await hireOf(id))?.draft?.state).toBe("waiting");
  });

  it("is undone whole for a planned manager filled by a transfer", async () => {
    const transfer = await person({ isManager: false });
    const id = await hire({ isManager: true, managerId: await person() });
    const report = await hire({ managerId: id });
    const changeSetId = await filled(id, existing(transfer));

    await ok(await send(editor, "POST", `/api/undo/${changeSetId}`));

    expect((await hireOf(id))?.draft).toBeUndefined();
    expect((await hireOf(report))?.draft).toBeUndefined();
    expect((await rowOf(transfer))?.draft).toBeUndefined();
  });

  it("is undone whole", async () => {
    const id = await hire();
    const body = newPerson();
    const changeSetId = await filled(id, body);

    await ok(await send(editor, "POST", `/api/undo/${changeSetId}`));

    expect((await hireOf(id))?.draft).toBeUndefined();
    expect(await rowNamed(body.preferredName)).toBeUndefined();
  });

  it("needs an Approver who sees start and end dates, since it holds a start date or a reporting line", async () => {
    const id = await hire();
    await filled(id, newPerson());
    const withoutPersonal = await test.signedIn(generalApprover);

    const response = await approve({ plannedHires: [id] }, withoutPersonal);

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "A fill names who fills the hire, so an Approver who sees start and end dates must decide it",
    );
    expect((await liveHire(id))?.filledBy).toBeNull();
  });

  describe("for a role short of the sight deciding it needs", () => {
    // An Engineering Director without Personal data, who still edits and approves the hiring plan
    // and approves their own drafts.
    const withoutPersonal = startingRoles[
      "engineering-director"
    ].permissions.filter((permission) => permission !== "personal:edit");
    const marks = async (id: string, who: User) => {
      const draft = (await rowOf(id, who))?.draft;
      return {
        needsOtherApprover: draft?.needsOtherApprover,
        holdsUnseen: draft?.holdsUnseen,
      };
    };
    const unmarked = { needsOtherApprover: undefined, holdsUnseen: undefined };

    it("is marked as needing another approver, which it can't decide, only for an Approver who doesn't see start and end dates", async () => {
      const id = await hire();
      await filled(id, newPerson());

      expect(await marks(id, await test.signedIn(generalApprover))).toEqual({
        needsOtherApprover: true,
        holdsUnseen: true,
      });
      expect(
        await marks(id, await test.signedIn("engineering-director")),
      ).toEqual(unmarked);
    });

    it("is not marked for a role that doesn't approve it", async () => {
      const id = await hire();
      await filled(id, newPerson());
      const notApproving = generalApprover.filter(
        (permission) =>
          permission !== "people:approve" &&
          permission !== "hiring-plan:approve",
      );

      expect(await marks(id, await test.signedIn(notApproving))).toEqual(
        unmarked,
      );
    });

    it("leaves unmarked the reader's own unpublished draft of a record in it", async () => {
      // Given a published fill whose hire the reader then changes without publishing
      const id = await hire();
      await filled(id, newPerson());
      const who = await test.signedIn(withoutPersonal);
      await ok(
        await send(
          who,
          "PATCH",
          `/api/planned-hires/${id}`,
          { targetDate: "2099-07-01" },
          { publish: false },
        ),
      );

      // Then the reader's draft of the hire is not marked
      expect((await rowOf(id, who))?.draft?.unpublished).toBe(true);
      expect(await marks(id, who)).toEqual(unmarked);
    });
  });

  it("is published whole when only its planned hire is chosen", async () => {
    // Given a hire filled with a new person, left unpublished
    const id = await hire();
    const body = newPerson();
    await ok(await fill(id, body, editor, { publish: false }));
    const added = String((await rowNamed(body.preferredName))?.id);
    expect((await rowOf(added))?.draft?.unpublished).toBe(true);

    // When the planned hire alone is published
    const { total } = await ok<{ total: number }>(
      await send(editor, "POST", "/api/unpublished/publish", {
        drafts: { plannedHires: [id] },
      }),
    );

    // Then the new person filling it is published with it, waiting for approval as others see it
    expect(total).toBe(2);
    const other = await test.signedIn("engineering-director");
    expect((await rowOf(added, other))?.draft?.state).toBe("waiting");
    expect((await hireOf(id))?.draft?.state).toBe("waiting");
  });
});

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

describe("a fill and other users' changes", () => {
  it("is drafted while another user is changing a hire that reports to the planned manager, unpublished", async () => {
    const id = await hire({ isManager: true });
    const report = await hire({ managerId: id });
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await send(
        other,
        "PATCH",
        `/api/planned-hires/${report}`,
        { targetDate: "2099-10-01" },
        { publish: false },
      ),
    );

    await filled(id, newPerson());

    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("is drafted while another user is changing the person filling it, unpublished", async () => {
    const transfer = await person({ isManager: false });
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await send(
        other,
        "PATCH",
        `/api/people/${transfer}`,
        { preferredName: unique("Fictional Renamed") },
        { publish: false },
      ),
    );

    await filled(await hire(), existing(transfer));

    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("is not decided by an Approver who approves planned hires but not people", async () => {
    const id = await hire();
    await filled(id, newPerson());
    const hiresApprover = await test.signedIn([
      "people:view",
      "personal:view",
      "hiring-plan:view",
      "confidential:view",
      "hiring-plan:approve",
    ]);

    const approving = await approve({ plannedHires: [id] }, hiresApprover);
    const rejecting = await send(
      hiresApprover,
      "POST",
      "/api/drafts/rejection",
      { plannedHires: [id], reason: "Fictional reason" },
    );

    for (const response of [approving, rejecting]) {
      expect(response.statusCode).toBe(403);
      expect(errorOf(response)).toBe(
        "This draft is part of filling a planned hire, which this role can't decide",
      );
    }
  });
});

describe("a hire with a rejected draft", () => {
  it("is refused until the draft is discarded", async () => {
    const id = await hire();
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${id}`, {
        targetDate: "2099-06-01",
      }),
    );
    await ok(await reject({ plannedHires: [id] }));

    const response = await fill(id, newPerson());

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This planned hire has a rejected draft; discard it or send it for approval again before filling it",
    );
    await ok(await send(editor, "DELETE", `/api/planned-hires/${id}/draft`));
    expect((await fill(id, newPerson())).statusCode).toBe(200);
  });
});
