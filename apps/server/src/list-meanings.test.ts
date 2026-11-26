// SPDX-License-Identifier: Apache-2.0

// Tests for lists with meanings, against a PostgreSQL server of their own: the meanings the
// hiring states' choices carry, and drafting, discarding, undoing, publishing and approving never
// leaving a meaning with no choice offered for it, nor Positions with none at all.

import { listItems, lists, people, plannedHires } from "@fathom/db";
import type { Choice, List } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, testPosition, unique } from "./test-app.ts";
import {
  addStates,
  approve,
  approver,
  choiceUrl,
  closeListMeaningTests,
  discard,
  discardAll,
  editor,
  liveMeaning,
  open,
  proposed,
  readList,
  retire,
  send,
  startListMeaningTests,
  states,
  test,
} from "./test-list-meanings.ts";

beforeAll(startListMeaningTests);
afterAll(closeListMeaningTests);

describe("a list with meanings", () => {
  it("gives each hiring state its meaning, and other lists' choices none", async () => {
    const list = await readList(states.id);
    expect(list.choices.map(({ label, meaning }) => [label, meaning])).toEqual([
      ["Request to hire", "proposed"],
      ["Approved to hire", "open"],
      ["Hired", "hired"],
      ["Left", "left"],
    ]);
    const created = await send("POST", "/api/lists", {
      name: unique("Fictional Sites"),
    });
    const other = created.json<{ list: List }>().list;
    const added = await send("POST", `/api/lists/${other.id}/choices`, {
      choices: [{ label: "North" }],
    });
    expect(added.statusCode).toBe(201);
    const [north] = added.json<{ choices: Choice[] }>().choices;
    expect(north).not.toHaveProperty("meaning");
  });

  it("needs one of its meanings for each choice added, and refuses one in any other list", async () => {
    const without = await send("POST", `/api/lists/${states.id}/choices`, {
      choices: [{ label: unique("Fictional Interviewing") }],
    });
    expect(without.statusCode).toBe(400);
    expect(errorOf(without)).toBe(
      "Choose what the choice means: Proposed, Open, Hired, or Left",
    );
    const unknown = await send("POST", `/api/lists/${states.id}/choices`, {
      choices: [{ label: unique("Fictional Closed"), meaning: "closed" }],
    });
    expect(unknown.statusCode).toBe(400);
    const created = await send("POST", "/api/lists", {
      name: unique("Fictional Levels"),
    });
    const other = created.json<{ list: List }>().list;
    const meant = await send("POST", `/api/lists/${other.id}/choices`, {
      choices: [{ label: "Senior", meaning: "open" }],
    });
    expect(meant.statusCode).toBe(400);
    expect(errorOf(meant)).toBe("Only a built-in list's choices have meanings");
    const { choices } = await addStates([
      { label: unique("Fictional Interviewing"), meaning: "open" },
      { label: unique("Fictional Budgeted"), meaning: "proposed" },
    ]);
    expect(choices.map(({ meaning }) => meaning)).toEqual(["open", "proposed"]);
    await discardAll();
  });

  it("keeps a choice's meaning when an edit leaves it out, changes it when given, and approving saves it", async () => {
    const label = unique("Fictional Sourcing");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(added?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    const renamed = await send("PUT", choiceUrl(id), {
      label: `${label} Now`,
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json<{ choice: Choice }>().choice.meaning).toBe("open");
    const remeant = await send("PUT", choiceUrl(id), {
      label: `${label} Now`,
      meaning: "proposed",
    });
    expect(remeant.statusCode).toBe(200);
    const choice = remeant.json<{ choice: Choice }>().choice;
    expect(choice.meaning).toBe("proposed");
    expect(choice.draft?.changed).toEqual(["label", "meaning"]);
    expect(choice.draft?.live).toEqual({ label, meaning: "open" });
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    expect(await liveMeaning(id)).toEqual({
      meaning: "proposed",
      retired: false,
    });
    const cleared = await send("PUT", choiceUrl(id), {
      label,
      meaning: null,
    });
    expect(cleared.statusCode).toBe(400);
    expect((await retire(id)).statusCode).toBe(200);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
  });

  it("refuses giving a state the meaning Hired while a planned hire is in it", async () => {
    const label = unique("Fictional Shortlisting");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(added?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    const position = String(
      (
        await test.connection
          .select({ id: listItems.id })
          .from(listItems)
          .innerJoin(lists, eq(lists.id, listItems.listId))
          .where(eq(lists.builtIn, "positions"))
          .limit(1)
      )[0]?.id,
    );
    const hire = await send("POST", "/api/planned-hires", {
      hires: [
        {
          positionId: position,
          stateId: id,
        },
      ],
    });
    expect(hire.statusCode).toBe(201);
    const hired = await send("PUT", choiceUrl(id), { label, meaning: "hired" });
    expect(hired.statusCode).toBe(409);
    expect(errorOf(hired)).toBe(
      "Planned hires are in this state, so it can't mean Hired. Move them to another state first.",
    );
    const [hireId = ""] = hire.json<{ ids: string[] }>().ids;
    await send("DELETE", `/api/planned-hires/${hireId}`);
    const remeant = await send("PUT", choiceUrl(id), {
      label,
      meaning: "hired",
    });
    expect(remeant.statusCode).toBe(200);
    // A hire put in the state meanwhile, as it still means Open live, keeps the change from being
    // approved, until someone fills it.
    const later = await send("POST", "/api/planned-hires", {
      hires: [{ positionId: position, stateId: id }],
    });
    const [laterId = ""] = later.json<{ ids: string[] }>().ids;
    expect((await approve({ plannedHires: [laterId] })).statusCode).toBe(200);
    const blocked = await approve({ choices: [id] });
    expect(blocked.statusCode).toBe(409);
    const [filler] = await test.connection
      .insert(people)
      .values({
        preferredName: unique("Fictional Filler"),
        employeeId: unique("FILL"),
        positionId: position,
      })
      .returning({ id: people.id });
    await test.connection
      .update(plannedHires)
      .set({ filledBy: String(filler?.id) })
      .where(eq(plannedHires.id, laterId));
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    await test.connection
      .update(listItems)
      .set({ meaning: "open" })
      .where(eq(listItems.id, id));
    await test.connection
      .delete(plannedHires)
      .where(eq(plannedHires.id, laterId));
    await test.connection
      .delete(people)
      .where(eq(people.id, String(filler?.id)));
    expect((await retire(id)).statusCode).toBe(200);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
  });

  it("refuses giving a state the meaning Hired while the editor's own unpublished hire is in it, but not for another editor", async () => {
    // Given a state with one editor's unpublished hire in it
    const label = unique("Fictional Interviewing");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(added?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    const unpublished = { publish: false };
    const hire = await send(
      "POST",
      "/api/planned-hires",
      { hires: [{ positionId: testPosition, stateId: id }] },
      editor,
      unpublished,
    );
    expect(hire.statusCode, hire.body).toBe(201);
    const other = await test.signedIn("workforce-administrator");

    // When that editor and another give the state the meaning Hired
    const hired = { label, meaning: "hired" };
    const own = await send("PUT", choiceUrl(id), hired, editor, unpublished);
    const theirs = await send("PUT", choiceUrl(id), hired, other, unpublished);

    // Then only the editor whose hire is in it is refused
    expect(own.statusCode).toBe(409);
    expect(errorOf(own)).toBe(
      "Planned hires are in this state, so it can't mean Hired. Move them to another state first.",
    );
    expect(theirs.statusCode, theirs.body).toBe(200);
    for (const who of [editor, other]) {
      await send("POST", "/api/unpublished/discard", undefined, who);
    }
    expect((await retire(id)).statusCode).toBe(200);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
  });

  it("refuses retiring, removing, or giving another meaning to the last choice offered for a meaning", async () => {
    const message = "Hiring states needs a choice that means Proposed.";
    const retired = await retire(proposed);
    expect(retired.statusCode).toBe(409);
    expect(errorOf(retired)).toBe(message);
    const removed = await send("DELETE", choiceUrl(proposed));
    expect(removed.statusCode).toBe(409);
    expect(errorOf(removed)).toBe(message);
    const remeant = await send("PUT", choiceUrl(proposed), {
      label: "Request to hire",
      meaning: "open",
    });
    expect(remeant.statusCode).toBe(409);
    expect(errorOf(remeant)).toBe(message);
    // Retiring a choice offered for a meaning that has others is allowed.
    const {
      choices: [another],
    } = await addStates([
      { label: unique("Fictional Approved"), meaning: "open" },
    ]);
    expect((await approve({ choices: [String(another?.id)] })).statusCode).toBe(
      200,
    );
    expect((await retire(open)).statusCode).toBe(200);
    await discardAll();
    expect((await retire(String(another?.id))).statusCode).toBe(200);
    expect((await approve({ choices: [String(another?.id)] })).statusCode).toBe(
      200,
    );
  });

  it("counts another choice whose removal was rejected as still offered, as it stays", async () => {
    // Given a second Proposed choice, live, whose removal an Approver rejected
    const {
      choices: [kept],
    } = await addStates([
      { label: unique("Fictional Requested"), meaning: "proposed" },
    ]);
    const keptId = String(kept?.id);
    expect((await approve({ choices: [keptId] })).statusCode).toBe(200);
    expect((await send("DELETE", choiceUrl(keptId))).statusCode).toBe(200);
    const rejected = await send(
      "POST",
      "/api/drafts/rejection",
      { choices: [keptId], reason: "Fictional reason" },
      approver,
    );
    expect(rejected.statusCode, rejected.body).toBe(200);

    // When the first Proposed choice is retired
    const retired = await retire(proposed);

    // Then it is allowed, as the other still offers Proposed
    expect(retired.statusCode, retired.body).toBe(200);
    // The other tests start from the list as Fathom builds it in.
    await discardAll();
    await test.connection.delete(listItems).where(eq(listItems.id, keptId));
  });

  it("refuses publishing a discard once another editor's published retirement relies on the choice discarded", async () => {
    const other = await test.signedIn("workforce-administrator");
    const label = unique("Fictional Interviewing");
    const {
      choices: [added],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(added?.id);
    const unpublished = { publish: false };
    expect(
      (
        await send(
          "DELETE",
          `${choiceUrl(id)}/draft`,
          undefined,
          editor,
          unpublished,
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await send(
          "PUT",
          `${choiceUrl(open)}/retired`,
          { retired: true },
          other,
          unpublished,
        )
      ).statusCode,
    ).toBe(200);
    const publish = (who: typeof editor) =>
      send("POST", "/api/unpublished/publish", undefined, who, unpublished);
    expect((await publish(other)).statusCode).toBe(200);
    const refused = await publish(editor);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(
      `The change to the choice ${label} in Hiring states no longer fits the data; change or discard it, then publish again`,
    );
    await send(
      "POST",
      "/api/unpublished/discard",
      undefined,
      editor,
      unpublished,
    );
    expect(
      (await send("DELETE", `${choiceUrl(open)}/draft`, undefined, other))
        .statusCode,
    ).toBe(200);
    expect((await discard(id)).statusCode).toBe(200);
  });

  it("counts a choice drafted to be added, but approving refuses to leave a meaning without a live one", async () => {
    const {
      choices: [requested],
    } = await addStates([
      { label: unique("Fictional Requested"), meaning: "proposed" },
    ]);
    const id = String(requested?.id);
    expect((await retire(proposed)).statusCode).toBe(200);
    // The retirement relies on the choice drafted to be added, so that draft stays.
    const discarded = await discard(id);
    expect(discarded.statusCode).toBe(409);
    expect(errorOf(discarded)).toBe(
      "Hiring states needs a choice that means Proposed.",
    );
    const alone = await approve({ choices: [proposed] });
    expect(alone.statusCode).toBe(409);
    expect(errorOf(alone)).toBe(
      "This would leave Hiring states with no choice that means Proposed.",
    );
    expect(await liveMeaning(proposed)).toEqual({
      meaning: "proposed",
      retired: false,
    });
    expect((await approve({ choices: [proposed, id] })).statusCode).toBe(200);
    expect(await liveMeaning(proposed)).toEqual({
      meaning: "proposed",
      retired: true,
    });
    // Put back as Fathom builds it in.
    expect((await retire(proposed, false)).statusCode).toBe(200);
    expect((await approve({ choices: [proposed] })).statusCode).toBe(200);
    expect((await retire(id)).statusCode).toBe(200);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
  });

  it("refuses undoing the addition of a choice another draft relies on for a meaning", async () => {
    const label = unique("Fictional Pending");
    const { choices, changeSetId } = await addStates([
      { label, meaning: "open" },
    ]);
    expect((await retire(open)).statusCode).toBe(200);
    const undone = await send("POST", `/api/undo/${changeSetId}`);
    expect(undone.statusCode).toBe(409);
    expect(errorOf(undone)).toBe(
      "Hiring states needs a choice that means Open.",
    );
    await discard(open);
    expect((await send("POST", `/api/undo/${changeSetId}`)).statusCode).toBe(
      200,
    );
    const left = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .where(
        and(
          eq(listItems.listId, states.id),
          eq(listItems.id, String(choices[0]?.id)),
        ),
      );
    expect(left).toEqual([]);
  });

  it("refuses publishing a retirement once another editor's published one leaves no other choice for the meaning", async () => {
    const other = await test.signedIn("workforce-administrator");
    const label = unique("Fictional Accepted");
    const {
      choices: [accepted],
    } = await addStates([{ label, meaning: "open" }]);
    const id = String(accepted?.id);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
    const unpublished = { publish: false };
    const retireAs = (who: typeof editor, choiceId: string) =>
      send(
        "PUT",
        `${choiceUrl(choiceId)}/retired`,
        { retired: true },
        who,
        unpublished,
      );
    expect((await retireAs(editor, open)).statusCode).toBe(200);
    expect((await retireAs(other, id)).statusCode).toBe(200);
    const publish = (who: typeof editor) =>
      send("POST", "/api/unpublished/publish", undefined, who, unpublished);
    expect((await publish(editor)).statusCode).toBe(200);
    const refused = await publish(other);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(
      `The change to the choice ${label} in Hiring states no longer fits the data; change or discard it, then publish again`,
    );
    await send(
      "POST",
      "/api/unpublished/discard",
      undefined,
      other,
      unpublished,
    );
    await discard(open);
    expect((await retire(id)).statusCode).toBe(200);
    expect((await approve({ choices: [id] })).statusCode).toBe(200);
  });

  it("refuses retiring or removing the last position offered", async () => {
    const [positions] = await test.connection
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.builtIn, "positions"));
    const listId = String(positions?.id);
    const offered = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .where(and(eq(listItems.listId, listId), eq(listItems.retired, false)));
    const [last, ...others] = offered.map(({ id }) => id);
    const setRetired = (ids: string[], retired: boolean) =>
      test.connection
        .update(listItems)
        .set({ retired })
        .where(inArray(listItems.id, ids));
    await setRetired(others, true);
    try {
      const url = `/api/lists/${listId}/choices/${String(last)}`;
      const retired = await send("PUT", `${url}/retired`, { retired: true });
      expect(retired.statusCode).toBe(409);
      expect(errorOf(retired)).toBe("Positions needs a choice.");
      const removed = await send("DELETE", url);
      expect(removed.statusCode).toBe(409);
      expect(errorOf(removed)).toBe("Positions needs a choice.");
    } finally {
      await setRetired(others, false);
    }
  });

  it("refuses approving the retirement of the last position offered", async () => {
    const [positions] = await test.connection
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.builtIn, "positions"));
    const listId = String(positions?.id);
    const offered = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .where(and(eq(listItems.listId, listId), eq(listItems.retired, false)));
    const [last, second, ...others] = offered.map(({ id }) => id);
    const setRetired = (ids: string[], retired: boolean) =>
      test.connection
        .update(listItems)
        .set({ retired })
        .where(inArray(listItems.id, ids));
    await setRetired(others, true);
    const url = `/api/lists/${listId}/choices/${String(last)}`;
    try {
      const retired = await send("PUT", `${url}/retired`, { retired: true });
      expect(retired.statusCode).toBe(200);
      await setRetired([String(second)], true);
      const approval = await approve({ choices: [last] });
      expect(approval.statusCode).toBe(409);
      expect(errorOf(approval)).toBe(
        "This would leave Positions with no choices.",
      );
    } finally {
      await send("DELETE", `${url}/draft`);
      await setRetired([String(second), ...others], false);
    }
  });
});
