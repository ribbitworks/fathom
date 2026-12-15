// SPDX-License-Identifier: Apache-2.0

// Access control tests for changing people an editor's role doesn't let them see: someone who has not
// started, to an editor who doesn't see Personal details, is answered as no one, and so is a draft of
// someone they see that shows them nothing. An editor who sees Personal details is refused none of
// these, as the fill and people tests show. Whom People hides is unit tested in listed-people.test.ts.

import { people } from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  otherTestPosition,
  unique,
  type User,
} from "./test-app.ts";
import {
  closeFillTests,
  editor,
  existing,
  fill,
  hire,
  newPerson,
  person,
  rowNamed,
  send,
  startFillTests,
  test,
  withoutPersonal,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const answeredAsNoOne = (response: Awaited<ReturnType<typeof send>>) => {
  expect(response.statusCode, response.body).toBe(404);
  expect(errorOf(response)).toBe("There is no such person.");
};

// A new starter, added by filling a hire, published.
async function fillingStarter(): Promise<string> {
  const starter = newPerson();
  await ok(await fill(await hire(), starter));
  return String((await rowNamed(starter.preferredName))?.id);
}

describe("an editor who doesn't see Personal details", () => {
  let actor: User;

  beforeAll(async () => {
    actor = await withoutPersonal();
  });

  it("is answered as for no one changing or removing someone who has not started", async () => {
    // Given someone hidden from the editor
    const hidden = await person({ startDate: "2099-01-01", isManager: false });

    // When the editor changes them, or drafts their removal
    const changed = await send(actor, "PATCH", `/api/people/${hidden}`, {
      preferredName: unique("Fictional Renamed"),
    });
    const removed = await send(actor, "DELETE", `/api/people/${hidden}`);

    // Then each is answered as for no one
    answeredAsNoOne(changed);
    answeredAsNoOne(removed);
  });

  it("is answered as for no one discarding the draft of someone who has not started", async () => {
    // Given another's published draft of someone who has not started
    const hidden = await person({ startDate: "2099-01-01", isManager: false });
    await ok(
      await send(editor, "PATCH", `/api/people/${hidden}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );

    // When the editor discards it
    const response = await send(actor, "DELETE", `/api/people/${hidden}/draft`);

    // Then they are answered as for no one
    answeredAsNoOne(response);
  });

  it("is answered as for no one discarding or sending again a new starter's fill, without editing the hiring plan", async () => {
    // Given another's fill adding a new starter, and an editor of people alone
    const starter = await fillingStarter();
    const peopleEditor = await test.signedIn(["people:view", "people:edit"]);

    // When that editor discards the starter's draft, or sends it again
    const discarded = await send(
      peopleEditor,
      "DELETE",
      `/api/people/${starter}/draft`,
    );
    const resubmitted = await send(
      peopleEditor,
      "DELETE",
      `/api/people/${starter}/draft/rejection`,
    );

    // Then each is answered as for no one
    answeredAsNoOne(discarded);
    answeredAsNoOne(resubmitted);
  });

  it("is answered as for no one filling a hire with someone whose draft shows them nothing", async () => {
    // Given someone the editor sees, with another's draft changing only their start date
    const transfer = await person({
      startDate: "2020-01-01",
      isManager: false,
    });
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        startDate: "2019-06-01",
      }),
    );

    // When the editor fills a hire with them
    const response = await fill(await hire(), existing(transfer), actor);

    // Then they are answered as for no one, naming no draft
    answeredAsNoOne(response);
  });

  it("discards their own fill of someone who has since left", async () => {
    // Given the editor's fill of a hire with a transfer, moving them to its position, whose end date
    // has since passed
    const transfer = await person({
      startDate: "2020-01-01",
      isManager: false,
    });
    const id = await hire({ positionId: otherTestPosition });
    await ok(await fill(id, existing(transfer), actor));
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-01" })
      .where(eq(people.id, transfer));

    // When the editor discards the hire's draft
    const response = await send(
      actor,
      "DELETE",
      `/api/planned-hires/${id}/draft`,
    );

    // Then the fill is taken back
    expect(response.statusCode, response.body).toBe(200);
  });
});
