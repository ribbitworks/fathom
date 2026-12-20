// SPDX-License-Identifier: Apache-2.0

// Tests of adding people and planned hires together, which are sent as two requests.

import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api.ts";
import { peopleRecordActions } from "./people-actions.ts";
import type { RowRequest } from "./people-rows.ts";
import { serverAnswers } from "./test-support.tsx";
import { s1, u1 } from "./test-people-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const person: RowRequest = {
  preferredName: "Casey Fictional",
  employeeId: "F-1",
  positionId: "00000000-0000-4000-8000-000000000001",
  values: {},
  links: {},
};
const hire: RowRequest = {
  preferredName: "",
  employeeId: "REQ-1",
  positionId: "00000000-0000-4000-8000-000000000001",
  kind: "planned-hire",
  values: {},
  links: {},
};

// What adding some rows gave: the save's own answer, or what it failed with.
async function adding(requests: readonly RowRequest[]): Promise<unknown> {
  let saving: Promise<unknown> = Promise.resolve();
  const changes = {
    save: (spec: { save: () => Promise<unknown> }) => {
      saving = spec.save().catch((error: unknown) => error);
    },
    undoable: vi.fn(),
    done: vi.fn(),
  } as unknown as Parameters<typeof peopleRecordActions>[0]["changes"];
  peopleRecordActions({
    changes,
    askDiscard: vi.fn(),
    data: undefined,
    lists: undefined,
    approves: [],
    onDecision: vi.fn(),
    from: undefined,
    now: "2026-06-15",
  }).add(
    requests.map((request, index) => ({ id: `new-${String(index)}`, request })),
    vi.fn(),
    vi.fn(),
    vi.fn(),
  );
  return saving;
}

// One row refused, as the server names a refusal of the only row sent.
const refusal = () =>
  Response.json(
    {
      worded: true,
      error: "Someone already has that ID.",
      field: "employeeId",
    },
    { status: 409 },
  );

describe("adding people and planned hires together", () => {
  it("names the one person refused by the row it was asked for in", async () => {
    // Given a server refusing the only person sent
    serverAnswers({ "POST /api/people": () => refusal() });

    // When a planned hire, then a person, are added together
    const failed = await adding([hire, person]);

    // Then the refusal names the person's row
    expect(failed).toBeInstanceOf(ApiError);
    expect((failed as ApiError).refusals).toEqual([
      { row: 1, error: "Someone already has that ID.", field: "employeeId" },
    ]);
  });

  it("names a planned hire refused alone, with no people to take back", async () => {
    // Given a server refusing the only hire sent
    const fetch = serverAnswers({ "POST /api/planned-hires": () => refusal() });

    // When a planned hire alone is added
    const failed = await adding([hire]);

    // Then nothing is taken back, and the refusal names its row
    expect(fetch).toHaveBeenCalledOnce();
    expect((failed as ApiError).refusals).toEqual([
      { row: 0, error: "Someone already has that ID.", field: "employeeId" },
    ]);
  });

  it("takes back the people just added when the planned hires are refused, naming the hires' rows", async () => {
    // Given a server adding the person, then refusing the hire
    const fetch = serverAnswers({
      "POST /api/people": () =>
        Response.json({ ids: ["p9"], changeSetId: s1 }, { status: 201 }),
      "POST /api/planned-hires": () => refusal(),
      [`POST /api/undo/${s1}`]: () => Response.json({ changeSetId: u1 }),
    });

    // When a person, then a planned hire, are added together
    const failed = await adding([person, hire]);

    // Then the person's add is undone, and the refusal names the hire's row
    expect(fetch.mock.calls.some(([url]) => url === `/api/undo/${s1}`)).toBe(
      true,
    );
    expect((failed as ApiError).refusals).toEqual([
      { row: 1, error: "Someone already has that ID.", field: "employeeId" },
    ]);
  });
});
