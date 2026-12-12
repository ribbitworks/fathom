// SPDX-License-Identifier: Apache-2.0

// Integration tests for changes a user took back by hand, by undoing them, before a later give-up of
// the field: the give-up takes back only the changes since, so the ones taken back by hand, and their
// taking back, count as they would without a clash.

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  decide,
  discard,
  history,
  keepingSide,
  livePeople,
  north,
  personOf,
  publish,
  saved,
  siteColumn,
  south,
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

const rename = async (who: User, id: string) => {
  const name = unique("Fictional Named");
  const { changeSetId } = await saved<{ changeSetId: string }>(
    who,
    "PATCH",
    `/api/people/${id}`,
    { preferredName: name },
  );
  return { name, changeSetId };
};

const setSite = (who: User, id: string, choiceId: string) =>
  saved(who, "PATCH", `/api/people/${id}`, {
    values: { [siteColumn.id]: [choiceId] },
  });

// Uma, who may edit and approve people, and live Mo, with no draft.
async function umaAndMo() {
  const uma = await user(["people:edit", "people:approve"]);
  const [mo = ""] = await livePeople(1);
  return { uma, mo };
}

const approved = async (id: string) => {
  const approving = await decide("approval", { people: [id] });
  expect(approving.statusCode, approving.body).toBe(200);
};

// The fields Uma's latest change set changed, as her history shows them.
const lastOf = async (uma: User) =>
  (await history(uma))
    .find(({ madeBy }) => madeBy === uma.name)
    ?.records.flatMap(({ fields }) => fields);

describe("a field given up after an undo", () => {
  it("takes back the undo of a change set already published, which stands", async () => {
    // Given Ana's Site for Mo and Uma's rename, published, Uma's rename undone, then both approved,
    // and Bob's approved rename since
    const { uma, mo } = await umaAndMo();
    await setSite(alice, mo, north.id);
    await publish(alice);
    const renamed = await rename(uma, mo);
    await publish(uma);
    expect((await undo(uma, renamed.changeSetId)).statusCode).toBe(200);
    await approved(mo);
    const bobs = await rename(bob, mo);
    await publish(bob);
    await approved(mo);

    // When Uma publishes, keeping Bob's name
    expect((await keepingSide(uma, "theirs")).statusCode).toBe(200);

    // Then her history shows the name given up for Bob's, which stands
    expect(await lastOf(uma)).toEqual([
      expect.objectContaining({ field: "preferredName", newValue: bobs.name }),
    ]);
    expect((await personOf(alice, mo))?.preferredName).toBe(bobs.name);
  });

  it("takes back a change still standing before a private change set undone", async () => {
    // Given Uma's private Site for Mo, then her rename, undone, and Bob's approved Site since
    const { uma, mo } = await umaAndMo();
    await setSite(uma, mo, north.id);
    const renamed = await rename(uma, mo);
    expect((await undo(uma, renamed.changeSetId)).statusCode).toBe(200);
    await setSite(bob, mo, south.id);
    await publish(bob);
    await approved(mo);

    // When Uma publishes, keeping Bob's Site
    expect((await keepingSide(uma, "theirs")).statusCode).toBe(200);

    // Then her history shows her Site given up, and Bob's stands
    expect(await lastOf(uma)).toEqual([
      expect.objectContaining({ field: "value" }),
    ]);
    expect((await personOf(alice, mo))?.values[siteColumn.id]).toEqual([
      south.id,
    ]);
  });
});
