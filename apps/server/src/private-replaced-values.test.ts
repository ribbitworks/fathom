// SPDX-License-Identifier: Apache-2.0

// Integration tests for a value replaced by another before submitting: what others' and its maker's
// change histories show, and approving and undoing after the submit.

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  decide,
  discard,
  draftPeople,
  history,
  livePeople,
  personOf,
  publish,
  saved,
  send,
  startUnpublishedTests,
  undo,
  user,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

afterEach(async () => {
  await discard(alice);
  await discard(bob);
});

const rename = (who: User, id: string, preferredName: string) =>
  saved(who, "PATCH", `/api/people/${id}`, { preferredName });

// Each change of a person's name in the history the reader sees, by who made it.
const renames = async (reader: User, maker: User) =>
  (await history(reader))
    .filter(({ madeBy }) => madeBy === maker.name)
    .flatMap(({ id, records }) =>
      records
        .flatMap(({ fields }) => fields)
        .filter(({ field }) => field === "preferredName")
        .map(({ oldValue, newValue }) => ({ id, oldValue, newValue })),
    );

// Uma, who may edit and approve people, renames live Mo twice, then submits.
async function renamedTwice() {
  const uma = await user(["people:edit", "people:approve"]);
  const [mo = ""] = await livePeople(1);
  const before = (await personOf(alice, mo))?.preferredName;
  const replaced = unique("Fictional Replaced");
  const submitted = unique("Fictional Submitted");
  await rename(uma, mo, replaced);
  await rename(uma, mo, submitted);
  await publish(uma);
  return { uma, mo, before, replaced, submitted };
}

describe("a value replaced by another before submitting", () => {
  it("shows others only the value submitted, as one change from the value before", async () => {
    // Given Uma's two renames of Mo, submitted
    const { uma, before, replaced, submitted } = await renamedTwice();

    // Then Bob's history shows one change, from the name before to the one submitted
    expect(await renames(bob, uma)).toEqual([
      expect.objectContaining({ oldValue: before, newValue: submitted }),
    ]);
    expect(JSON.stringify(await history(bob))).not.toContain(replaced);
  });

  it("shows its maker each step", async () => {
    // Given Uma's two renames of Mo, submitted
    const { uma, before, replaced, submitted } = await renamedTwice();

    // Then her history shows the name replaced, and the one submitted
    expect(await renames(uma, uma)).toEqual([
      expect.objectContaining({ oldValue: before, newValue: submitted }),
      expect.objectContaining({ oldValue: before, newValue: replaced }),
    ]);
  });

  it("still counts its maker as changing the draft, so another must approve it", async () => {
    // Given Uma's two renames of Mo, submitted
    const { uma, mo } = await renamedTwice();

    // Then the draft names her, and she may not approve it
    expect((await personOf(bob, mo))?.draft).toMatchObject({
      madeBy: uma.name,
    });
    const approving = await send(uma, "POST", "/api/drafts/approval", {
      people: [mo],
    });
    expect(approving.statusCode).toBe(403);
    const approved = await decide("approval", { people: [mo] });
    expect(approved.statusCode, approved.body).toBe(200);
  });

  it("puts back the value before when the change submitted is undone", async () => {
    // Given Uma's two renames of Mo, submitted
    const { uma, mo, before, submitted } = await renamedTwice();
    const [published] = await renames(bob, uma);

    // When she undoes the change others see
    const undone = await undo(uma, String(published?.id));

    // Then, once the undo is submitted, Mo's name is the one before for everyone
    expect(undone.statusCode, undone.body).toBe(200);
    await publish(uma);
    expect((await personOf(bob, mo))?.preferredName).toBe(before);
    expect(await renames(bob, uma)).toEqual([
      expect.objectContaining({ oldValue: submitted, newValue: before }),
      expect.objectContaining({ oldValue: before, newValue: submitted }),
    ]);
  });

  it("refuses to undo the change replaced, which nobody else saw", async () => {
    // Given Uma's two renames of Mo, submitted
    const { uma, mo, submitted } = await renamedTwice();
    const [, replacing] = await renames(uma, uma);

    // When she undoes the rename she replaced
    const undone = await undo(uma, String(replacing?.id));

    // Then it is refused, and Mo keeps the name submitted
    expect(undone.statusCode, undone.body).toBeGreaterThanOrEqual(400);
    expect((await personOf(bob, mo))?.preferredName).toBe(submitted);
  });

  // Uma adds a person and renames them before submitting; returns how to undo the addition.
  async function addedAndRenamed() {
    const uma = await user(["people:edit", "people:approve"]);
    const replaced = unique("Fictional Added");
    const [added = ""] = await draftPeople(uma, [replaced]);
    const submitted = unique("Fictional Submitted");
    await rename(uma, added, submitted);
    await publish(uma);
    const [addition] = (await history(bob)).filter(
      ({ madeBy, records }) =>
        madeBy === uma.name && records.some(({ name }) => name === submitted),
    );
    return {
      uma,
      added,
      replaced,
      undoAddition: () => undo(uma, String(addition?.id)),
    };
  }

  it("takes away a person added and renamed when the addition is undone", async () => {
    // Given Uma's new person, renamed before she submits
    const { uma, added, replaced, undoAddition } = await addedAndRenamed();
    expect(JSON.stringify(await history(bob))).not.toContain(replaced);

    // When she undoes the addition others see, and submits that
    const undone = await undoAddition();
    expect(undone.statusCode, undone.body).toBe(200);
    await publish(uma);

    // Then nobody sees the person, and she holds nothing of them
    expect(await personOf(bob, added)).toBeUndefined();
    expect(await personOf(uma, added)).toBeUndefined();
  });

  it("still refuses to undo the addition once another has changed the person", async () => {
    // Given Uma's addition, renamed and submitted, approved, then renamed by Bob
    const { added, undoAddition } = await addedAndRenamed();
    expect((await decide("approval", { people: [added] })).statusCode).toBe(
      200,
    );
    await rename(bob, added, unique("Fictional Bob's"));
    await publish(bob);

    // Then undoing the addition is refused
    expect((await undoAddition()).statusCode).toBe(409);
  });

  it("still refuses to undo the addition while its maker changes the person again", async () => {
    // Given Uma's addition, renamed and submitted, then renamed again privately
    const { uma, added, undoAddition } = await addedAndRenamed();
    const again = unique("Fictional Again");
    await rename(uma, added, again);

    // Then undoing the addition is refused, and her change stays
    expect((await undoAddition()).statusCode).toBe(409);
    expect((await personOf(uma, added))?.preferredName).toBe(again);
  });
});
