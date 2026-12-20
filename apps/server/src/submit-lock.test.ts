// SPDX-License-Identifier: Apache-2.0

// Integration tests for Submit locked while another account's draft waits, against a PostgreSQL
// server of its own: a private change to a value another's waiting draft changes stays private, and
// names whose draft holds it, until that draft is approved, rejected or its discard is submitted.
// A discard or an undo it would hold part of is refused instead.

import { drafts } from "@fathom/db";
import type { ProjectPlan, UnpublishedPublished } from "@fathom/shared";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, testPosition, unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  changesOf,
  closeUnpublishedTests,
  decide,
  discard,
  keepingSide,
  livePeople,
  personOf,
  publish,
  saved,
  send,
  startUnpublishedTests,
  test,
  undo,
  type User,
  user,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const renamed = (who: User, person: string) =>
  saved(who, "PATCH", `/api/people/${person}`, {
    preferredName: unique("Fictional Renamed"),
  });

const submitted = async (who: User, drafts?: object) => {
  const response = await send(
    who,
    "POST",
    "/api/unpublished/publish",
    drafts === undefined ? undefined : { drafts },
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json<UnpublishedPublished>();
};

const heldOf = async (who: User) =>
  (await changesOf(who)).map(({ key, heldBy }) => ({
    key,
    names: heldBy?.names,
  }));

// A live person whose name Alice changed and submitted, so her draft waits.
async function waitingRename(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await renamed(alice, person);
  await publish(alice);
  return person;
}

// A live person Bob renamed privately before Alice renamed them and submitted, as the owner's flow
// has it, so Bob's change starts from the live name and Alice's draft waits.
async function bothRename(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await renamed(bob, person);
  await renamed(alice, person);
  await publish(alice);
  return person;
}

describe("Submit while another's draft waits", () => {
  it("leaves a change to a value that draft changes private, naming whose draft holds it", async () => {
    // Given Alice's waiting rename and Bob's own private rename of the same person
    const person = await waitingRename();
    await renamed(bob, person);

    // Then Bob's change names Alice's draft, and his Submit leaves it private
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: [alice.name] },
    ]);
    expect(await submitted(bob)).toEqual({ total: 0, left: 0, waiting: 1 });
    expect(await changesOf(bob)).toHaveLength(1);
    expect((await personOf(approver, person))?.draft?.madeBy).toBe(alice.name);

    await discard(bob);
  });

  it("submits a change to another value of the record, which joins the waiting draft", async () => {
    // Given Alice's waiting rename, and Bob's change to the person's employee ID
    const person = await waitingRename();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      employeeId: unique("E"),
    });

    // Then nothing holds it, and it goes
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
  });

  it("submits the free changes and leaves the held ones private", async () => {
    // Given Bob's change held by Alice's draft, and one to another person nothing holds
    const held = await waitingRename();
    const [free = ""] = await livePeople(1);
    await renamed(bob, held);
    await renamed(bob, free);

    // Then Submit sends the free one alone
    expect(await submitted(bob)).toEqual({ total: 1, left: 0, waiting: 1 });
    expect((await changesOf(bob)).map(({ key }) => key)).toEqual([
      `person ${held}`,
    ]);

    await discard(bob);
  });

  it("never holds a maker's own values, so they change and submit their draft again", async () => {
    const person = await waitingRename();
    await renamed(alice, person);

    expect(await heldOf(alice)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    expect(await submitted(alice)).toEqual({ total: 1, left: 0 });
  });

  it("frees the value once the draft is approved, then asks which value to keep", async () => {
    // Given Bob's change held by Alice's draft
    const person = await bothRename();

    // When an approver approves Alice's draft
    const approved = await decide("approval", { people: [person] });
    expect(approved.statusCode, approved.body).toBe(200);

    // Then Bob's change is free, and submitting it asks which value to keep
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    const asked = await send(bob, "POST", "/api/unpublished/publish");
    expect(asked.statusCode).toBe(409);
    expect(
      asked.json<{ conflicts: { state: string }[] }>().conflicts,
    ).toMatchObject([{ state: "live" }]);
    expect((await keepingSide(bob, "mine")).statusCode).toBe(200);
  });

  it("frees the value once the draft is rejected, and whoever submits first then holds it", async () => {
    // Given Bob's change held by Alice's draft
    const person = await bothRename();

    // When an approver rejects Alice's draft, it is her private change again, and Bob's is free
    const rejected = await decide("rejection", {
      people: [person],
      reason: "Fictional reason",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);

    // Then Bob submits first, and Alice's Submit waits for his draft
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
    expect(await heldOf(alice)).toEqual([
      { key: `person ${person}`, names: [bob.name] },
    ]);
    expect(await submitted(alice)).toEqual({ total: 0, left: 0, waiting: 1 });

    await discard(alice);
  });

  it("frees the value at once once the draft is discarded", async () => {
    // Given Bob's change held by Alice's draft
    const person = await waitingRename();
    await renamed(bob, person);
    expect((await heldOf(bob))[0]?.names).toEqual([alice.name]);

    // When Alice discards her draft
    const discarded = await send(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );
    expect(discarded.statusCode, discarded.body).toBeLessThan(300);

    // Then nothing holds Bob's change
    expect((await heldOf(bob))[0]?.names).toBeUndefined();

    await discard(bob);
  });

  it("leaves a change to one record whole and private where the draft holds one of its values.", async () => {
    // Given Alice's waiting rename, and Bob's private rename and new employee ID for the person
    const person = await waitingRename();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
      employeeId: unique("E"),
    });

    // Then Submit sends neither, keeping both values in his change
    expect(await submitted(bob)).toEqual({ total: 0, left: 0, waiting: 1 });
    const [kept] = await changesOf(bob);
    expect(kept?.key).toBe(`person ${person}`);
    expect((await personOf(approver, person))?.draft?.changed).toEqual([
      "preferredName",
    ]);

    await discard(bob);
  });

  // A live person whose name Alice changed and submitted, and Bob then set back to the live one.
  async function setBack(): Promise<{ person: string; live: string }> {
    const [person = ""] = await livePeople(1);
    const live = String((await personOf(approver, person))?.preferredName);
    await renamed(alice, person);
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, { preferredName: live });
    return { person, live };
  }

  it("holds a value set back to live as any other, then submits it once the draft is approved", async () => {
    // Given Alice's waiting rename, which Bob set back to the live name
    const { person, live } = await setBack();

    // Then his change names Alice's draft, and his Submit leaves both as they are
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: [alice.name] },
    ]);
    expect(await submitted(bob)).toEqual({ total: 0, left: 0, waiting: 1 });
    expect(await changesOf(bob)).toMatchObject([
      { discarded: true, setBack: true },
    ]);
    expect((await personOf(approver, person))?.draft?.madeBy).toBe(alice.name);

    // When Alice's draft is approved, Bob's change is free, and puts the name back
    const approved = await decide("approval", { people: [person] });
    expect(approved.statusCode, approved.body).toBe(200);
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
    expect((await personOf(approver, person))?.preferredName).toBe(live);
  });

  it("leaves nothing of a value set back once the draft is discarded", async () => {
    // Given Alice's waiting rename, which Bob set back to the live name
    const { person, live } = await setBack();

    // When Alice discards it
    await saved(alice, "DELETE", `/api/people/${person}/draft`);

    // Then nothing of Bob's is left, and the name is as it was
    expect(await changesOf(bob)).toEqual([]);
    expect((await personOf(bob, person))?.preferredName).toBe(live);
  });

  it("gives a maker their part back though they had set it back, once another discards the draft", async () => {
    // Given a draft with Alice's rename and Bob's employee ID, which Bob privately set back
    const person = await waitingRename();
    const live = String((await personOf(bob, person))?.employeeId);
    const employeeId = unique("E");
    await saved(bob, "PATCH", `/api/people/${person}`, { employeeId });
    await publish(bob);
    await saved(bob, "PATCH", `/api/people/${person}`, { employeeId: live });

    // When Alice discards the draft
    await saved(alice, "DELETE", `/api/people/${person}/draft`);

    // Then the part Bob had submitted is his private change again
    expect(await changesOf(bob)).toMatchObject([
      { key: `person ${person}`, action: "changed" },
    ]);
    expect((await personOf(bob, person))?.employeeId).toBe(employeeId);
    await discard(bob);
  });

  it("keeps the rest of a change where one value was set back, once the draft is rejected", async () => {
    // Given Alice's waiting rename, which Bob set back, changing the employee ID too
    const { person } = await setBack();
    const employeeId = unique("E");
    await saved(bob, "PATCH", `/api/people/${person}`, { employeeId });

    // When an approver rejects Alice's draft
    await decide("rejection", { people: [person], reason: "Fictional reason" });

    // Then Bob's other change is still his, and submits though Alice submits her rename again
    await publish(alice);
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
    expect((await personOf(approver, person))?.draft?.changed).toEqual(
      expect.arrayContaining(["employeeId", "preferredName"]),
    );
  });

  it("puts a manager's day back once a draft changing that day alone is approved", async () => {
    // Given a person whose manager's day Alice changed and submitted, and Bob set back
    const [person = "", managerId = ""] = await livePeople(2);
    const given = async (who: User, managerFrom: string) => {
      const change = { managerId, managerFrom };
      await saved(who, "PATCH", `/api/people/${person}`, change);
    };
    await saved(alice, "PATCH", `/api/people/${managerId}`, {
      isManager: true,
    });
    await publish(alice);
    await decide("approval", { people: [managerId] });
    await given(alice, "2025-01-01");
    await publish(alice);
    await decide("approval", { people: [person] });
    await given(alice, "2025-02-01");
    await publish(alice);
    await given(bob, "2025-01-01");
    expect(await heldOf(bob)).toMatchObject([{ names: [alice.name] }]);

    // When Alice's draft is approved, and Bob submits
    await decide("approval", { people: [person] });
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });

    // Then the day going back waits for approval
    expect((await personOf(approver, person))?.draft?.changed).toContain(
      "managerFrom",
    );
  });

  it("leaves nothing of a value set back once its maker takes it out of a draft that stays", async () => {
    // Given Alice's waiting rename, which Bob set back, with the approver's employee ID beside it
    const { person, live } = await setBack();
    await saved(approver, "PATCH", `/api/people/${person}`, {
      employeeId: unique("E"),
    });
    await publish(approver);

    // When Alice sets her own rename back and submits
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: live,
    });
    await publish(alice);

    // Then nothing of Bob's is left, and the employee ID still waits
    expect(await changesOf(bob)).toEqual([]);
    expect((await personOf(bob, person))?.draft?.changed).toEqual([
      "employeeId",
    ]);
  });

  it("leaves nothing of a value set back by someone whose own change was rejected before", async () => {
    // Given Alice's rejected rename, then Bob's waiting one, which Alice set back
    const [person = ""] = await livePeople(1);
    const live = String((await personOf(approver, person))?.preferredName);
    const reason = "Fictional reason";
    await renamed(alice, person);
    await publish(alice);
    await decide("rejection", { people: [person], reason });
    await renamed(bob, person);
    await publish(bob);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: live,
    });
    expect(await heldOf(alice)).toMatchObject([{ names: [bob.name] }]);

    // When Bob's is rejected too
    await decide("rejection", { people: [person], reason });

    // Then nothing of Alice's is left
    expect(await changesOf(alice)).toEqual([]);
    await discard(bob);
  });

  it("leaves nothing of a value set back once the draft is rejected", async () => {
    // Given Alice's waiting rename, which Bob set back to the live name
    const { person, live } = await setBack();

    // When an approver rejects it
    const rejected = await decide("rejection", {
      people: [person],
      reason: "Fictional reason",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);

    // Then nothing of Bob's is left, Alice has her change back, and the name is as it was
    expect(await changesOf(bob)).toEqual([]);
    expect(await changesOf(alice)).toMatchObject([
      { key: `person ${person}`, reason: "Fictional reason" },
    ]);
    expect((await personOf(approver, person))?.preferredName).toBe(live);
    await discard(alice);
  });

  it("lets a maker set their own part back, leaving the rest of the draft waiting", async () => {
    // Given a waiting draft with Alice's rename and Bob's employee ID
    const person = await waitingRename();
    const live = String((await personOf(bob, person))?.employeeId);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      employeeId: unique("E"),
    });
    await publish(bob);

    // When Bob sets his part back
    await saved(bob, "PATCH", `/api/people/${person}`, { employeeId: live });

    // Then it goes, and Alice's part stays
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
    expect((await personOf(approver, person))?.draft?.changed).toEqual([
      "preferredName",
    ]);
  });

  it("takes another's new milestone with the project it belongs to", async () => {
    // Given a live project, with a new milestone another account submitted
    const manager = await user("product-manager");
    const name = unique("Fictional Project");
    const projectOf = async () =>
      (await send(approver, "GET", "/api/projects"))
        .json<ProjectPlan>()
        .projects.find((project) => project.name === name);
    await saved(approver, "POST", "/api/projects", { records: [{ name }] });
    await publish(approver);
    const id = String((await projectOf())?.id);
    const added = await decide("approval", {
      records: [{ type: "project", id }],
    });
    expect(added.statusCode, added.body).toBe(200);
    await saved(manager, "POST", "/api/milestones", {
      records: [
        {
          name: unique("Fictional Milestone"),
          projectId: id,
          date: "2990-01-01",
        },
      ],
    });
    await publish(manager);

    // When the project is removed, its removal and the milestone's discard both go
    await saved(approver, "DELETE", `/api/projects/${id}`);
    expect(await submitted(approver)).toEqual({ total: 2, left: 0 });
    const project = await projectOf();
    expect(project?.draft?.action).toBe("deleted");
    expect(project?.milestones).toEqual([]);
  });

  it("discards only the private change under a draft made since, which stays waiting", async () => {
    // Given Bob's private rename, then Alice's waiting rename of the same person
    const person = await bothRename();

    // When Bob discards the draft
    const taken = await send(bob, "DELETE", `/api/people/${person}/draft`);
    expect(taken.statusCode, taken.body).toBeLessThan(300);

    // Then Alice's draft waits for everyone, with nothing of Bob's left to submit
    expect(await personOf(approver, person)).toMatchObject({
      draft: { state: "waiting", editors: [alice.name] },
    });
    expect(await changesOf(bob)).toEqual([]);
    await decide("approval", { people: [person] });
  });

  it("lets an approver with a change held by the draft still decide it", async () => {
    // Given Alice's waiting rename, and the approver's own private rename of the same person
    const person = await waitingRename();
    await renamed(approver, person);
    expect((await heldOf(approver))[0]?.names).toEqual([alice.name]);

    // Then the approver may still approve Alice's draft
    const approved = await decide("approval", { people: [person] });
    expect(approved.statusCode, approved.body).toBe(200);

    await discard(approver);
  });
});

describe("discarding part of a fill another's draft holds", () => {
  const refusal =
    "Another draft this would change is waiting. It must be approved, rejected or discarded first.";

  // A live planned manager, so a fill changes the person too, turning on Has reports.
  async function approvedHire(details: object = {}): Promise<string> {
    const { ids } = await saved<{ ids: string[] }>(
      alice,
      "POST",
      "/api/planned-hires",
      {
        hires: [
          {
            name: unique("Fictional Opening"),
            isManager: true,
            ...details,
            positionId: testPosition,
            stateId: await builtInChoice(
              test.connection,
              "hiring-states",
              "open",
            ),
          },
        ],
      },
    );
    const [hire = ""] = ids;
    await publish(alice);
    const approved = await decide("approval", { plannedHires: [hire] });
    expect(approved.statusCode, approved.body).toBe(200);
    return hire;
  }

  // A live person Alice filled a live hire with, and submitted, after the change to the hire given,
  // and Bob then renamed and submitted.
  async function filledThenRenamed(
    change?: object,
  ): Promise<{ person: string; hire: string }> {
    const hire = await approvedHire();
    const [person = ""] = await livePeople(1);
    if (change !== undefined) {
      await saved(alice, "PATCH", `/api/planned-hires/${hire}`, change);
    }
    await saved(alice, "POST", `/api/planned-hires/${hire}/fill`, {
      by: "existing person",
      personId: person,
    });
    await publish(alice);
    await renamed(bob, person);
    await publish(bob);
    return { person, hire };
  }

  it("is refused, changing nothing, where the hire's draft changes something else too", async () => {
    const { person, hire } = await filledThenRenamed({
      targetDate: "2027-03-15",
    });
    const before = await personOf(approver, person);

    const answer = await send(bob, "DELETE", `/api/people/${person}/draft`);

    expect(answer.statusCode, answer.body).toBe(409);
    expect(answer.json<{ error: string }>().error).toBe(refusal);
    expect(await personOf(approver, person)).toEqual(before);
    expect(await changesOf(bob)).toEqual([]);
    // And the hire's draft, the fill included, is still its maker's to discard
    await saved(alice, "DELETE", `/api/planned-hires/${hire}/draft`);
  });

  it.each([
    ["another's draft of the person waits", true],
    ["nobody else has a draft", false],
  ])(
    "stays private, with the user's other change, where the fill was never submitted and %s",
    async (_, othersWait) => {
      // Given Alice's private fill of a hire and private ID for the person who fills it
      const hire = await approvedHire();
      const [person = ""] = await livePeople(1);
      await saved(alice, "POST", `/api/planned-hires/${hire}/fill`, {
        by: "existing person",
        personId: person,
      });
      if (othersWait) {
        await renamed(bob, person);
        await publish(bob);
      }
      await renamed(alice, person);
      const own = (await personOf(alice, person))?.preferredName;
      const before = await personOf(approver, person);

      // When Alice discards the hire's private change
      await saved(alice, "DELETE", `/api/planned-hires/${hire}/draft`);

      // Then nobody else sees anything of it, and her rename is still hers alone
      expect(await personOf(approver, person)).toEqual(before);
      expect((await personOf(alice, person))?.preferredName).toBe(own);
      expect(own).not.toBe(before?.preferredName);
      await discard(alice);
      await discard(bob);
    },
  );

  it("leaves another's submitted change to what a fill never submitted changes too", async () => {
    // Given Alice's private fill, turning on Has reports, which Bob then turns on and submits
    const hire = await approvedHire();
    const [person = ""] = await livePeople(1);
    await saved(alice, "POST", `/api/planned-hires/${hire}/fill`, {
      by: "existing person",
      personId: person,
    });
    await saved(bob, "PATCH", `/api/people/${person}`, { isManager: true });
    await publish(bob);
    const before = await personOf(approver, person);
    expect(before?.draft?.changed).toEqual(["isManager"]);

    await saved(alice, "DELETE", `/api/planned-hires/${hire}/draft`);

    expect(await personOf(approver, person)).toEqual(before);
    expect(await changesOf(alice)).toEqual([]);
    await discard(bob);
  });

  it("leaves another's submitted rename the user privately took back before the fill's discard", async () => {
    // Given Bob's submitted rename, which Alice privately sets back, between her fill and its discard
    const hire = await approvedHire();
    const [person = ""] = await livePeople(1);
    const live = (await personOf(approver, person))?.preferredName;
    await saved(alice, "POST", `/api/planned-hires/${hire}/fill`, {
      by: "existing person",
      personId: person,
    });
    await renamed(bob, person);
    await publish(bob);
    const before = await personOf(approver, person);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: live,
    });

    await saved(alice, "DELETE", `/api/planned-hires/${hire}/draft`);

    expect(await personOf(approver, person)).toEqual(before);
    await discard(alice);
    expect(await personOf(approver, person)).toEqual(before);
    await discard(bob);
  });

  it.each(["the person who fills it", "a hire under it"])(
    "leaves another's submitted removal of %s where the fill was never submitted",
    async (removed) => {
      // Given Alice's private fill of a planned manager, and Bob's submitted removal
      const isPerson = removed === "the person who fills it";
      const hire = await approvedHire();
      const [person = ""] = await livePeople(1);
      const reports: string[] = [];
      if (!isPerson) {
        reports.push(await approvedHire({ isManager: false, managerId: hire }));
        // Only someone already marked a manager may have hires put back under them.
        await saved(alice, "PATCH", `/api/people/${person}`, {
          isManager: true,
        });
        await publish(alice);
        const marked = await decide("approval", { people: [person] });
        expect(marked.statusCode, marked.body).toBe(200);
      }
      const gone = reports[0] ?? person;
      await saved(alice, "POST", `/api/planned-hires/${hire}/fill`, {
        by: "existing person",
        personId: person,
      });
      await saved(
        bob,
        "DELETE",
        isPerson ? `/api/people/${person}` : `/api/planned-hires/${gone}`,
      );
      await publish(bob);
      const removals = () =>
        test.connection
          .select()
          .from(drafts)
          .where(inArray(drafts.recordId, [person, hire, gone]));
      const before = await removals();
      expect(before).toMatchObject([{ recordId: gone, action: "deleted" }]);

      const { changeSetId } = await saved<{ changeSetId: string }>(
        alice,
        "DELETE",
        `/api/planned-hires/${hire}/draft`,
      );

      expect(await removals()).toEqual(before);
      expect(await changesOf(alice)).toEqual([]);

      // And undoing it puts her fill back, still private, over the removal
      const undone = await undo(alice, changeSetId);
      expect(undone.statusCode, undone.body).toBe(200);
      expect(await changesOf(alice)).not.toEqual([]);
      expect(await removals()).toEqual(before);
      await discard(alice);
      await discard(bob);
    },
  );

  it("takes effect for everyone where the hire's draft is the fill alone", async () => {
    const { person, hire } = await filledThenRenamed();

    const { changeSetId } = await saved<{ changeSetId: string }>(
      bob,
      "DELETE",
      `/api/people/${person}/draft`,
    );

    expect((await personOf(approver, person))?.draft).toBeUndefined();
    const unfilled = await decide("approval", { plannedHires: [hire] });
    expect(unfilled.statusCode, unfilled.body).not.toBe(200);
    expect(await changesOf(bob)).toEqual([]);
    const undone = await undo(bob, changeSetId);
    expect(undone.statusCode, undone.body).toBe(200);
    expect((await personOf(approver, person))?.draft).toBeDefined();
    expect(await changesOf(bob)).toEqual([]);
  });
});
