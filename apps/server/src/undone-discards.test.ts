// SPDX-License-Identifier: Apache-2.0

// Integration tests that undoing a draft's discard leaves who changed the draft as it was, for every
// kind of record whose changes can be undone, so nobody then approves what they changed themselves.

import type { Choice, Field, List } from "@fathom/shared";
import { permissionSchema, planningSettingsId } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  ok,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
  type User,
} from "./test-app.ts";

let test: TestApp;
let maker: User;
let other: User;

// Edits and approves everything, but not their own drafts.
const permissions = permissionSchema.options.filter(
  (permission) => permission !== "drafts:approve-own",
);

beforeAll(async () => {
  test = await startTestApp();
  maker = await test.signedIn(permissions);
  other = await test.signedIn(permissions);
});
afterAll(async () => {
  await test.close();
});

const send = (
  who: User,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  payload?: object,
) => test.request(who.cookie, method, url, payload);

async function newList(who: User): Promise<List> {
  const { list } = await ok<{ list: List }>(
    await send(who, "POST", "/api/lists", { name: unique("Fictional List") }),
    201,
  );
  return list;
}

async function newChoices(who: User, listId: string): Promise<Choice[]> {
  const { choices } = await ok<{ choices: Choice[] }>(
    await send(who, "POST", `/api/lists/${listId}/choices`, {
      choices: [
        { label: unique("Fictional North") },
        { label: unique("Fictional South") },
      ],
    }),
    201,
  );
  return choices;
}

// A draft the maker made: its discard, how to change it, and how to ask for its approval.
interface Drafted {
  discard: string;
  change: (who: User) => Promise<unknown>;
  approval: object;
}

const kinds: [string, () => Promise<Drafted>][] = [
  [
    "a person",
    async () => {
      const { ids } = await ok<{ ids: string[] }>(
        await send(maker, "POST", "/api/people", {
          people: [
            {
              preferredName: unique("Fictional Person"),
              employeeId: unique("FP"),
              positionId: testPosition,
            },
          ],
        }),
        201,
      );
      const url = `/api/people/${String(ids[0])}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PATCH", url, {
              preferredName: unique("Fictional Renamed"),
            }),
          ),
        approval: { people: ids },
      };
    },
  ],
  [
    "a planned hire",
    async () => {
      const { ids } = await ok<{ ids: string[] }>(
        await send(maker, "POST", "/api/planned-hires", {
          hires: [{ positionId: testPosition, targetDate: "2027-03-15" }],
        }),
        201,
      );
      const url = `/api/planned-hires/${String(ids[0])}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(await send(who, "PATCH", url, { name: unique("Fictional Hire") })),
        approval: { plannedHires: ids },
      };
    },
  ],
  [
    "a feature team",
    async () => {
      const { id } = await ok<{ id: string }>(
        await send(maker, "POST", "/api/feature-teams", {
          name: unique("Fictional Feature Team"),
        }),
        201,
      );
      const url = `/api/feature-teams/${id}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PATCH", url, {
              name: unique("Fictional Renamed"),
            }),
          ),
        approval: { featureTeams: [id] },
      };
    },
  ],
  [
    "a list",
    async () => {
      const { id } = await newList(maker);
      return {
        discard: `/api/lists/${id}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PUT", `/api/lists/${id}`, {
              name: unique("Fictional Renamed"),
            }),
          ),
        approval: { lists: [id] },
      };
    },
  ],
  [
    "a list's choice",
    async () => {
      const list = await newList(other);
      await test.approveLists();
      const [choice] = await newChoices(maker, list.id);
      const url = `/api/lists/${list.id}/choices/${String(choice?.id)}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PUT", url, {
              label: unique("Fictional Renamed"),
            }),
          ),
        approval: { choices: [choice?.id] },
      };
    },
  ],
  [
    "a list's order",
    async () => {
      const list = await newList(other);
      const [, second] = await newChoices(other, list.id);
      const [third] = await newChoices(other, list.id);
      await test.approveLists();
      const move = async (who: User, choice: Choice | undefined) =>
        ok(
          await send(
            who,
            "PUT",
            `/api/lists/${list.id}/choices/${String(choice?.id)}/position`,
            { after: null },
          ),
        );
      await move(maker, second);
      return {
        discard: `/api/lists/${list.id}/order/draft`,
        change: (who) => move(who, third),
        approval: { orders: [list.id] },
      };
    },
  ],
  [
    "a People column",
    async () => {
      const { field } = await ok<{ field: Field }>(
        await send(maker, "POST", "/api/people/columns", {
          name: unique("Fictional Column"),
          type: "note",
          visibility: "general",
        }),
        201,
      );
      const url = `/api/people/columns/${field.id}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PUT", url, {
              name: unique("Fictional Renamed"),
              type: "note",
              visibility: "general",
            }),
          ),
        approval: { columns: [field.id] },
      };
    },
  ],
  [
    "a Features column",
    async () => {
      const { field } = await ok<{ field: Field }>(
        await send(maker, "POST", "/api/features/columns", {
          name: unique("Fictional Column"),
          type: "note",
          visibility: "general",
        }),
        201,
      );
      const url = `/api/features/columns/${field.id}`;
      return {
        discard: `${url}/draft`,
        change: async (who) =>
          ok(
            await send(who, "PUT", url, {
              name: unique("Fictional Renamed"),
              type: "note",
              visibility: "general",
            }),
          ),
        approval: { columns: [field.id] },
      };
    },
  ],
  [
    "the planning settings",
    async () => {
      const change = async (who: User, hoursPerDay: number) =>
        ok(await send(who, "PATCH", "/api/planning-settings", { hoursPerDay }));
      await change(maker, 7.5);
      return {
        discard: `/api/records/planning-settings/${planningSettingsId}/draft`,
        change: (who) => change(who, 7),
        approval: {
          records: [{ type: "planning-settings", id: planningSettingsId }],
        },
      };
    },
  ],
];

describe("undoing the discard of a draft two people changed", () => {
  it.each(kinds)(
    "leaves %s's draft to be approved by someone else",
    async (_, draft) => {
      const { discard, change, approval } = await draft();
      await change(other);
      const { changeSetId } = await ok<{ changeSetId: string }>(
        await send(other, "DELETE", discard),
      );

      await ok(await send(other, "POST", `/api/undo/${changeSetId}`));

      const own = await send(maker, "POST", "/api/drafts/approval", approval);
      expect(own.statusCode, own.body).toBe(403);
      expect(errorOf(own)).toBe(
        "Drafts changed by the approver need another approver",
      );
    },
  );
});

describe("a live person's draft, changed by two people and discarded by one", () => {
  const approve = (who: User, id: string) =>
    send(who, "POST", "/api/drafts/approval", { people: [id] });

  // The other discards the draft in which the maker renamed the person.
  const discarded = async () => {
    const id = await approvedPerson(test, maker.cookie, async (added) => {
      await ok(await approve(other, added));
    });
    const url = `/api/people/${id}`;
    await ok(
      await send(maker, "PATCH", url, {
        preferredName: unique("Fictional Renamed"),
      }),
    );
    await ok(await send(other, "PATCH", url, { startDate: "2021-02-01" }));
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(other, "DELETE", `${url}/draft`),
    );
    return { id, url, changeSetId };
  };

  const undo = async (changeSetId: string, options?: { publish?: boolean }) =>
    ok<{ changeSetId: string }>(
      await test.request(
        other.cookie,
        "POST",
        `/api/undo/${changeSetId}`,
        undefined,
        options,
      ),
    );

  it("needs another approver when the undo is published after a later draft is approved", async () => {
    // Given the discard undone but not published, and a third user's draft approved meanwhile
    const { id, url, changeSetId } = await discarded();
    await undo(changeSetId, { publish: false });
    const third = await test.signedIn(permissions);
    await ok(await send(third, "PATCH", url, { employeeId: unique("FP") }));
    await ok(await approve(maker, id));

    // When the undo is published
    await ok(await send(other, "POST", "/api/unpublished/publish"));

    // Then the maker can't approve their own change, now back
    expect((await approve(maker, id)).statusCode).toBe(403);
  });

  it("can be approved by the maker once it is discarded again and drafted by someone else", async () => {
    // Given the discard undone, and the draft back
    const { id, url, changeSetId } = await discarded();
    await undo(changeSetId);

    // When it is discarded again, and a third user drafts a change
    await ok(await send(other, "DELETE", `${url}/draft`));
    const third = await test.signedIn(permissions);
    await ok(await send(third, "PATCH", url, { employeeId: unique("FP") }));

    // Then the maker changed nothing in that draft
    expect((await approve(maker, id)).statusCode).toBe(200);
  });
});
