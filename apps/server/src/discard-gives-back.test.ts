// SPDX-License-Identifier: Apache-2.0

// Integration tests for discarding a published draft two accounts made: the other maker's part goes
// back to them as their own private change, for each kind of draft outside the plan, but to nobody
// who can't see the whole draft, and the discard can't then be undone.

import { accessHistory, privateChanges } from "@fathom/db";
import { type DraftKind, type RecordType } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { testPosition, unique } from "./test-app.ts";
import {
  alice,
  bob,
  changesOf,
  closeUnpublishedTests,
  decide,
  discard,
  history,
  livePeople,
  liveList,
  listOf,
  personalColumn,
  personOf,
  publish,
  reader,
  saved,
  send,
  siteColumn,
  siteList,
  north,
  startUnpublishedTests,
  test,
  refused,
  unpublished,
  user,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

// What went back to Bob is his to submit, so none is left to clash with the next test's.
afterEach(async () => {
  await discard(bob);
});

// The fields of a user's private change to a record, or none.
async function privateFieldsOf(
  who: User,
  recordType: string,
  recordId: string,
): Promise<string[] | undefined> {
  const [row] = await test.connection
    .select({ fields: privateChanges.fields })
    .from(privateChanges)
    .where(
      and(
        eq(privateChanges.userId, who.id),
        eq(privateChanges.recordType, recordType),
        eq(privateChanges.recordId, recordId),
      ),
    );
  return row === undefined ? undefined : Object.keys(row.fields).sort();
}

async function changedBy(
  who: User,
  method: "PATCH" | "PUT",
  url: string,
  body: object,
) {
  await saved(who, method, url, body);
  await publish(who);
}

// A live record, by its identifier, where its draft is discarded, and the list it is in, if any.
interface Live {
  id: string;
  draftUrl: string;
  listId?: string;
  choiceIds?: string[];
}

interface Kind {
  // Makes a live record.
  live: () => Promise<Live>;
  // Alice's and Bob's changes to it, each submitted.
  byAlice: (live: Live) => Promise<void>;
  byBob: (live: Live) => Promise<void>;
  // The fields Bob changed, as his private change holds them.
  bobsFields: () => string[];
}

// A choice's or a list's order's own list.
const listOfLive = ({ listId }: Live) => String(listId);

// Each kind outside the plan, whose discard gives back through its own call, so a kind added
// without a case here doesn't compile.
const kinds: Record<Exclude<DraftKind, RecordType>, Kind> = {
  person: {
    live: async () => {
      const [id = ""] = await livePeople(1);
      return { id, draftUrl: `/api/people/${id}/draft` };
    },
    byAlice: ({ id }) =>
      changedBy(alice, "PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    byBob: ({ id }) =>
      changedBy(bob, "PATCH", `/api/people/${id}`, {
        values: { [siteColumn.id]: [north.id] },
      }),
    bobsFields: () => [`value:${siteColumn.id}`],
  },
  "planned-hire": {
    live: async () => {
      const { ids } = await saved<{ ids: string[] }>(
        alice,
        "POST",
        "/api/planned-hires",
        { hires: [{ positionId: testPosition, targetDate: "2027-03-15" }] },
      );
      const [id = ""] = ids;
      await publish(alice);
      expect(
        (await decide("approval", { plannedHires: [id] })).statusCode,
      ).toBe(200);
      return { id, draftUrl: `/api/planned-hires/${id}/draft` };
    },
    byAlice: ({ id }) =>
      changedBy(alice, "PATCH", `/api/planned-hires/${id}`, {
        name: unique("Fictional Hire"),
      }),
    byBob: ({ id }) =>
      changedBy(bob, "PATCH", `/api/planned-hires/${id}`, {
        requisition: unique("REQ"),
      }),
    // Fathom sets the hire's temporary number, so it goes to whoever changed the draft last.
    bobsFields: () => ["requisition", "temporaryNumber"],
  },
  list: {
    live: async () => {
      const { list } = await liveList([]);
      return { id: list.id, draftUrl: `/api/lists/${list.id}/draft` };
    },
    byAlice: ({ id }) =>
      changedBy(alice, "PUT", `/api/lists/${id}`, {
        name: unique("Fictional List"),
      }),
    byBob: async ({ id }) => {
      const list = (await send(bob, "GET", "/api/lists"))
        .json<{ lists: { id: string; name: string }[] }>()
        .lists.find((each) => each.id === id);
      await changedBy(bob, "PUT", `/api/lists/${id}`, {
        name: list?.name,
        description: "Fictional description",
      });
    },
    bobsFields: () => ["description"],
  },
  field: {
    live: async () => {
      const { field } = await saved<{ field: { id: string } }>(
        alice,
        "POST",
        "/api/people/columns",
        { name: unique("Fictional Column"), listId: siteList.id },
      );
      await publish(alice);
      await test.approveLists();
      return {
        id: field.id,
        draftUrl: `/api/people/columns/${field.id}/draft`,
      };
    },
    byAlice: ({ id }) =>
      changedBy(alice, "PUT", `/api/people/columns/${id}`, {
        name: unique("Fictional Column"),
        listId: siteList.id,
      }),
    byBob: async ({ id }) => {
      const field = (await send(bob, "GET", "/api/people"))
        .json<{ fields: { id: string; name: string }[] }>()
        .fields.find((each) => each.id === id);
      await changedBy(bob, "PUT", `/api/people/columns/${id}`, {
        name: field?.name,
        listId: siteList.id,
        multiple: true,
      });
    },
    bobsFields: () => ["multiple"],
  },
  "feature-team": {
    live: async () => {
      const { id } = await saved<{ id: string }>(
        alice,
        "POST",
        "/api/feature-teams",
        { name: unique("Fictional Feature Team") },
      );
      await publish(alice);
      expect(
        (await decide("approval", { featureTeams: [id] })).statusCode,
      ).toBe(200);
      return { id, draftUrl: `/api/feature-teams/${id}/draft` };
    },
    byAlice: ({ id }) =>
      changedBy(alice, "PATCH", `/api/feature-teams/${id}`, {
        name: unique("Fictional Feature Team"),
      }),
    byBob: async ({ id }) => {
      const [lead = ""] = await livePeople(1);
      await changedBy(bob, "PATCH", `/api/feature-teams/${id}`, {
        leadId: lead,
      });
    },
    bobsFields: () => ["leadId"],
  },
  "list-item": {
    live: async () => {
      const { list, choices } = await liveList([unique("Fictional Choice")]);
      const [choice] = choices;
      return {
        id: String(choice?.id),
        listId: list.id,
        draftUrl: `/api/lists/${list.id}/choices/${String(choice?.id)}/draft`,
      };
    },
    byAlice: (live) =>
      changedBy(
        alice,
        "PUT",
        `/api/lists/${listOfLive(live)}/choices/${live.id}`,
        { label: unique("Fictional Choice") },
      ),
    byBob: async (live) => {
      const choice = (await listOf(bob, listOfLive(live)))?.choices.find(
        (each) => each.id === live.id,
      );
      await changedBy(
        bob,
        "PUT",
        `/api/lists/${listOfLive(live)}/choices/${live.id}`,
        { label: choice?.label, description: "Fictional description" },
      );
    },
    bobsFields: () => ["description"],
  },
  "choice-order": {
    live: async () => {
      const { list, choices } = await liveList([
        "Fictional A",
        "Fictional B",
        "Fictional C",
      ]);
      return {
        id: list.id,
        listId: list.id,
        choiceIds: choices.map(({ id }) => id),
        draftUrl: `/api/lists/${list.id}/order/draft`,
      };
    },
    byAlice: (live) =>
      changedBy(
        alice,
        "PUT",
        `/api/lists/${live.id}/choices/${String(live.choiceIds?.[1])}/position`,
        { after: null },
      ),
    // Bob orders it last, so the whole order is his.
    byBob: (live) =>
      changedBy(
        bob,
        "PUT",
        `/api/lists/${live.id}/choices/${String(live.choiceIds?.[2])}/position`,
        { after: null },
      ),
    bobsFields: () => ["order"],
  },
};

// A live person Alice renames and Bob gives a site, each submitted.
async function renamedAndSited(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await kinds.person.byAlice({ id: person, draftUrl: "" });
  await kinds.person.byBob({ id: person, draftUrl: "" });
  return person;
}

describe("a published draft two accounts made, discarded by one", () => {
  for (const [recordType, kind] of Object.entries(kinds)) {
    it(`gives the other maker their part of a ${recordType} back, privately`, async () => {
      // Given a live record Alice and Bob each changed, submitted
      const live = await kind.live();
      await kind.byAlice(live);
      await kind.byBob(live);

      // When Alice discards the draft
      const discarded = await send(alice, "DELETE", live.draftUrl);
      expect(discarded.statusCode, discarded.body).toBe(200);

      // Then Bob holds his own part as a private change, with no reason, and Alice holds nothing
      expect(await privateFieldsOf(bob, recordType, live.id)).toEqual(
        kind.bobsFields(),
      );
      const given = (await changesOf(bob)).find(
        ({ key }) => key === `${recordType} ${live.id}`,
      );
      expect(given).toBeDefined();
      expect(given).not.toHaveProperty("reason");
      expect(await privateFieldsOf(alice, recordType, live.id)).toBeUndefined();
      expect(await unpublished(alice)).toEqual([]);
    });
  }

  it("shows a person's other maker their part back, and everyone else the live person", async () => {
    // Given a live person Alice renames and Bob gives a site, each submitted
    const [person = ""] = await livePeople(1);
    const live = await personOf(reader, person);
    await kinds.person.byAlice({ id: person, draftUrl: "" });
    await kinds.person.byBob({ id: person, draftUrl: "" });

    // When Alice discards the draft
    await send(alice, "DELETE", `/api/people/${person}/draft`);

    // Then others see the live person, with no draft
    const seen = await personOf(reader, person);
    expect(seen).not.toHaveProperty("draft");
    expect(seen?.preferredName).toBe(live?.preferredName);

    // And Bob has his site back, privately, with no reason, and the live name
    const bobs = await personOf(bob, person);
    expect(bobs).toMatchObject({
      preferredName: live?.preferredName,
      values: { [siteColumn.id]: [north.id] },
      draft: { unpublished: true },
    });
    expect(bobs?.draft).not.toHaveProperty("reason");
  });

  it("can't then be undone, as Bob holds his part", async () => {
    // Given Alice's discard of a draft whose site went back to Bob
    const person = await renamedAndSited();
    const discarded = await send(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );
    const { changeSetId } = discarded.json<{ changeSetId: string }>();

    // When Alice undoes it, then it is refused, and Bob keeps his part
    await refused(
      alice,
      "POST",
      `/api/undo/${changeSetId}`,
      undefined,
      "Its other makers have their parts back, so this can no longer be undone.",
    );
    expect(await privateFieldsOf(bob, "person", person)).toEqual([
      `value:${siteColumn.id}`,
    ]);
  });

  it("is refused its undo for a later change first, where there is one", async () => {
    // Given Alice's discard, Bob's part given back, then someone else's submitted rename
    const person = await renamedAndSited();
    const discarded = await send(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );
    const { changeSetId } = discarded.json<{ changeSetId: string }>();
    await changedBy(
      await user("workforce-administrator"),
      "PATCH",
      `/api/people/${person}`,
      { preferredName: unique("Fictional Renamed") },
    );

    // When Alice undoes the discard, then the later change is the reason given
    await refused(
      alice,
      "POST",
      `/api/undo/${changeSetId}`,
      undefined,
      "This has been changed since, so it can no longer be undone.",
    );
  });

  it("records the access history of a Personal value given back", async () => {
    // Given Alice's rename, with a Personal value Bob set
    const { column, choice } = await personalColumn();
    const [person = ""] = await livePeople(1);
    await kinds.person.byAlice({ id: person, draftUrl: "" });
    await changedBy(bob, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [choice.id] },
    });
    const bobsAccess = async () =>
      (
        await test.connection
          .select({ subjectId: accessHistory.subjectId })
          .from(accessHistory)
          .where(
            and(
              eq(accessHistory.actorId, bob.id),
              eq(accessHistory.action, "personal-changed"),
              eq(accessHistory.subjectId, person),
            ),
          )
      ).length;
    const before = await bobsAccess();

    // When Alice discards the draft
    await send(alice, "DELETE", `/api/people/${person}/draft`);

    // Then taking the value back to Bob is recorded once
    expect(await bobsAccess()).toBe(before + 1);
  });

  it("gives nothing back to a maker who can't see the whole draft", async () => {
    // Given a rename by someone who sees no Personal details, with a Personal value Bob set
    const { column, choice } = await personalColumn();
    const [person = ""] = await livePeople(1);
    const limited = await user(["people:edit", "people:view"]);
    await changedBy(bob, "PATCH", `/api/people/${person}`, {
      values: { [column.id]: [choice.id] },
    });
    await changedBy(limited, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
    });

    // When Bob discards the draft
    const discarded = await send(bob, "DELETE", `/api/people/${person}/draft`);
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the maker who can't see it gets nothing back, and is told nothing of the value
    expect(await changesOf(limited)).toEqual([]);
    const told = (await history(limited)).flatMap(({ records }) =>
      records.flatMap(({ fields }) => fields.map(({ field }) => field)),
    );
    expect(told).not.toContain(`value:${column.id}`);
  });
});
