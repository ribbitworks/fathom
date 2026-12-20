// SPDX-License-Identifier: Apache-2.0

// Integration tests for values that go together in a private change, against a PostgreSQL server of
// its own: a manager and their day, and a feature's target, are kept, held, asked about and given
// back as one choice, whatever is decided of another account's draft meanwhile.

import {
  cyclePatterns,
  dataClasses,
  datedValues,
  listItems,
  people,
  releaseStreams,
} from "@fathom/db";
import {
  changesNotBefore,
  dayInWords,
  named,
  type Permission,
  type PrivateConflicts,
  type ProjectPlan,
  type UnpublishedPublished,
} from "@fathom/shared";
import { and, eq, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  generalApprover,
  otherTestPosition,
  rejectedInPlace,
  unique,
} from "./test-app.ts";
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
  type User,
  user,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const submitted = async (who: User) =>
  saved<UnpublishedPublished>(who, "POST", "/api/unpublished/publish");

const holders = async (who: User) =>
  (await changesOf(who)).map(({ heldBy }) => heldBy?.names);

// A position besides the two every test person may hold.
async function thirdPosition(): Promise<string> {
  const [positions] = await test.connection
    .select({ listId: listItems.listId })
    .from(listItems)
    .where(eq(listItems.id, otherTestPosition));
  const third = randomUUID();
  await test.connection.insert(listItems).values({
    id: third,
    listId: String(positions?.listId),
    label: unique("Fictional Position"),
    position: 99,
  });
  return third;
}

describe("a manager and the day they start", () => {
  const since = "2025-01-01";
  const later = "2025-06-01";
  const planned = "2099-01-01";
  let person: string;
  let first: string;
  let theirs: string;
  let mine: string;

  const gives = (who: User, managerId: string, managerFrom: string) =>
    saved(who, "PATCH", `/api/people/${person}`, { managerId, managerFrom });

  const approvedNow = async () => {
    const response = await decide("approval", { people: [person] });
    expect(response.statusCode, response.body).toBe(200);
  };

  // A live person whose manager started on a day past, and two more managers.
  beforeEach(async () => {
    [person = "", first = "", theirs = "", mine = ""] = await livePeople(4);
    for (const id of [first, theirs, mine]) {
      await saved(alice, "PATCH", `/api/people/${id}`, { isManager: true });
    }
    await publish(alice);
    await decide("approval", { people: [first, theirs, mine] });
    await gives(alice, first, since);
    await publish(alice);
    await approvedNow();
  });

  it("keeps the day chosen, though it was the live one, then asks about both", async () => {
    // Given Bob's manager from the live day, and Alice's from a later one
    await gives(bob, mine, since);
    await gives(alice, theirs, later);
    await publish(alice);

    // Then Bob's day is still his, and held with his manager
    expect(await personOf(bob, person)).toMatchObject({
      manager: { id: mine },
      managerFrom: since,
    });
    expect(await holders(bob)).toEqual([[alice.name]]);

    // When Alice's is approved and Bob submits
    await approvedNow();
    const asked = await send(bob, "POST", "/api/unpublished/publish");

    // Then one question has both managers and both days, and keeping Alice's leaves nothing of Bob's
    expect(asked.statusCode, asked.body).toBe(409);
    const { conflicts } = asked.json<PrivateConflicts>();
    expect(conflicts).toMatchObject([
      {
        field: "managerId",
        state: "live",
        beside: [{ mine: { newValue: since }, theirs: { newValue: later } }],
      },
    ]);
    expect((await keepingSide(bob, "theirs")).statusCode).toBe(200);
    expect(await changesOf(bob)).toEqual([]);
    expect(await personOf(bob, person)).toMatchObject({
      manager: { id: theirs },
      managerFrom: later,
    });
  });

  it("asks before replacing a manager approved since for the same later day", async () => {
    // Given Bob's manager from a later day, then Alice's from that day, approved
    await gives(bob, mine, planned);
    await gives(alice, theirs, planned);
    await publish(alice);
    await approvedNow();

    // When Bob submits
    const asked = await send(bob, "POST", "/api/unpublished/publish");

    // Then he is asked which to keep, as for a manager in force today
    expect(asked.statusCode, asked.body).toBe(409);
    expect(asked.json<PrivateConflicts>().conflicts).toMatchObject([
      {
        field: "managerId",
        state: "live",
        beside: [
          {
            mine: { field: "managerFrom" },
            theirs: { field: "managerFrom" },
          },
        ],
      },
    ]);
    await discard(bob);
  });

  it("keeps a day shared with a draft approved since, asking nothing", async () => {
    // Given Alice's waiting manager from a later day, and Bob's from the same day
    await gives(alice, theirs, planned);
    await publish(alice);
    await gives(bob, mine, planned);
    expect(await holders(bob)).toEqual([[alice.name]]);

    // When Alice's is approved, so it is live from that day, and Bob submits
    await approvedNow();
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });

    // Then the manager Bob chose waits from the day he chose, and today's stays
    const { draft, ...read } = (await personOf(approver, person)) ?? {};
    expect(read).toMatchObject({
      manager: { id: first },
      comingFrom: planned,
      comingManager: { id: mine },
    });
    expect(draft?.live).toMatchObject({ comingManagerId: theirs });
  });

  it("goes back whole to one maker when rejected, beside the other's own", async () => {
    await gives(bob, mine, since);
    await gives(alice, theirs, later);
    await publish(alice);

    await decide("rejection", { people: [person], reason: "Fictional reason" });

    expect(await personOf(alice, person)).toMatchObject({
      manager: { id: theirs },
      managerFrom: later,
    });
    expect(await personOf(bob, person)).toMatchObject({
      manager: { id: mine },
      managerFrom: since,
    });
    await discard(alice);
    await discard(bob);
  });

  it("is no change where all of it is as it was", async () => {
    await gives(alice, theirs, planned);
    await publish(alice);
    await gives(bob, theirs, planned);

    expect(await changesOf(bob)).toEqual([]);
  });
});

describe("a part of a choice the role can't see", () => {
  const edits: Permission[] = [...generalApprover, "people:edit"];
  const leaving = "2099-03-31";

  const change = (who: User, id: string, changed: object) =>
    saved(who, "PATCH", `/api/people/${id}`, changed);

  // A second state someone employed can have.
  async function anotherState(): Promise<string> {
    const [first] = await test.connection
      .select({ listId: listItems.listId })
      .from(listItems)
      .where(eq(listItems.meaning, "hired"))
      .limit(1);
    const id = randomUUID();
    await test.connection.insert(listItems).values({
      id,
      listId: String(first?.listId),
      label: unique("Fictional Sabbatical"),
      meaning: "hired",
      position: 99,
    });
    return id;
  }

  it.each(["before", "after"])(
    "is told of by neither a hold nor a question, for an end date submitted %s a state",
    async (order) => {
      // Given Alice's waiting end date, and a state from someone who doesn't see end dates
      const [person = ""] = await livePeople(1);
      const other = await user(edits);
      const stateId = await anotherState();
      if (order === "after") await change(other, person, { stateId });
      await change(alice, person, { endDate: leaving });
      await publish(alice);
      if (order === "before") await change(other, person, { stateId });

      // Then theirs submits as if the end date weren't there, and leaves it as it is
      expect(await holders(other)).toEqual([undefined]);
      expect(await submitted(other)).toEqual({ total: 1, left: 0 });
      expect((await personOf(approver, person))?.draft?.changed).toEqual(
        expect.arrayContaining(["endDate", "stateId"]),
      );
    },
  );

  it("is never shown in Submit's question, for a manager planned for a later day", async () => {
    // Given a manager planned for a later day in a draft rejected where it stands, and another from
    // today by someone who isn't told of plans
    const [person = "", planned = "", chosen = ""] = await livePeople(3);
    for (const id of [planned, chosen]) {
      await change(alice, id, { isManager: true });
    }
    await publish(alice);
    await decide("approval", { people: [planned, chosen] });
    const other = await user([
      ...edits.filter((permission) => !permission.startsWith("confidential")),
      "personal:view",
      "personal:edit",
    ]);
    await change(other, person, { managerId: chosen });
    await change(alice, person, {
      managerId: planned,
      managerFrom: "2099-01-01",
    });
    await publish(alice);
    await rejectedInPlace(test, { type: "person", id: person }, "Fictional");

    // When they submit
    const response = await send(other, "POST", "/api/unpublished/publish");

    // Then nothing names that manager or their day
    expect(response.body).not.toContain("2099-01-01");
    const { preferredName } = (await personOf(approver, planned)) ?? {};
    expect(response.body).not.toContain(preferredName);
    expect(response.json()).toMatchObject({
      givenUp: [{ field: "managerId" }],
    });
  });

  it("is never shown in Submit's question, for a Position approved for the same later day", async () => {
    // Given a Position planned for a later day, then another approved for that day, and planned
    // values since made a class the planner doesn't see
    const [person = ""] = await livePeople(1);
    const other = await user([
      ...edits.filter((permission) => !permission.startsWith("confidential")),
      "personal:view",
      "personal:edit",
    ]);
    const planned = "2099-01-01";
    const third = await thirdPosition();
    try {
      await test.connection
        .insert(dataClasses)
        .values({ field: "plannedValues", dataClass: "personal" });
      await change(other, person, {
        positionId: otherTestPosition,
        positionFrom: planned,
      });
      await change(alice, person, {
        positionId: third,
        positionFrom: planned,
      });
      await publish(alice);
      await decide("approval", { people: [person] });
    } finally {
      await test.connection.delete(dataClasses);
    }

    // When they submit
    const response = await send(other, "POST", "/api/unpublished/publish");

    // Then the Position is given up, and nothing names the one approved, its day or who chose it
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toMatchObject({
      givenUp: [{ field: "positionId" }],
    });
    const [position] = await test.connection
      .select({ label: listItems.label })
      .from(listItems)
      .where(eq(listItems.id, third));
    expect(response.body).not.toContain(String(position?.label));
    expect(response.body).not.toContain(planned);
    expect(response.body).not.toContain(alice.name);
  });
});

describe("Has reports and the day it changes", () => {
  const since = "2025-06-01";

  // Asks someone who marked a person from a day about the mark approved from another since, once what
  // is given happens.
  async function asked(
    who: User,
    from: string,
    first: () => Promise<unknown> = () => Promise.resolve(),
  ) {
    const [person = ""] = await livePeople(1);
    const marks = (maker: User, isManagerFrom: string) =>
      saved(maker, "PATCH", `/api/people/${person}`, {
        isManager: true,
        isManagerFrom,
      });
    await marks(who, from);
    await marks(alice, since);
    await publish(alice);
    const approval = await decide("approval", { people: [person] });
    expect(approval.statusCode, approval.body).toBe(200);
    await first();
    return send(who, "POST", "/api/unpublished/publish");
  }

  it("is asked about with the day each side holds from", async () => {
    const response = await asked(bob, "2025-03-01");
    expect(response.json()).toMatchObject({
      conflicts: [
        {
          field: "isManager",
          state: "live",
          beside: [
            {
              mine: { newValue: "2025-03-01" },
              theirs: { newValue: since },
            },
          ],
        },
      ],
    });
    await discard(bob);
  });

  it.each([
    ["Position", { positionId: otherTestPosition }, "positionFrom"],
    ["Has reports", { isManager: true }, "isManagerFrom"],
  ])(
    "is refused on Submit where %s is kept from before the day approved since",
    async (name, value, dayField) => {
      // Given Bob's value from an earlier day, then Alice's from a later one, approved
      const [person = ""] = await livePeople(1);
      const gives = (maker: User, day: string) =>
        saved(maker, "PATCH", `/api/people/${person}`, {
          ...value,
          [dayField]: day,
        });
      await gives(bob, "2025-03-01");
      await gives(alice, since);
      await publish(alice);
      await decide("approval", { people: [person] });

      // When Bob keeps his on Submit
      const kept = await keepingSide(bob, "mine");

      // Then it is refused as a direct change from that day is
      expect(kept.statusCode, kept.body).toBe(409);
      expect(kept.json<{ error: string }>().error).toContain(
        changesNotBefore(named(name), dayInWords(since)),
      );
      await discard(bob);
    },
  );

  it("is asked about beside other values, with no day for a live one held from the start", async () => {
    // Given Bob's changes to a position and a name, then both changed live underneath, the position
    // as one held from the start. Only data from before Fathom kept days holds a changed value with
    // none, so it is written directly.
    const [person = "", other = ""] = await livePeople(2);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      positionId: otherTestPosition,
      positionFrom: "2025-03-01",
    });
    await saved(bob, "PATCH", `/api/people/${other}`, {
      preferredName: "Fictional Two",
    });
    await test.connection
      .update(datedValues)
      .set({ choiceId: await thirdPosition() })
      .where(
        and(
          eq(datedValues.personId, person),
          eq(datedValues.builtIn, "positionId"),
          isNull(datedValues.fromDate),
        ),
      );
    await test.connection
      .update(people)
      .set({ preferredName: "Fictional One" })
      .where(eq(people.id, other));

    // When Bob submits
    const response = await send(bob, "POST", "/api/unpublished/publish");

    // Then both are asked about, and the live position has no day
    expect(response.statusCode, response.body).toBe(409);
    const { conflicts } = response.json<PrivateConflicts>();
    expect(conflicts).toHaveLength(2);
    expect(conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "preferredName" }),
        expect.objectContaining({
          field: "positionId",
          beside: [
            expect.objectContaining({
              theirs: expect.objectContaining({ newValue: null }) as unknown,
            }),
          ],
        }),
      ]),
    );
    await discard(bob);
  });

  it("asks before replacing a Position approved since for the same later day", async () => {
    // Given Bob's Position from a later day, then Alice's other one from that day, approved
    const [person = ""] = await livePeople(1);
    const planned = "2099-01-01";
    const third = await thirdPosition();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      positionId: otherTestPosition,
      positionFrom: planned,
    });
    await saved(alice, "PATCH", `/api/people/${person}`, {
      positionId: third,
      positionFrom: planned,
    });
    await publish(alice);
    await decide("approval", { people: [person] });

    // When Bob submits
    const asked = await send(bob, "POST", "/api/unpublished/publish");

    // Then he is asked which to keep
    expect(asked.statusCode, asked.body).toBe(409);
    expect(asked.json<PrivateConflicts>().conflicts).toMatchObject([
      { field: "positionId", state: "live" },
    ]);
    await discard(bob);
  });

  it("asks nothing where both chose the same day", async () => {
    const response = await asked(bob, since);
    expect(response.statusCode, response.body).toBe(200);
  });

  it("is asked about beside other values, over drafts changed since, then rejected where they stand", async () => {
    // Given Bob's change over Alice's waiting position and name, then hers changed again and rejected
    // where they stand
    const [person = "", other = ""] = await livePeople(2);
    const change = (maker: User, id: string, changed: object) =>
      saved(maker, "PATCH", `/api/people/${id}`, changed);
    await change(alice, person, {
      positionId: otherTestPosition,
      positionFrom: since,
    });
    await change(alice, other, { preferredName: "Fictional One" });
    await publish(alice);
    await change(bob, person, {
      positionId: otherTestPosition,
      positionFrom: "2025-03-01",
    });
    await change(bob, other, { preferredName: "Fictional Two" });
    await change(alice, person, {
      positionId: otherTestPosition,
      positionFrom: "2025-08-01",
    });
    await change(alice, other, { preferredName: "Fictional Three" });
    await publish(alice);
    for (const id of [person, other]) {
      await rejectedInPlace(test, { type: "person", id }, "Fictional");
    }

    // When Bob submits
    const response = await send(bob, "POST", "/api/unpublished/publish");

    // Then both are asked about, each named as the rejected one
    expect(response.statusCode, response.body).toBe(409);
    const { conflicts } = response.json<PrivateConflicts>();
    expect(conflicts).toHaveLength(2);
    expect(conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "preferredName", state: "rejected" }),
        expect.objectContaining({ field: "positionFrom", state: "rejected" }),
      ]),
    );
    await discard(bob);
    await discard(alice);
  });

  it("is asked about where a draft rejected where it stands now changes only the mark", async () => {
    // Given a live mark, Alice's waiting one taking it away, and Bob's over hers from another day
    const [person = ""] = await livePeople(1);
    const marks = (maker: User, isManager: boolean, isManagerFrom: string) =>
      saved(maker, "PATCH", `/api/people/${person}`, {
        isManager,
        isManagerFrom,
      });
    await marks(alice, true, since);
    await publish(alice);
    await decide("approval", { people: [person] });
    await marks(alice, false, "2025-08-01");
    await publish(alice);
    await marks(bob, false, since);

    // When hers moves to today and is rejected, then Bob submits
    await saved(alice, "PATCH", `/api/people/${person}`, { isManager: false });
    await publish(alice);
    await rejectedInPlace(test, { type: "person", id: person }, "Fictional");
    const response = await send(bob, "POST", "/api/unpublished/publish");

    // Then he is asked over hers, named as the rejected one rather than live
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json()).toMatchObject({
      conflicts: [{ field: "isManagerFrom", state: "rejected" }],
    });
    expect(response.body).not.toContain("live");
    await discard(bob);
  });

  it("is asked about without the live day, for a role that no longer sees past values", async () => {
    // Given a mark for a later day, then past values moved to a class the role doesn't see, and
    // planned ones to one it does
    const other = await user([
      ...generalApprover.filter(
        (permission) => !permission.startsWith("confidential"),
      ),
      "people:edit",
      "personal:view",
      "personal:edit",
    ]);
    const planned = { field: "plannedValues", dataClass: "personal" } as const;
    await test.connection.insert(dataClasses).values(planned);

    // When they submit it over a mark live since
    const response = await asked(other, "2099-01-01", () =>
      test.connection
        .insert(dataClasses)
        .values({ field: "pastValues", dataClass: "confidential" }),
    ).finally(() => test.connection.delete(dataClasses));

    // Then they are asked, and told nothing of the live one's day
    expect(response.statusCode, response.body).toBe(409);
    expect(response.body).toContain("2099-01-01");
    expect(response.body).not.toContain(since);
  });
});

describe("a feature's target, a schedule and its cycle", () => {
  const cycles = ["2027-01-01", "2027-04-01"] as const;
  let ana: User;
  let ben: User;

  beforeAll(async () => {
    ana = await user("project-manager");
    ben = await user("project-manager");
  });

  // A live schedule of quarters from the start of 2027.
  const liveSchedule = async () => {
    const id = randomUUID();
    await test.connection
      .insert(releaseStreams)
      .values({ id, name: unique("Fictional Schedule"), endsOn: null });
    await test.connection.insert(cyclePatterns).values({
      streamId: id,
      startsOn: cycles[0],
      length: 3,
      unit: "months",
      naming: "{YY}.{N}",
    });
    return id;
  };

  const featureAs = async (who: User, name: string) =>
    (await send(who, "GET", "/api/projects"))
      .json<ProjectPlan>()
      .features.find((feature) => feature.name === name);

  // A live feature targeting a schedule's first cycle, and another schedule with the same cycles.
  async function targeted() {
    const [live, other] = [await liveSchedule(), await liveSchedule()];
    const name = unique("Fictional Feature");
    await saved(ana, "POST", "/api/features", {
      records: [{ name, target: { streamId: live, cycle: cycles[0] } }],
    });
    await publish(ana);
    const id = (await featureAs(ana, name))?.id ?? "";
    const records = [{ type: "feature", id }];
    const added = await decide("approval", { records });
    expect(added.statusCode, added.body).toBe(200);
    const targets = (who: User, streamId: string, cycle: string) =>
      saved(who, "PUT", `/api/features/${id}`, {
        name,
        target: { streamId, cycle },
      });
    return { name, live, other, records, targets };
  }

  it("is held by a draft changing only its schedule, and kept whole once that is rejected", async () => {
    // Given Ana's waiting target on another schedule, and Ben's on a later cycle of it
    const { name, other, targets, records } = await targeted();
    await targets(ana, other, cycles[0]);
    await publish(ana);
    await targets(ben, other, cycles[1]);

    // Then Ben's waits for Ana's, and stays as he chose it once hers is rejected
    expect(await holders(ben)).toEqual([[ana.name]]);
    expect(await submitted(ben)).toEqual({ total: 0, left: 0, waiting: 1 });
    await decide("rejection", { records, reason: "Fictional reason" });
    expect(await featureAs(ben, name)).toMatchObject({
      targetStreamId: other,
      targetCycle: cycles[1],
    });
    await discard(ana);
    await discard(ben);
  });

  it("keeps the live schedule chosen with its cycle, whatever is submitted since", async () => {
    // Given Ben's later cycle of the live schedule, then Ana's submitted target on another
    const { name, live, other, targets } = await targeted();
    await targets(ben, live, cycles[1]);
    await targets(ana, other, cycles[0]);
    await publish(ana);

    // Then Ben's is still on the schedule he chose, and waits for Ana's
    expect(await featureAs(ben, name)).toMatchObject({
      targetStreamId: live,
      targetCycle: cycles[1],
    });
    expect(await holders(ben)).toEqual([[ana.name]]);
    await discard(ben);
  });
});
