// SPDX-License-Identifier: Apache-2.0

// Integration tests for the check on publishing private changes: a field someone else published a
// change to since a user's private change began, or a record one of them removed, is refused with
// both sides, until the user keeps theirs or the other, while fields only they changed go through
// without asking.

import { changes, changeSets, drafts, listItems, valueField } from "@fathom/db";
import { draftKey, type PrivateConflicts } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { testPosition, unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  changeSetOf,
  closeUnpublishedTests,
  decide,
  discard,
  draftPeople,
  history,
  keepingSide,
  livePeople,
  north,
  personOf,
  publish,
  removalRejectedInPlace,
  saved,
  send,
  siteColumn,
  south,
  startUnpublishedTests,
  test,
  undo,
  user,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

// Each test starts with no private changes left by another.
afterEach(async () => {
  await discard(alice);
  await discard(bob);
});

const siteField = () => valueField(siteColumn.id);

const setSite = (who: User, person: string, choiceId: string) =>
  saved(who, "PATCH", `/api/people/${person}`, {
    values: { [siteColumn.id]: [choiceId] },
  });

const publishing = (who: User, body?: object) =>
  send(who, "POST", "/api/unpublished/publish", body);

const publishedOf = async (id: string) =>
  (
    await test.connection
      .select({ fields: drafts.fields })
      .from(drafts)
      .where(and(eq(drafts.recordType, "person"), eq(drafts.recordId, id)))
  )[0]?.fields;

// Approves the person's waiting draft, so another's change of the same value is free to submit.
const approved = async (person: string) => {
  const response = await decide("approval", { people: [person] });
  expect(response.statusCode, response.body).toBe(200);
};

// Ana (alice) and Ben (bob) each change Kai's Site privately, and Ana publishes hers first, which
// is approved.
async function bothChangeSite(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await setSite(alice, person, south.id);
  await setSite(bob, person, north.id);
  expect(await publish(alice)).toBe(1);
  await approved(person);
  return person;
}

describe("publishing a field someone else changed since", () => {
  it("is refused, saving nothing, with both values, live", async () => {
    // Given Ana's approved Site and Ben's private one
    const person = await bothChangeSite();
    const kai = await personOf(bob, person);

    // When Ben publishes
    const response = await publishing(bob);

    // Then he is asked which to keep, and Ana's value stays
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<PrivateConflicts>()).toEqual({
      error:
        "Someone else changed some of these since. Choose which to keep, then submit again.",
      conflicts: [
        {
          recordType: "person",
          recordId: person,
          subject: kai?.preferredName,
          field: siteField(),
          mine: {
            field: "value",
            column: siteColumn.name,
            oldValue: null,
            newValue: ["North"],
          },
          theirs: {
            field: "value",
            column: siteColumn.name,
            oldValue: null,
            newValue: ["South"],
          },
          state: "live",
          by: null,
          token: expect.any(String) as string,
        },
      ],
      going: [draftKey("person", person)],
    });
    expect(await publishedOf(person)).toBeUndefined();
    expect((await personOf(bob, person))?.values[siteColumn.id]).toEqual([
      north.id,
    ]);
  });

  it("keeps the other value where the user keeps it, publishing their other fields", async () => {
    // Given Ben also renamed Kai, a field nobody else changed
    const person = await bothChangeSite();
    const renamed = unique("Fictional Renamed");
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });

    // When he keeps Ana's Site
    const response = await keepingSide(bob, "theirs");

    // Then her Site stays live, and his name goes through alone
    expect(response.statusCode, response.body).toBe(200);
    expect(await publishedOf(person)).toEqual({ preferredName: renamed });
    const changedBy = (await personOf(alice, person))?.draft?.changedBy;
    expect(Object.values(changedBy ?? {})).toEqual([bob.name]);
  });

  it("records a value given up in the user's own history alone, as a change of the draft", async () => {
    // Given Ben also renamed Kai, which goes through, while he keeps Ana's Site
    const person = await bothChangeSite();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });

    await keepingSide(bob, "theirs");

    const [latest] = await history(bob);
    expect(latest).toMatchObject({ kind: "edit", madeBy: bob.name });
    expect(latest?.records).toEqual([
      expect.objectContaining({
        kind: "person",
        action: "changed",
        draft: true,
        fields: [
          {
            field: "value",
            column: siteColumn.name,
            oldValue: ["North"],
            newValue: ["South"],
          },
        ],
      }),
    ]);
    const anaSees = (await history(alice)).map(({ id }) => id);
    expect(anaSees).not.toContain(latest?.id);
  });

  it("publishes a change that keeps the other value of a field its own value no longer fits", async () => {
    // Given Ben's private Employee ID for Kai, which Ana then gives Lee, with her own for Kai,
    // approved
    const [kai = "", lee = ""] = await livePeople(2);
    const taken = unique("E-Taken");
    await saved(bob, "PATCH", `/api/people/${kai}`, { employeeId: taken });
    await saved(alice, "PATCH", `/api/people/${kai}`, {
      employeeId: unique("E-Other"),
    });
    await saved(alice, "PATCH", `/api/people/${lee}`, { employeeId: taken });
    await publish(alice);
    expect((await decide("approval", { people: [kai, lee] })).statusCode).toBe(
      200,
    );

    // When Ben keeps Ana's ID for Kai
    const response = await keepingSide(bob, "theirs");

    // Then the publish goes ahead
    expect(response.statusCode, response.body).toBe(200);
  });

  it("names nobody for a published value the history doesn't hold", async () => {
    // Given a published Site written another way, as Fathom's own drafts are, which no route makes,
    // so the test writes it directly
    const [person = ""] = await livePeople(1);
    await setSite(bob, person, north.id);
    await test.connection.insert(drafts).values({
      recordType: "person",
      recordId: person,
      action: "changed",
      fields: { [siteField()]: [south.id] },
      state: "waiting",
    });

    const [conflict] = (await publishing(bob)).json<PrivateConflicts>()
      .conflicts;

    expect(conflict).toMatchObject({ state: "waiting", by: null });
  });
});

describe("a change given up", () => {
  it("never meets a published change in a set still private, since what is saved together stays together", async () => {
    // Given Eve's new Features column drafted with a new list, in one change set, and her role
    // since able to publish only one of them
    const eve = await user(["features:edit", "people:view"]);
    await saved(eve, "POST", "/api/features/columns", {
      name: unique("Fictional Tier"),
      type: "choice",
      newList: {
        name: unique("Fictional Tiers"),
        choices: [{ label: "Fictional High" }, { label: "Fictional Low" }],
      },
    });
    await test.holdOnly(eve.id, ["configuration:edit", "people:view"]);

    // When Eve publishes
    const response = await publishing(eve);

    // Then neither is published, so the set holds nothing published that giving up could meet
    const { total, left } = response.json<{ total: number; left: number }>();
    expect(total).toBe(0);
    expect(left).toBeGreaterThan(1);
  });
});

describe("taking back a private removal while changing another record", () => {
  // Dan adds Kai, with a Site, and Ana adds Mo, both published; Dan may approve people, but not his
  // own drafts.
  async function kaiAndMo() {
    const dan = await user(["people:edit", "people:approve"]);
    const [kai = ""] = await draftPeople(dan, [unique("Fictional Kai")]);
    await setSite(dan, kai, south.id);
    await publish(dan);
    const [mo = ""] = await draftPeople(alice, [unique("Fictional Mo")]);
    await publish(alice);
    return { dan, kai, mo };
  }

  it("by undoing it, leaves the maker of an addition unable to approve it alone", async () => {
    // Given Bob privately removed Kai, undid that, and published with another change
    const { dan, kai, mo } = await kaiAndMo();
    // Only someone who changed Kai's draft may remove Kai, whom only the draft adds.
    await saved(bob, "PATCH", `/api/people/${kai}`, {
      preferredName: unique("Fictional Renamed"),
    });
    const removal = await changeSetOf(bob, "DELETE", `/api/people/${kai}`);
    expect((await undo(bob, removal)).statusCode).toBe(200);
    await saved(bob, "PATCH", `/api/people/${mo}`, {
      preferredName: unique("Fictional Renamed"),
    });
    await publish(bob);

    // When Dan approves Kai
    const approving = await send(dan, "POST", "/api/drafts/approval", {
      people: [kai],
    });

    // Then he is refused
    expect(approving.statusCode, approving.body).toBe(403);
  });
});

describe("publishing over a removal", () => {
  const draftOf = async (id: string) =>
    (
      await test.connection
        .select({ action: drafts.action })
        .from(drafts)
        .where(and(eq(drafts.recordType, "person"), eq(drafts.recordId, id)))
    )[0]?.action;

  it("is refused for a change to a record removed since, until a side is kept", async () => {
    // Given Ben's private Site for Kai, and Alice's removal of Kai since, rejected where it stands
    const [person = ""] = await livePeople(1);
    await setSite(bob, person, north.id);
    await removalRejectedInPlace("person", person);

    // When Ben publishes, then he is asked, and keeping the removal leaves it
    const [conflict] = (await publishing(bob)).json<PrivateConflicts>()
      .conflicts;
    expect(conflict).toMatchObject({
      recordId: person,
      removedBy: "theirs",
      state: "rejected",
      by: alice.name,
    });
    expect(conflict).not.toHaveProperty("field");
    const response = await keepingSide(bob, "theirs");
    expect(response.statusCode, response.body).toBe(200);
    expect(await draftOf(person)).toBe("deleted");
  });

  it("checks a change kept over a removal against the live record, keeping a position since retired", async () => {
    // Given Ben's private Site for Kai, Alice's removal of Kai since, rejected where it stands, and
    // Kai's position retired since, which no route does without approvals, so the test changes
    // storage
    const [person = ""] = await livePeople(1);
    await setSite(bob, person, north.id);
    await removalRejectedInPlace("person", person);
    const retire = (retired: boolean) =>
      test.connection
        .update(listItems)
        .set({ retired })
        .where(eq(listItems.id, testPosition));
    await retire(true);

    // When Ben keeps his change over the removal, then it publishes, since Kai keeps the position he
    // already has
    try {
      const response = await keepingSide(bob, "mine");
      expect(response.statusCode, response.body).toBe(200);
    } finally {
      await retire(false);
    }
  });

  // Ben privately removes Kai, then Ana's Site for Kai is published and approved.
  async function removedThenChangedLive(): Promise<string> {
    const [person = ""] = await livePeople(1);
    await saved(bob, "DELETE", `/api/people/${person}`);
    await setSite(alice, person, south.id);
    await publish(alice);
    expect((await decide("approval", { people: [person] })).statusCode).toBe(
      200,
    );
    return person;
  }

  it("is refused for the user's removal of a record changed live since, naming who approved it", async () => {
    const person = await removedThenChangedLive();

    const [conflict] = (await publishing(bob)).json<PrivateConflicts>()
      .conflicts;

    expect(conflict).toMatchObject({
      recordId: person,
      removedBy: "mine",
      state: "live",
      by: approver.name,
    });
  });

  it("removes a record changed live since where the user keeps their removal", async () => {
    const person = await removedThenChangedLive();

    const response = await keepingSide(bob, "mine");

    expect(response.statusCode, response.body).toBe(200);
    expect(await draftOf(person)).toBe("deleted");
  });

  it("leaves no draft of a record changed live since where the user keeps it", async () => {
    const person = await removedThenChangedLive();

    const response = await keepingSide(bob, "theirs");

    expect(response.statusCode, response.body).toBe(200);
    expect(await draftOf(person)).toBeUndefined();
  });
});

describe("a set of changes given up", () => {
  it("can't be undone", async () => {
    await bothChangeSite();
    await keepingSide(bob, "theirs");
    const [givenUp] = await history(bob);

    const response = await undo(bob, String(givenUp?.id));

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "Choosing which value to keep can't be undone. Change the draft instead.",
    );
  });

  it("records the opposite of a removal given up, as adding back what it removed", async () => {
    // Given Ben's private removal of Kai, and Ana's Site approved since, which Ben keeps
    const [person = ""] = await livePeople(1);
    await saved(bob, "DELETE", `/api/people/${person}`);
    await setSite(alice, person, south.id);
    await publish(alice);
    await approved(person);

    await keepingSide(bob, "theirs");

    // No route shows it, since the history leaves out a record's addition or removal given up, so
    // the test reads storage
    const recorded = await test.connection
      .selectDistinct({ action: changes.action })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(eq(changeSets.kind, "given-up"), eq(changes.recordId, person)),
      );
    expect(recorded).toEqual([{ action: "created" }]);
  });
});

describe("another user's private change", () => {
  it("causes no conflict", async () => {
    // Given Ana's and Ben's private Sites for Kai, neither published
    const [person = ""] = await livePeople(1);
    await setSite(alice, person, south.id);
    await setSite(bob, person, north.id);

    // When Ben publishes, then his Site goes through
    expect(await publish(bob)).toBe(1);
    expect(await publishedOf(person)).toEqual({ [siteField()]: [north.id] });
  });

  it("is never the other value asked about", async () => {
    // Given Ana's approved Site, and Ben's and then Cleo's private ones
    const cleo = await user("workforce-administrator");
    const person = await bothChangeSite();
    await setSite(cleo, person, north.id);

    const [conflict] = (await publishing(bob)).json<PrivateConflicts>()
      .conflicts;

    expect(conflict?.theirs?.newValue).toEqual(["South"]);
    await discard(cleo);
  });
});

describe("a change begun over another's draft, once that draft is decided otherwise", () => {
  const rename = (who: User, person: string, preferredName: string) =>
    saved(who, "PATCH", `/api/people/${person}`, { preferredName });

  it.each([
    [
      "rejected",
      (person: string) =>
        decide("rejection", { people: [person], reason: "Fictional" }),
    ],
    [
      "discarded",
      (person: string) => send(alice, "DELETE", `/api/people/${person}/draft`),
    ],
  ])(
    "submits as any other once it is %s, asking nothing",
    async (_, decided) => {
      // Given Bob's name over Alice's waiting one
      const [person = ""] = await livePeople(1);
      await rename(alice, person, unique("Fictional Ana's Name"));
      await publish(alice);
      const bobs = unique("Fictional Ben's Name");
      await rename(bob, person, bobs);

      // When hers is decided otherwise, and Bob submits
      expect((await decided(person)).statusCode).toBe(200);
      const response = await publishing(bob);

      // Then his goes as any other would, holding the value
      expect(response.statusCode, response.body).toBe(200);
      expect((await personOf(approver, person))?.preferredName).toBe(bobs);
    },
  );
});
