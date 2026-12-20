// SPDX-License-Identifier: Apache-2.0

// Integration tests for unpublished drafts of people, against a PostgreSQL server of their own: each
// user's changes are theirs alone until published, refuse nothing anyone else does, and take no
// value that must be unique from anyone else; others see the records marked as being changed.

import { drafts } from "@fathom/db";
import type { Field } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { otherTestPosition, testPosition, unique } from "./test-app.ts";
import {
  test,
  alice,
  bob,
  approver,
  siteList,
  north,
  south,
  siteColumn,
  send,
  saved,
  changeSetOf,
  refused,
  personOf,
  unpublished,
  publish,
  discard,
  history,
  undo,
  decide,
  keepingSide,
  draftPeople,
  livePeople,
  liveList,
  startUnpublishedTests,
  user,
  closeUnpublishedTests,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

describe("drafts of people, until published", () => {
  it("are seen only by their maker, then by everyone once published", async () => {
    const [changed = ""] = await livePeople(1);
    const [added = ""] = await draftPeople(alice, ["Fictional Newcomer"]);
    const renamed = unique("Fictional Renamed");
    const changeSetId = await changeSetOf(
      alice,
      "PATCH",
      `/api/people/${changed}`,
      { preferredName: renamed },
    );

    expect(await personOf(alice, added)).toMatchObject({
      draft: { action: "created", unpublished: true },
    });
    expect(await personOf(alice, changed)).toMatchObject({
      preferredName: renamed,
      draft: { action: "changed", unpublished: true, editors: [alice.name] },
    });
    for (const other of [bob, approver]) {
      expect(await personOf(other, added)).toBeUndefined();
      const seen = await personOf(other, changed);
      expect(seen).not.toHaveProperty("draft");
      expect(seen?.preferredName).not.toBe(renamed);
    }
    expect(await unpublished(alice)).toEqual([
      { subject: renamed, action: "changed" },
      { subject: "Fictional Newcomer", action: "created" },
    ]);
    expect(await unpublished(bob)).toEqual([]);
    expect((await history(alice)).map(({ id }) => id)).toContain(changeSetId);
    expect((await history(bob)).map(({ id }) => id)).not.toContain(changeSetId);

    expect(await publish(alice)).toBe(2);
    expect(await unpublished(alice)).toEqual([]);
    const seen = await personOf(bob, changed);
    expect(seen).toMatchObject({
      preferredName: renamed,
      draft: { action: "changed", state: "waiting", editors: [alice.name] },
    });
    expect(seen?.draft).not.toHaveProperty("unpublished");
    expect(await personOf(bob, added)).toMatchObject({
      draft: { action: "created" },
    });
    expect((await history(bob)).map(({ id }) => id)).toContain(changeSetId);
  });

  it("hold nothing: others still change the record, and its draft is still approved or rejected", async () => {
    for (const asking of ["approval", "rejection"] as const) {
      // Given a published draft that one user is changing, unpublished
      const [person = ""] = await livePeople(1);
      await saved(alice, "PATCH", `/api/people/${person}`, {
        preferredName: unique("Fictional Published"),
      });
      await publish(alice);
      await saved(bob, "PATCH", `/api/people/${person}`, {
        values: { [siteColumn.id]: [north.id] },
      });

      // When another user changes it too, and the Approver decides its draft
      await saved(alice, "PATCH", `/api/people/${person}`, {
        preferredName: unique("Fictional Again"),
      });
      const response = await decide(asking, {
        people: [person],
        reason: "Fictional reason",
      });

      // Then both are kept, and the draft is decided
      expect(response.statusCode, response.body).toBe(200);
      expect(await discard(alice)).toBe(1);
      expect(await discard(bob)).toBe(1);
    }
  });

  it("let anyone change a published draft as their own, crediting both once published", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Shared"),
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [south.id] },
    });
    expect((await personOf(bob, person))?.draft).toMatchObject({
      unpublished: true,
      editors: [alice.name, bob.name],
      changedBy: { preferredName: alice.name, [siteColumn.id]: bob.name },
    });
    const forAlice = await personOf(alice, person);
    expect(forAlice).toMatchObject({
      draft: { editors: [alice.name], changed: ["preferredName"] },
    });
    expect(await publish(bob)).toBe(1);
    expect((await personOf(alice, person))?.draft).toMatchObject({
      editors: [alice.name, bob.name],
    });
  });

  it("come with the published draft's values beside them, as everyone else sees them", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [south.id] },
    });

    const mine = (await personOf(bob, person))?.draft;
    expect(mine?.shared).toEqual({
      action: "changed",
      state: "waiting",
      fields: expect.objectContaining({
        values: { [siteColumn.id]: [north.id] },
      }) as unknown,
      changed: [siteColumn.id],
      changedBy: { [siteColumn.id]: alice.name },
      madeBy: alice.name,
      madeAs: expect.any(String) as unknown,
      madeAt: expect.any(String) as unknown,
      editors: [alice.name],
      othersOnly: true,
    });
    expect(mine?.live.values[siteColumn.id]).not.toEqual([north.id]);
    for (const other of [alice, approver]) {
      const seen = await personOf(other, person);
      expect(seen?.draft).not.toHaveProperty("shared");
      expect(seen?.values[siteColumn.id]).toEqual([north.id]);
    }
    await discard(bob);
  });

  it("come with the published draft's value where the private change sets it back to live", async () => {
    // Given a person whose site Alice's published draft changes
    const [person = ""] = await livePeople(1);
    const liveSite = (await personOf(bob, person))?.values[siteColumn.id] ?? [];
    await saved(alice, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);

    // When Bob puts the site back as it is live and renames them, privately
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Private Name"),
      values: { [siteColumn.id]: liveSite },
    });

    // Then the published site still comes beside the private change
    const shared = (await personOf(bob, person))?.draft?.shared;
    expect([shared?.changed, shared?.fields.values]).toEqual([
      expect.arrayContaining([siteColumn.id, "preferredName"]),
      expect.objectContaining({ [siteColumn.id]: [north.id] }),
    ]);
    await discard(bob);
  });

  it("come with the day the published draft's change from an earlier day takes effect", async () => {
    // Given a person whose Position Alice's published draft changes from an earlier day
    const { ids } = await saved<{ ids: string[] }>(
      alice,
      "POST",
      "/api/people",
      {
        people: [
          {
            preferredName: unique("Fictional Person"),
            employeeId: unique("E"),
            positionId: testPosition,
            startDate: "2024-01-01",
          },
        ],
      },
    );
    const person = String(ids[0]);
    await publish(alice);
    expect((await decide("approval", { people: [person] })).statusCode).toBe(
      200,
    );
    await saved(alice, "PATCH", `/api/people/${person}`, {
      positionId: otherTestPosition,
      positionFrom: "2026-03-02",
    });
    await publish(alice);

    // When Bob renames them, privately
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Private Name"),
    });

    // Then the published draft beside the private change names its own day
    expect((await personOf(bob, person))?.draft?.shared?.takesEffect).toEqual({
      positionId: "2026-03-02",
    });
    await discard(bob);
  });

  it("come with the published draft's value though the private change holds only fields the reader can't see", async () => {
    // Given a person whose preferred name and start date Alice's published draft changes, and an
    // editor who doesn't see Personal data
    const [person = ""] = await livePeople(1);
    const liveName = (await personOf(alice, person))?.preferredName;
    const waitingName = unique("Fictional Waiting Name");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: waitingName,
      startDate: "2020-02-03",
    });
    await publish(alice);
    const editor = await user(["people:edit", "plan:view"]);

    // When the editor puts the preferred name back as it is live, privately
    await saved(editor, "PATCH", `/api/people/${person}`, {
      preferredName: liveName,
    });

    // Then the published name still comes beside the private change, and the start date doesn't
    const draft = (await personOf(editor, person))?.draft;
    expect(draft).toMatchObject({
      changed: [],
      unpublished: true,
      shared: {
        changed: ["preferredName"],
        fields: { preferredName: waitingName },
      },
    });
    await discard(editor);
  });

  it("take the published draft away for everyone at once, once its maker discards it", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    await saved(alice, "DELETE", `/api/people/${person}/draft`);

    expect((await personOf(alice, person))?.draft).toBeUndefined();
    expect(
      (await personOf(approver, person))?.values[siteColumn.id],
    ).not.toEqual([north.id]);
    expect(await unpublished(alice)).toEqual([]);
  });

  it("put the published draft back for everyone once its discard is undone", async () => {
    // Given Alice's published change to a person's Site, which she discards
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    const { changeSetId } = await saved(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );

    // When she undoes the discard
    const undone = await undo(alice, String(changeSetId));
    expect(undone.statusCode, undone.body).toBeLessThan(300);

    // Then everyone sees the waiting draft again, with nothing of hers left to submit
    expect((await personOf(approver, person))?.draft).toMatchObject({
      state: "waiting",
      changed: [siteColumn.id],
    });
    expect(await unpublished(alice)).toEqual([]);
    await decide("rejection", { people: [person], reason: "Fictional" });
    await discard(alice);
  });

  it("take a waiting new person away at once, once its maker discards it", async () => {
    const [added = ""] = await draftPeople(alice, [
      "Fictional Waiting Newcomer",
    ]);
    await publish(alice);
    await saved(alice, "DELETE", `/api/people/${added}/draft`);

    expect(await personOf(alice, added)).toBeUndefined();
    expect(await personOf(approver, added)).toBeUndefined();
    expect(await unpublished(alice)).toEqual([]);
  });

  it("are discarded all at once, privately, and the discard can be undone", async () => {
    const [person = ""] = await livePeople(1);
    const published = unique("Fictional Published");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: published,
    });
    await publish(alice);
    const edit = await changeSetOf(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Discarded"),
    });
    expect(await discard(bob)).toBe(1);
    expect(await personOf(bob, person)).toMatchObject({
      preferredName: published,
      draft: { editors: [alice.name] },
    });
    const mine = await history(bob);
    const withdrawal = mine.find(
      (entry) =>
        entry.kind === "discard" &&
        entry.records.some(({ fields }) => fields[0]?.newValue === published),
    );
    expect(withdrawal).toBeDefined();
    const theirs = (await history(alice)).map(({ id }) => id);
    expect(theirs).not.toContain(edit);
    expect(theirs).not.toContain(withdrawal?.id);
    expect((await undo(bob, edit)).statusCode).toBe(409);

    // Undoing the discard puts the changes back, unpublished.
    expect((await undo(bob, String(withdrawal?.id))).statusCode).toBe(200);
    expect((await personOf(bob, person))?.draft).toMatchObject({
      unpublished: true,
    });
    expect(await discard(bob)).toBe(1);

    // Changing the draft again credits only what is published.
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    expect((await personOf(bob, person))?.draft).toMatchObject({
      editors: [alice.name, bob.name],
      changedBy: { preferredName: alice.name },
    });
    await publish(bob);
    const after = (await history(alice)).map(({ id }) => id);
    expect(after).not.toContain(edit);
    expect(after).not.toContain(withdrawal?.id);
  });

  it("leave a rejected draft its maker's alone, rejected, while others change the record", async () => {
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Rejected"),
    });
    await publish(alice);
    await decide("rejection", { people: [person], reason: "Fictional reason" });
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Again"),
    });
    expect((await personOf(bob, person))?.draft).toMatchObject({
      state: "waiting",
      unpublished: true,
    });
    expect((await personOf(bob, person))?.draft).not.toHaveProperty("reason");
    await publish(bob);
    expect(await personOf(alice, person)).toMatchObject({
      draft: {
        state: "rejected",
        reason: "Fictional reason",
        unpublished: true,
      },
    });
    expect(await discard(alice)).toBe(1);
  });

  it("discard a published draft at once, and changing back to it leaves nothing to publish", async () => {
    const [person = ""] = await livePeople(1);
    const original = String((await personOf(alice, person))?.preferredName);
    const name = unique("Fictional Kept");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: name,
    });
    await publish(alice);
    await saved(alice, "DELETE", `/api/people/${person}/draft`);
    expect(await unpublished(alice)).toEqual([]);
    expect(await personOf(bob, person)).not.toHaveProperty("draft");
    expect(
      await test.connection
        .select()
        .from(drafts)
        .where(eq(drafts.recordId, person)),
    ).toEqual([]);

    // A change that ends as the published draft leaves nothing to publish.
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: name,
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: original,
    });
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: name,
    });
    expect(await unpublished(bob)).toEqual([]);
  });

  it("are undone only by their maker, who gets back the draft as it was", async () => {
    const [person = ""] = await livePeople(1);
    const changeSetId = await changeSetOf(
      alice,
      "PATCH",
      `/api/people/${person}`,
      { preferredName: unique("Fictional Undone") },
    );
    expect((await undo(bob, changeSetId)).statusCode).toBe(404);
    expect((await undo(alice, changeSetId)).statusCode).toBe(200);
    expect(await unpublished(alice)).toEqual([]);
  });

  it("are undone while someone else has unpublished changes to the record", async () => {
    const [person = ""] = await livePeople(1);
    const changeSetId = await changeSetOf(
      alice,
      "PATCH",
      `/api/people/${person}`,
      { preferredName: unique("Fictional Published") },
    );
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Private"),
    });
    const response = await undo(alice, changeSetId);
    expect(response.statusCode, response.body).toBe(200);
    await discard(bob);
    await discard(alice);
  });
});

describe("another user's unpublished changes", () => {
  it("take no value that must be unique, and put no list in use", async () => {
    // Given one user's unpublished changes naming a person, a list, choices and columns
    const { list: unused } = await liveList([]);
    const employeeId = unique("E-Private");
    const listName = unique("Fictional Private List");
    const columnName = unique("Fictional Private Column");
    await saved(alice, "POST", "/api/people", {
      people: [
        {
          preferredName: "Fictional Taken",
          employeeId,
          positionId: testPosition,
        },
      ],
    });
    await saved(alice, "POST", "/api/lists", { name: listName });
    await saved(alice, "POST", `/api/lists/${siteList.id}/choices`, {
      choices: [{ label: "Fictional Private Choice" }],
    });
    await saved(alice, "PUT", `/api/lists/${siteList.id}/choices/${north.id}`, {
      label: "Fictional Northern",
    });
    await saved(alice, "POST", "/api/people/columns", {
      name: columnName,
      listId: siteList.id,
    });
    await saved(alice, "POST", "/api/people/columns", {
      name: unique("Fictional Drawing"),
      listId: unused.id,
    });

    // When another user uses the same values, and retires the list
    await saved(bob, "POST", "/api/people", {
      people: [
        { preferredName: "Fictional", employeeId, positionId: testPosition },
      ],
    });
    await saved(bob, "POST", "/api/lists", { name: listName });
    await saved(bob, "POST", `/api/lists/${siteList.id}/choices`, {
      choices: [{ label: "Fictional Private Choice" }],
    });
    await saved(bob, "PUT", `/api/lists/${siteList.id}/choices/${south.id}`, {
      label: "Fictional Northern",
    });
    await saved(bob, "POST", "/api/people/columns", {
      name: columnName,
      listId: siteList.id,
    });
    await saved(bob, "PUT", `/api/lists/${unused.id}/retired`, {
      retired: true,
    });

    // Then each is saved for both
    expect(await discard(alice)).toBe(6);
    expect(await discard(bob)).toBe(6);
  });

  it("leave a choice and a column their people use free for anyone else to remove", async () => {
    // Given one user's unpublished change giving a person a choice in a column
    const {
      list,
      choices: [east],
    } = await liveList(["Fictional East"]);
    const { field: column } = await saved<{ field: Field }>(
      alice,
      "POST",
      "/api/people/columns",
      { name: unique("Fictional Wing"), listId: list.id },
    );
    await publish(alice);
    await test.approveLists();
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [String(east?.id)] },
    });
    const choiceUrl = `/api/lists/${list.id}/choices/${String(east?.id)}`;
    const columnUrl = `/api/people/columns/${column.id}`;

    // When that user and another remove the choice and the column
    // Then only the user whose change uses them is refused
    await refused(
      alice,
      "DELETE",
      choiceUrl,
      undefined,
      "This choice can't be removed while it is in use; retire it instead.",
    );
    expect((await send(alice, "DELETE", columnUrl)).statusCode).toBe(409);
    await saved(bob, "DELETE", choiceUrl);
    await saved(bob, "DELETE", columnUrl);
    expect(await discard(alice)).toBe(1);
    expect(await discard(bob)).toBe(2);
  });
});

describe("adding several people at once", () => {
  it("refuses two given one team name, saving neither", async () => {
    const teamName = unique("Fictional Shared Team");
    const names = [unique("Fictional One"), unique("Fictional Two")];
    const response = await send(alice, "POST", "/api/people", {
      people: names.map((preferredName) => ({
        preferredName,
        employeeId: unique("E"),
        positionId: testPosition,
        isManager: true,
        teamName,
      })),
    });

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "Another team has that name.",
    );
    const subjects = (await unpublished(alice)).map(({ subject }) => subject);
    expect(subjects.filter((subject) => names.includes(subject))).toEqual([]);
  });
});

describe("undoing a published change someone else published over since", () => {
  it("is refused for a change, though the other began first", async () => {
    // Given Bob's private change to another detail, begun before Alice's published rename, then published
    const [person = ""] = await livePeople(1);
    const url = `/api/people/${person}`;
    await saved(bob, "PATCH", url, { employeeId: unique("E") });
    const changeSetId = await changeSetOf(alice, "PATCH", url, {
      preferredName: unique("Fictional Undone"),
    });
    await publish(alice);
    await publish(bob);

    // When Alice undoes her change, then it is refused
    const response = await undo(alice, changeSetId);
    expect(response.statusCode, response.body).toBe(409);
  });

  it("is refused though the other published first, between the change and its publishing", async () => {
    // Given Alice's private rename, then Bob's change to another detail, begun before it and published
    const [person = ""] = await livePeople(1);
    const url = `/api/people/${person}`;
    await saved(bob, "PATCH", url, { employeeId: unique("E") });
    const changeSetId = await changeSetOf(alice, "PATCH", url, {
      preferredName: unique("Fictional Alice"),
    });
    await publish(bob);
    await publish(alice);

    expect((await undo(alice, changeSetId)).statusCode).toBe(409);
  });

  it("is allowed where the other gave theirs up on publishing", async () => {
    // Given Bob's private employee ID, another's approved since, and Alice's rename submitted
    const [person = ""] = await livePeople(1);
    const url = `/api/people/${person}`;
    await saved(bob, "PATCH", url, { employeeId: unique("E") });
    await saved(approver, "PATCH", url, { employeeId: unique("E") });
    await publish(approver);
    expect((await decide("approval", { people: [person] })).statusCode).toBe(
      200,
    );
    const changeSetId = await changeSetOf(alice, "PATCH", url, {
      preferredName: unique("Fictional Alice"),
    });
    await publish(alice);

    // When Bob publishes, giving up his employee ID for the approved one
    expect((await keepingSide(bob, "theirs")).statusCode).toBe(200);

    // Then Alice may still undo her rename
    const response = await undo(alice, changeSetId);
    expect(response.statusCode, response.body).toBe(200);
    await discard(alice);
  });

  it("is allowed where the other undid theirs before publishing", async () => {
    const [person = ""] = await livePeople(1);
    const url = `/api/people/${person}`;
    const bobs = await changeSetOf(bob, "PATCH", url, {
      preferredName: unique("Fictional Bob"),
    });
    expect((await undo(bob, bobs)).statusCode).toBe(200);
    const changeSetId = await changeSetOf(alice, "PATCH", url, {
      preferredName: unique("Fictional Alice"),
    });
    await publish(alice);
    await draftPeople(bob, [unique("Fictional Other")]);
    await publish(bob);

    const response = await undo(alice, changeSetId);

    expect(response.statusCode, response.body).toBe(200);
    await discard(alice);
  });
});
