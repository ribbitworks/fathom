// SPDX-License-Identifier: Apache-2.0

// Integration tests for a rejected draft, against a PostgreSQL server of its own: it goes back to
// each of its makers as their own private change, with the approver's reason, seen by nobody else.

import {
  accessHistory,
  changes,
  changeSets,
  userRoles,
  users,
} from "@fathom/db";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rejectedInPlace, unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  history,
  reader,
  test,
  undo,
  user,
  north,
  siteColumn,
  south,
  saved,
  send,
  personOf,
  unpublished,
  publish,
  discard,
  changesOf,
  refused,
  listOf,
  liveList,
  decide,
  draftPeople,
  livePeople,
  startUnpublishedTests,
  closeUnpublishedTests,
  personalColumn,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const reason = "Fictional reason to wait";

const reject = async (body: object) => {
  const response = await decide("rejection", { reason, ...body });
  expect(response.statusCode, response.body).toBe(200);
};

describe("a rejected draft", () => {
  it("goes back to each of its makers as their own values, rejected for the reason, and nobody else sees it", async () => {
    // Given a draft Alice and Bob each submitted part of
    const [person = ""] = await livePeople(1);
    const live = await personOf(reader, person);
    const renamed = unique("Fictional Renamed");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(bob);

    // When it is rejected
    await reject({ people: [person] });

    // Then others see no draft
    const seen = await personOf(reader, person);
    expect(seen).not.toHaveProperty("draft");
    expect(seen?.preferredName).toBe(live?.preferredName);

    // And Alice has her name back, privately, rejected for the reason, without Bob's site
    const alices = await personOf(alice, person);
    expect(alices).toMatchObject({
      preferredName: renamed,
      draft: { unpublished: true, state: "rejected", reason },
    });
    expect(alices?.values[siteColumn.id]).toEqual(live?.values[siteColumn.id]);
    expect(await unpublished(alice)).toEqual([
      { subject: renamed, action: "changed" },
    ]);

    // And Bob has his site back, without Alice's name
    const bobs = await personOf(bob, person);
    expect(bobs).toMatchObject({
      preferredName: live?.preferredName,
      values: { [siteColumn.id]: [north.id] },
      draft: { unpublished: true, state: "rejected", reason },
    });
  });

  it("is submitted again by its maker as a waiting draft", async () => {
    // Given Alice's draft, rejected back to her
    const [person = ""] = await livePeople(1);
    const renamed = unique("Fictional Resent");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    await reject({ people: [person] });

    // When she submits it
    expect(await publish(alice)).toBe(1);

    // Then everyone sees it waiting, no longer rejected
    expect(await personOf(reader, person)).toMatchObject({
      preferredName: renamed,
      draft: { state: "waiting", editors: [alice.name] },
    });
    expect((await personOf(reader, person))?.draft).not.toHaveProperty(
      "reason",
    );
  });

  it("keeps a maker's own later private change over the values it gives back", async () => {
    // Given Alice's submitted name, which she has since changed privately
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional First"),
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    const later = unique("Fictional Later");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: later,
    });

    // When the draft is rejected
    await reject({ people: [person] });

    // Then she keeps her later name, with the site she submitted
    expect(await personOf(alice, person)).toMatchObject({
      preferredName: later,
      values: { [siteColumn.id]: [north.id] },
      draft: { unpublished: true, state: "rejected", reason },
    });
  });

  it("goes back to its maker, not to an approver who holds a change of their own to it", async () => {
    // Given Alice's submitted name, and the approver's own private name for the same person
    const [person = ""] = await livePeople(1);
    const submitted = unique("Fictional Submitted");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: submitted,
    });
    await publish(alice);
    const own = unique("Fictional Own");
    await saved(approver, "PATCH", `/api/people/${person}`, {
      preferredName: own,
    });

    // When the approver rejects Alice's draft
    await reject({ people: [person] });

    // Then Alice has her name back, and the approver keeps only their own, never rejected
    expect(await personOf(alice, person)).toMatchObject({
      preferredName: submitted,
      draft: { unpublished: true, state: "rejected", reason },
    });
    expect(await personOf(approver, person)).toMatchObject({
      preferredName: own,
      draft: { unpublished: true, state: "waiting" },
    });
    await send(approver, "POST", "/api/unpublished/discard");
  });

  it("goes back whole to whoever drafted a record's addition", async () => {
    // Given Alice's submitted addition
    const [added = ""] = await draftPeople(alice, ["Fictional Addition"]);
    await publish(alice);

    // When it is rejected
    await reject({ people: [added] });

    // Then only she has it, privately, rejected
    expect(await personOf(reader, added)).toBeUndefined();
    expect(await personOf(alice, added)).toMatchObject({
      draft: {
        action: "created",
        unpublished: true,
        state: "rejected",
        reason,
      },
    });
  });
});

describe("giving a rejected draft back", () => {
  it("records a value another editor set at its own data class, hidden from those who don't see it", async () => {
    // Given Alice's addition, given a Personal value by Bob
    const { column, choice } = await personalColumn();
    const [added = ""] = await draftPeople(alice, [unique("Fictional Added")]);
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${added}`, {
      values: { [column.id]: [choice.id] },
    });
    await publish(bob);

    // When it is rejected, and Alice submits it again
    await reject({ people: [added] });
    const access = await test.connection
      .select({ subjectId: accessHistory.subjectId })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, alice.id),
          eq(accessHistory.action, "personal-changed"),
        ),
      );
    expect(access).toContainEqual({ subjectId: added });
    expect(await publish(alice)).toBe(1);

    // Then what came back to Alice is recorded as Personal, and no General reader sees it
    const value = (await test.historyOf(added)).filter(
      ({ field, madeBy }) =>
        field === `value:${column.id}` && madeBy === alice.id,
    );
    expect(value.map(({ tier }) => tier)).toEqual(["personal"]);
    const seen = (await history(reader)).flatMap(({ records }) =>
      records.flatMap(({ fields }) => fields.map(({ field }) => field)),
    );
    expect(seen).not.toContain(`value:${column.id}`);
  });

  it("keeps an addition rejected where it stands when its adder's role doesn't see a value in it", async () => {
    // Given an addition by someone who sees no Personal details, given a Personal value by Bob
    const { column, choice } = await personalColumn();
    const adder = await user(["people:edit", "people:view"]);
    const [added = ""] = await draftPeople(adder, [unique("Fictional Added")]);
    await publish(adder);
    await saved(bob, "PATCH", `/api/people/${added}`, {
      values: { [column.id]: [choice.id] },
    });
    await publish(bob);

    // When it is rejected
    await reject({ people: [added] });

    // Then it stays where everyone sees it, rejected, to resubmit
    expect(await personOf(reader, added)).toMatchObject({
      draft: { state: "rejected" },
    });
    expect((await personOf(adder, added))?.draft).toMatchObject({
      state: "rejected",
    });
    expect((await personOf(adder, added))?.draft).not.toHaveProperty(
      "unpublished",
    );
  });

  // A rename submitted by someone who sees no Personal details, over a Personal value Bob submitted.
  const renameOverPersonalValue = async () => {
    const { column, choice } = await personalColumn();
    const [person = ""] = await livePeople(1);
    const limited = await user(["people:edit", "people:view"]);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [choice.id] },
    });
    await publish(bob);
    await saved(limited, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(limited);
    return { person, limited, column, choice };
  };

  it("gives each maker their own part back, with the reason only for one who sees the draft whole", async () => {
    // Given a rename by someone who sees no Personal details, with a Personal value Bob set
    const { person, limited, column, choice } = await renameOverPersonalValue();

    // When it is rejected
    const why = unique("Fictional reason");
    await reject({ people: [person], reason: why });

    // Then each has their own part, and only Bob, who sees all of it, the reason
    const theirs = (await personOf(limited, person))?.draft;
    expect(theirs).toMatchObject({
      unpublished: true,
      state: "rejected",
      changed: ["preferredName"],
    });
    expect(theirs).not.toHaveProperty("reason");
    expect((await personOf(bob, person))?.draft).toMatchObject({
      unpublished: true,
      state: "rejected",
      reason: why,
    });
    expect(await personOf(reader, person)).not.toHaveProperty("draft");
    for (const path of ["/api/people", "/api/unpublished", "/api/changes"]) {
      const { body } = await send(limited, "GET", path);
      for (const hidden of [column.name, choice.id, why]) {
        expect(body.includes(hidden), `${path} ${hidden}`).toBe(false);
      }
    }
    const [change] = await changesOf(limited);
    expect(change).toMatchObject({ rejected: true });
    expect(change).not.toHaveProperty("reason");

    // And changing it again tells them no more
    await saved(limited, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Again"),
    });
    const again = (await personOf(limited, person))?.draft;
    expect(again).toMatchObject({ unpublished: true, state: "rejected" });
    expect(again).not.toHaveProperty("reason");
    await discard(limited, { people: [person] });
    await discard(bob, { people: [person] });
  });

  it("hides the reason of a draft rejected where it stands from a maker of a private change over it who doesn't see it whole", async () => {
    // Given a rename by someone who sees no Personal details, with a Personal value Bob set,
    // rejected where it stands
    const { person, limited } = await renameOverPersonalValue();
    await rejectedInPlace(test, { type: "person", id: person }, reason);

    // When that maker changes it privately
    await saved(limited, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Again"),
    });

    // Then they see neither the draft's reason nor their own change's
    const seen = (await personOf(limited, person))?.draft;
    expect(seen).toMatchObject({ unpublished: true });
    expect(seen).not.toHaveProperty("reason");
    expect(seen?.shared).not.toHaveProperty("reason");
    await discard(limited, { people: [person] });
  });

  it("keeps a draft rejected where it stands when a deactivated editor's value would go to a maker who can't see it", async () => {
    // Given a Personal value set by an account since deactivated, and a rename by a role that sees
    // no Personal details
    const { column, choice } = await personalColumn();
    const [person = ""] = await livePeople(1);
    const gone = await user("workforce-administrator");
    const limited = await user(["people:edit", "people:view"]);
    await saved(gone, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [choice.id] },
    });
    await publish(gone);
    await saved(limited, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(limited);
    await test.connection
      .update(users)
      .set({ deactivatedAt: new Date() })
      .where(eq(users.id, gone.id));

    // When it is rejected
    await reject({ people: [person] });

    // Then the Personal value doesn't go to the maker who can't see it
    expect(await changesOf(limited)).toEqual([]);
    expect((await personOf(limited, person))?.draft).toMatchObject({
      state: "rejected",
    });
  });

  it("judges a maker by the roles they hold, not one taken from them since", async () => {
    // Given a rename by a maker who saw Personal details then, with a Personal value Bob set
    const { column, choice } = await personalColumn();
    const [person = ""] = await livePeople(1);
    const demoted = await user("workforce-administrator");
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [choice.id] },
    });
    await publish(bob);
    await saved(demoted, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(demoted);
    const limited = await user(["people:edit", "people:view"]);
    const [held] = await test.connection
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, limited.id));
    const viewing = await user(["people:view"]);
    const [alsoHeld] = await test.connection
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, viewing.id));
    await test.connection
      .update(userRoles)
      .set({ roleId: String(held?.roleId) })
      .where(eq(userRoles.userId, demoted.id));
    // Holding two roles, the maker is judged as both together.
    await test.connection
      .insert(userRoles)
      .values({ userId: demoted.id, roleId: String(alsoHeld?.roleId) });

    // When it is rejected
    await reject({ people: [person] });

    // Then the maker who no longer sees it has only their rename back, without the reason
    const theirs = await personOf(demoted, person);
    expect(theirs?.draft).toMatchObject({
      unpublished: true,
      state: "rejected",
    });
    expect(theirs?.draft).not.toHaveProperty("reason");
    expect(theirs?.values).not.toHaveProperty(column.id);
    expect((await personOf(bob, person))?.draft).toMatchObject({ reason });
    await discard(demoted, { people: [person] });
    await discard(bob, { people: [person] });
  });

  it("keeps an adder's own later private change to their addition, given back whole", async () => {
    // Given Alice's submitted addition, which she then renames privately
    const [added = ""] = await draftPeople(alice, [unique("Fictional Added")]);
    await publish(alice);
    const renamed = unique("Fictional Renamed");
    await saved(alice, "PATCH", `/api/people/${added}`, {
      preferredName: renamed,
    });

    // When it is rejected
    await reject({ people: [added] });

    // Then Alice still has it, with her rename, rejected for the reason
    expect(await personOf(alice, added)).toMatchObject({
      preferredName: renamed,
      draft: { unpublished: true, state: "rejected", reason },
    });
    await discard(alice, { people: [added] });
  });

  it("lets another user submit their own change to the record with no clash and none of the maker's values", async () => {
    // Given Alice's submitted rename, and Bob's private change to the same person's site
    const [person = ""] = await livePeople(1);
    const live = await personOf(reader, person);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });

    // When it is rejected, and Bob submits his change
    await reject({ people: [person] });
    expect(await publish(bob)).toBe(1);

    // Then Bob's draft holds his site alone, with the live name
    expect(await personOf(bob, person)).toMatchObject({
      preferredName: live?.preferredName,
      draft: { state: "waiting" },
    });
    expect((await personOf(bob, person))?.values[siteColumn.id]).toEqual([
      north.id,
    ]);
    await discard(alice, { people: [person] });
  });

  it("takes a rejected addition back from everyone else's private changes to it", async () => {
    // Given Alice's submitted addition, which Bob and the approver have each changed privately
    const [added = ""] = await draftPeople(alice, [unique("Fictional Added")]);
    await publish(alice);
    for (const other of [bob, approver]) {
      await saved(other, "PATCH", `/api/people/${added}`, {
        preferredName: unique("Fictional Other"),
      });
    }

    // When it is rejected
    await reject({ people: [added] });

    // Then only Alice has it
    expect(await personOf(alice, added)).toMatchObject({
      draft: { action: "created", state: "rejected" },
    });
    for (const other of [bob, approver]) {
      expect(await personOf(other, added)).toBeUndefined();
      expect(
        (await changesOf(other)).some(({ key }) => key.endsWith(added)),
      ).toBe(false);
    }
  });

  it("refuses resubmitting a change given back, which its maker submits instead", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);
    await reject({ people: [person] });
    await refused(
      alice,
      "DELETE",
      `/api/people/${person}/draft/rejection`,
      undefined,
      "This rejected change is back with its maker; submit it instead.",
    );
  });

  it("keeps its reason through its maker's edits, recording no rejection cleared", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);
    await reject({ people: [person] });
    const before = (await test.historyOf(person)).length;

    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Again"),
    });

    expect(await personOf(alice, person)).toMatchObject({
      draft: { state: "rejected", reason },
    });
    expect(
      (await test.historyOf(person))
        .slice(before)
        .filter(({ field }) => field === "rejected"),
    ).toEqual([]);
  });

  it("makes what one maker submits again a draft of theirs alone, which another maker can't discard", async () => {
    // Given a draft Alice and Bob each submitted part of, rejected
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(bob);
    await reject({ people: [person] });

    // When Alice submits hers again
    expect(await publish(alice, { people: [person] })).toBe(1);

    // Then it is hers alone, and Bob, once he discards his own part, may not discard it
    expect(await personOf(reader, person)).toMatchObject({
      draft: { state: "waiting", editors: [alice.name] },
    });
    await discard(bob, { people: [person] });
    expect(
      (await send(bob, "DELETE", `/api/people/${person}/draft`)).statusCode,
    ).toBe(403);
  });

  it("goes to the makers whose accounts are still active, and stays where it stands when none is", async () => {
    // Given drafts made by a maker whose account is then deactivated
    const gone = await user("workforce-administrator");
    const [person = "", other = ""] = await livePeople(2);
    await saved(gone, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Gone"),
    });
    await saved(gone, "PATCH", `/api/people/${other}`, {
      preferredName: unique("Fictional Gone Too"),
    });
    await publish(gone);
    await saved(alice, "PATCH", `/api/people/${other}`, {
      values: { [siteColumn.id]: [south.id] },
    });
    await publish(alice, { people: [other] });
    await test.connection
      .update(users)
      .set({ deactivatedAt: new Date() })
      .where(eq(users.id, gone.id));

    // When both are rejected
    await reject({ people: [person, other] });

    // Then the one only they made stays where everyone sees it, and the other goes back to Alice
    expect(await personOf(reader, person)).toMatchObject({
      draft: { state: "rejected", reason },
    });
    expect(await personOf(reader, other)).not.toHaveProperty("draft");
    expect(await personOf(alice, other)).toMatchObject({
      draft: { unpublished: true, state: "rejected" },
    });
    await discard(alice, { people: [other] });
  });

  it("stays where it stands when its maker holds no role now", async () => {
    // Given a draft by a maker whose roles are then all taken away
    const roleless = await user("workforce-administrator");
    const [person = ""] = await livePeople(1);
    await saved(roleless, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Roleless"),
    });
    await publish(roleless);
    await test.connection
      .delete(userRoles)
      .where(eq(userRoles.userId, roleless.id));

    // When it is rejected
    await reject({ people: [person] });

    // Then it stays where everyone sees it
    expect(await personOf(reader, person)).toMatchObject({
      draft: { state: "rejected", reason },
    });
  });

  it("goes back with a value changed live since its maker changed it", async () => {
    // Given Alice's submitted name, changed live since. No route changes a value live under a
    // waiting draft of it, so that change is written straight to the history.
    const [person = ""] = await livePeople(1);
    const renamed = unique("Fictional Renamed");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    const [set] = await test.connection
      .insert(changeSets)
      .values({ madeBy: bob.id })
      .returning({ id: changeSets.id });
    await test.connection.insert(changes).values({
      changeSetId: String(set?.id),
      recordType: "person",
      recordId: person,
      action: "changed",
      field: "preferredName",
      tier: "general",
      oldValue: null,
      newValue: unique("Fictional Live"),
      draft: false,
    });

    // When it is rejected
    await reject({ people: [person] });

    // Then it goes back to Alice alone
    expect(await personOf(reader, person)).not.toHaveProperty("draft");
    expect(await personOf(alice, person)).toMatchObject({
      draft: { unpublished: true, state: "rejected", reason },
    });
    await discard(alice, { people: [person] });
  });

  it("clears a list's rejection where it stands once another editor changes it", async () => {
    // Given a list's draft rejected where it stands, since its maker's account is deactivated
    const gone = await user("workforce-administrator");
    const { list } = await liveList([]);
    await saved(gone, "PUT", `/api/lists/${list.id}`, {
      name: unique("Fictional Gone List"),
    });
    await publish(gone);
    await test.connection
      .update(users)
      .set({ deactivatedAt: new Date() })
      .where(eq(users.id, gone.id));
    await reject({ lists: [list.id] });
    expect((await listOf(reader, list.id))?.draft?.state).toBe("rejected");

    // When Alice changes it and submits it
    await saved(alice, "PUT", `/api/lists/${list.id}`, {
      name: unique("Fictional Alice List"),
    });
    await publish(alice);

    // Then it waits for approval again
    expect((await listOf(reader, list.id))?.draft?.state).toBe("waiting");
  });

  it("can't be undone by its maker, who changes or discards it instead", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);
    await reject({ people: [person] });
    const [givenBack] = await test.connection
      .select({ id: changeSets.id })
      .from(changeSets)
      .where(
        and(eq(changeSets.madeBy, alice.id), eq(changeSets.kind, "given-back")),
      )
      .orderBy(desc(changeSets.madeAt))
      .limit(1);

    const response = await undo(alice, String(givenBack?.id));

    expect(response.statusCode).toBe(409);
    await discard(alice, { people: [person] });
  });

  it("shows a list's choice given back to its maker alone, in the list and the history", async () => {
    // Given Alice's submitted choice in a live list
    const { list } = await liveList(["Fictional Kept"]);
    const label = unique("Fictional Choice");
    await saved(alice, "POST", `/api/lists/${list.id}/choices`, {
      choices: [{ label }],
    });
    await publish(alice);
    const named = async (who: typeof alice) =>
      (await history(who)).filter(({ records }) =>
        records.some(({ name }) => name === label),
      ).length;
    const before = await named(bob);

    // When it is rejected
    const choice = (await listOf(alice, list.id))?.choices.find(
      (each) => each.label === label,
    );
    await reject({ choices: [String(choice?.id)] });

    // Then Alice alone has it, and others' history gains only the rejection
    expect(
      (await listOf(alice, list.id))?.choices.find(
        (each) => each.label === label,
      ),
    ).toMatchObject({
      draft: { unpublished: true, state: "rejected", reason },
    });
    for (const other of [reader, bob]) {
      expect(
        (await listOf(other, list.id))?.choices.map((each) => each.label),
      ).not.toContain(label);
    }
    expect(await named(bob)).toBe(before + 1);
    expect(await named(alice)).toBe(before + 2);

    // And its Resubmit is refused, as a person's is
    await refused(
      alice,
      "DELETE",
      `/api/lists/${list.id}/choices/${String(choice?.id)}/draft/rejection`,
      undefined,
      "This rejected change is back with its maker; submit it instead.",
    );
    await discard(alice);
  });

  it("gives back two lists' orders submitted and rejected together as changes apart", async () => {
    // Given Alice's new orders of two lists, submitted together
    const first = await liveList(["Fictional A", "Fictional B"]);
    const second = await liveList(["Fictional C", "Fictional D"]);
    for (const { list, choices } of [first, second]) {
      await saved(
        alice,
        "PUT",
        `/api/lists/${list.id}/choices/${String(choices[1]?.id)}/position`,
        { after: null },
      );
    }
    await publish(alice);

    // When both are rejected together
    await reject({ orders: [first.list.id, second.list.id] });

    // Then neither goes with the other
    const keys = [first, second].map(({ list }) => `choice-order ${list.id}`);
    const given = (await changesOf(alice)).filter(({ key }) =>
      keys.includes(key),
    );
    expect(given.map(({ linked }) => linked)).toEqual([[], []]);

    // And each came back in its own change set, as the role Alice changed it as
    const [role] = await test.connection
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, alice.id));
    const sets = await test.connection
      .select({ roleId: changeSets.madeAsRoleId })
      .from(changeSets)
      .where(
        and(eq(changeSets.madeBy, alice.id), eq(changeSets.kind, "given-back")),
      )
      .orderBy(desc(changeSets.madeAt))
      .limit(3);
    expect(sets.slice(0, 2)).toEqual([
      { roleId: role?.roleId },
      { roleId: role?.roleId },
    ]);
    await discard(alice);
  });
});
