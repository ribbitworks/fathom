// SPDX-License-Identifier: Apache-2.0

// Integration tests that undoing the discard of a change a rejection gave back gives it back rejected,
// for its reason, as it was: a person's, and a list's, which the same rule records.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  closeUnpublishedTests,
  decide,
  listOf,
  liveList,
  livePeople,
  personOf,
  publish,
  saved,
  startUnpublishedTests,
  undo,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const reason = "Fictional reason to rename";

const reject = async (body: object) => {
  const response = await decide("rejection", { reason, ...body });
  expect(response.statusCode, response.body).toBe(200);
};

describe("undoing the discard of a rejected change", () => {
  it("gives a person's change back rejected, for its reason", async () => {
    // Given Alice's rename of a person, rejected back to her, then discarded
    const [person = ""] = await livePeople(1);
    const renamed = unique("Fictional Renamed");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    await reject({ people: [person] });
    const { changeSetId } = await saved(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );
    expect((await personOf(alice, person))?.draft).toBeUndefined();

    // When she undoes the discard
    const response = await undo(alice, String(changeSetId));

    // Then the rename is hers again, rejected for the reason
    expect(response.statusCode, response.body).toBe(200);
    expect(await personOf(alice, person)).toMatchObject({
      preferredName: renamed,
      draft: { unpublished: true, state: "rejected", reason },
    });
  });

  it("gives a list's change back rejected, for its reason", async () => {
    // Given Alice's rename of a list, rejected back to her, then discarded
    const { list } = await liveList(["Fictional One"]);
    const renamed = unique("Fictional Renamed List");
    await saved(alice, "PUT", `/api/lists/${list.id}`, { name: renamed });
    await publish(alice);
    await reject({ lists: [list.id] });
    const { changeSetId } = await saved(
      alice,
      "DELETE",
      `/api/lists/${list.id}/draft`,
    );

    // When she undoes the discard
    const response = await undo(alice, String(changeSetId));

    // Then the rename is hers again, rejected for the reason
    expect(response.statusCode, response.body).toBe(200);
    expect(await listOf(alice, list.id)).toMatchObject({
      name: renamed,
      draft: { unpublished: true, state: "rejected", reason },
    });
  });
});
