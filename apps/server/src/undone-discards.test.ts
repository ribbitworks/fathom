// SPDX-License-Identifier: Apache-2.0

// Integration tests that undoing a draft's discard leaves who changed the draft as it was, for every
// kind of record whose changes can be undone, so nobody then approves what they changed themselves.

import type {
  ChangeHistory,
  Choice,
  FeatureTeam,
  Field,
  List,
  Person,
} from "@fathom/shared";
import { permissionSchema, planningSettingsId } from "@fathom/shared";
import { drafts, users } from "@fathom/db";
import { and, eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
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

// Whether a change sent is published after it, as its sender would choose.
let publishing = true;

const send = (
  who: User,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  payload?: object,
) => test.request(who.cookie, method, url, payload, { publish: publishing });

async function privately(change: () => Promise<unknown>): Promise<void> {
  publishing = false;
  try {
    await change();
  } finally {
    publishing = true;
  }
}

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
  // Where a removal of the record is sent, and the draft it makes, for those that can be removed.
  removal?: { url: string; type: string; id: string };
}

let settingsHours = 8;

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
        removal: { url, type: "person", id: String(ids[0]) },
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
        removal: { url, type: "planned-hire", id: String(ids[0]) },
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
        removal: { url, type: "feature-team", id },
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
        removal: { url: `/api/lists/${id}`, type: "list", id },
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
        removal: { url, type: "list-item", id: String(choice?.id) },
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
        removal: { url, type: "field", id: field.id },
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
        removal: { url, type: "field", id: field.id },
      };
    },
  ],
  [
    "the planning settings",
    async () => {
      const change = async (who: User, hoursPerDay: number) =>
        ok(await send(who, "PATCH", "/api/planning-settings", { hoursPerDay }));
      // The settings are one record, so each test drafts hours they haven't had.
      settingsHours -= 1;
      const drafted = settingsHours;
      await change(maker, drafted);
      return {
        discard: `/api/records/planning-settings/${planningSettingsId}/draft`,
        change: (who) => change(who, drafted - 0.5),
        approval: {
          records: [{ type: "planning-settings", id: planningSettingsId }],
        },
      };
    },
  ],
];

describe("undoing the discard of a draft with the undoer's private change over it", () => {
  it.each(kinds)("keeps the private change to %s private", async (_, draft) => {
    const { discard, change, approval } = await draft();
    await change(other);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(other, "DELETE", discard),
    );

    await ok(
      await test.request(
        other.cookie,
        "POST",
        `/api/undo/${changeSetId}`,
        undefined,
        { publish: false },
      ),
    );

    const { changes } = await ok<{ changes: unknown[] }>(
      await test.request(other.cookie, "GET", "/api/unpublished"),
    );
    expect(changes).toHaveLength(1);
    const approver = await test.signedIn(permissions);
    await ok(await send(approver, "POST", "/api/drafts/approval", approval));
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });
});

describe("undoing the discard of a submitted draft with its own maker's private change over it", () => {
  it.each(kinds)(
    "puts the submitted draft of %s back and keeps the private change private",
    async (_, draft) => {
      const { discard, change, approval } = await draft();
      await privately(async () => change(maker));
      const { changeSetId } = await ok<{ changeSetId: string }>(
        await test.request(maker.cookie, "DELETE", discard, undefined, {
          publish: false,
        }),
      );

      await ok(
        await test.request(
          maker.cookie,
          "POST",
          `/api/undo/${changeSetId}`,
          undefined,
          { publish: false },
        ),
      );

      const { changes } = await ok<{ changes: unknown[] }>(
        await test.request(maker.cookie, "GET", "/api/unpublished"),
      );
      expect(changes).toHaveLength(1);
      await ok(await send(other, "POST", "/api/drafts/approval", approval));
      await ok(await send(maker, "POST", "/api/unpublished/discard"));
    },
  );
});

describe("undoing the discard of a submitted removal with the undoer's private change under it", () => {
  it.each(
    kinds.filter(
      ([kind]) => kind !== "a list's order" && kind !== "the planning settings",
    ),
  )(
    "puts the removal of %s back and keeps the private change private",
    async (_, draft) => {
      // Given the other's private change, with the maker's removal submitted over it since
      const { discard, change, approval, removal } = await draft();
      await ok(await send(other, "POST", "/api/drafts/approval", approval));
      const { url, type, id } = removal as NonNullable<Drafted["removal"]>;
      await privately(async () => change(other));
      await ok(await send(maker, "DELETE", url));

      // When the other discards both and undoes it
      const { changeSetId } = await ok<{ changeSetId: string }>(
        await test.request(other.cookie, "DELETE", discard, undefined, {
          publish: false,
        }),
      );
      await ok(
        await test.request(
          other.cookie,
          "POST",
          `/api/undo/${changeSetId}`,
          undefined,
          { publish: false },
        ),
      );

      // Then the removal waits again, with the private change still the other's alone
      const [waiting] = await test.connection
        .select({ action: drafts.action })
        .from(drafts)
        .where(and(eq(drafts.recordType, type), eq(drafts.recordId, id)));
      expect(waiting?.action).toBe("deleted");
      const { changes } = await ok<{ changes: unknown[] }>(
        await test.request(other.cookie, "GET", "/api/unpublished"),
      );
      expect(changes).toHaveLength(1);
      await ok(await send(other, "POST", "/api/unpublished/discard"));
    },
  );
});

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
        "This account changed a draft here, so another approver must approve it.",
      );
    },
  );
});

// The maker's rename of a person, submitted, and the other's start date, kept private. The other
// made no part of the submitted draft, so their discard gives nothing back, and can be undone.
async function renamedWithPrivateDate(url: string): Promise<void> {
  await ok(
    await send(maker, "PATCH", url, {
      preferredName: unique("Fictional Renamed"),
    }),
  );
  await privately(async () =>
    ok(await send(other, "PATCH", url, { startDate: "2021-02-01" })),
  );
  onTestFinished(async () => {
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });
}

describe("undoing the discard of a draft two people made that gives nothing back", () => {
  it("names each field's maker again, not the undoer for every field", async () => {
    // Given a rename by an account since deactivated, which gets nothing back, and the other's
    // start date, as a third user reads who made them
    const id = await approvedPerson(test, maker.cookie, async (added) => {
      await ok(
        await send(other, "POST", "/api/drafts/approval", { people: [added] }),
      );
    });
    const url = `/api/people/${id}`;
    const gone = await test.signedIn(permissions);
    await ok(
      await send(gone, "PATCH", url, {
        preferredName: unique("Fictional Renamed"),
      }),
    );
    await ok(await send(other, "PATCH", url, { startDate: "2021-02-01" }));
    await test.connection
      .update(users)
      .set({ deactivatedAt: new Date() })
      .where(eq(users.id, gone.id));
    const third = await test.signedIn(permissions);
    const madeBy = async () => {
      const { people } = await ok<{ people: Person[] }>(
        await test.request(third.cookie, "GET", "/api/people"),
      );
      const draft = people.find((one) => one.id === id)?.draft;
      return { changedBy: draft?.changedBy, editors: draft?.editors };
    };
    const before = await madeBy();
    expect(before.editors).toHaveLength(2);

    // When the other discards it and undoes that
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(other, "DELETE", `${url}/draft`),
    );
    await ok(await send(other, "POST", `/api/undo/${changeSetId}`));

    // Then the third user reads the same makers
    expect(await madeBy()).toEqual(before);
  });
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
    await renamedWithPrivateDate(url);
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

  it("needs another approver at once when the discard is undone, its maker's change being back for everyone", async () => {
    // Given the discard
    const { id, changeSetId } = await discarded();

    // When it is undone, with nothing submitted after
    await undo(changeSetId, { publish: false });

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

describe("a person's submitted draft with the discarder's private change over it", () => {
  const rename = { preferredName: unique("Fictional Renamed") };
  const draftOf = async (who: User, id: string) =>
    (
      await ok<{ people: Person[] }>(
        await test.request(who.cookie, "GET", "/api/people"),
      )
    ).people.find((one) => one.id === id);

  // The maker's rename submitted, the other's private change over it, and the other's discard of
  // both undone.
  async function undoneOver(change: (url: string) => Promise<unknown>) {
    const id = await approvedPerson(test, maker.cookie, async (added) => {
      await ok(
        await send(other, "POST", "/api/drafts/approval", { people: [added] }),
      );
    });
    const url = `/api/people/${id}`;
    await ok(await send(maker, "PATCH", url, rename));
    await change(url);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await test.request(other.cookie, "DELETE", `${url}/draft`, undefined, {
        publish: false,
      }),
    );
    await ok(
      await test.request(
        other.cookie,
        "POST",
        `/api/undo/${changeSetId}`,
        undefined,
        { publish: false },
      ),
    );
    return id;
  }

  const changedPrivately = (change: object) => async (url: string) =>
    ok(
      await test.request(other.cookie, "PATCH", url, change, {
        publish: false,
      }),
    );

  it("puts the private change back as private when the discard is undone", async () => {
    const id = await undoneOver(changedPrivately({ startDate: "2021-02-01" }));

    // Everyone else reads the rename alone, and the start date waits with the other, unsubmitted
    const third = await test.signedIn(permissions);
    expect((await draftOf(third, id))?.draft?.changed).toEqual([
      "preferredName",
    ]);
    const own = (await draftOf(other, id))?.draft;
    expect(own?.unpublished).toBe(true);
    expect(own?.changed).toEqual(
      expect.arrayContaining(["preferredName", "startDate"]),
    );
  });

  it("counts the undoer's own change, submitted alone, for approving their own", async () => {
    // Given the other's private change to a second person, in the same set as the one put back
    const [second] = await Promise.all([
      approvedPerson(test, maker.cookie, async (added) => {
        await ok(
          await send(other, "POST", "/api/drafts/approval", {
            people: [added],
          }),
        );
      }),
    ]);
    const id = await undoneOver(async (url) => {
      await changedPrivately({ startDate: "2021-02-01" })(url);
      await changedPrivately({ preferredName: unique("Fictional Kept") })(
        `/api/people/${second}`,
      );
    });

    // When the other submits only their change to the first
    await ok(
      await send(other, "POST", "/api/unpublished/publish", {
        drafts: { people: [id] },
      }),
    );

    // Then they may not approve it, holding their own change
    const approved = await send(other, "POST", "/api/drafts/approval", {
      people: [id],
    });
    expect(approved.statusCode, approved.body).toBe(403);
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("shows others the discard of a submitted removal as bringing the person back", async () => {
    // Given the other's private rename, with the maker's removal submitted under it since
    const id = await approvedPerson(test, maker.cookie, async (added) => {
      await ok(
        await send(other, "POST", "/api/drafts/approval", { people: [added] }),
      );
    });
    const url = `/api/people/${id}`;
    await changedPrivately(rename)(url);
    await ok(await send(maker, "DELETE", url));
    const third = await test.signedIn(permissions);
    const name = (await draftOf(third, id))?.preferredName;

    // When the other discards both
    await ok(
      await test.request(other.cookie, "DELETE", `${url}/draft`, undefined, {
        publish: false,
      }),
    );

    // Then a third user's history shows the person brought back by the discard
    const { entries } = await ok<ChangeHistory>(
      await test.request(third.cookie, "GET", "/api/changes"),
    );
    const discarded = entries.find(({ kind }) => kind === "discard");
    expect(
      discarded?.records.find((record) => record.name === name),
    ).toMatchObject({ kind: "person", action: "created" });
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("puts back the submitted value of a field the private change hid", async () => {
    const otherName = unique("Fictional Renamed");
    const id = await undoneOver(changedPrivately({ preferredName: otherName }));

    const third = await test.signedIn(permissions);
    expect((await draftOf(third, id))?.preferredName).toBe(
      rename.preferredName,
    );
    expect((await draftOf(other, id))?.preferredName).toBe(otherName);
  });

  it("puts back the submitted draft under a private removal", async () => {
    const id = await undoneOver(async (url) =>
      ok(
        await test.request(other.cookie, "DELETE", url, undefined, {
          publish: false,
        }),
      ),
    );

    const third = await test.signedIn(permissions);
    const shown = await draftOf(third, id);
    expect([shown?.draft?.action, shown?.preferredName]).toEqual([
      "changed",
      rename.preferredName,
    ]);
    const own = (await draftOf(other, id))?.draft;
    expect([own?.action, own?.unpublished]).toEqual(["deleted", true]);
  });
});

describe("a feature team's submitted draft with the discarder's private rename over it", () => {
  const teamOf = async (who: User, id: string) =>
    (
      await ok<{ teams: FeatureTeam[] }>(
        await test.request(who.cookie, "GET", "/api/feature-teams"),
      )
    ).teams.find((team) => team.id === id);

  it("is sent with the submitted draft, and put back under the rename when the discard is undone", async () => {
    // Given the maker's team waiting, and the other's private rename over it
    const name = unique("Fictional Feature Team");
    const { id } = await ok<{ id: string }>(
      await send(maker, "POST", "/api/feature-teams", { name }),
      201,
    );
    const url = `/api/feature-teams/${id}`;
    const rename = unique("Fictional Renamed");
    await ok(
      await test.request(
        other.cookie,
        "PATCH",
        url,
        { name: rename },
        { publish: false },
      ),
    );
    expect((await teamOf(other, id))?.draft?.shared?.fields).toEqual({
      name,
    });

    // When the other discards both and undoes it
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await test.request(other.cookie, "DELETE", `${url}/draft`, undefined, {
        publish: false,
      }),
    );
    await ok(
      await test.request(
        other.cookie,
        "POST",
        `/api/undo/${changeSetId}`,
        undefined,
        { publish: false },
      ),
    );

    // Then everyone else reads the maker's team, and the rename waits with the other, unsubmitted
    const third = await test.signedIn(permissions);
    expect((await teamOf(third, id))?.name).toBe(name);
    const own = await teamOf(other, id);
    expect([own?.name, own?.draft?.unpublished]).toEqual([rename, true]);
  });
});
