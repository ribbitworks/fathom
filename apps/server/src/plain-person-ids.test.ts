// SPDX-License-Identifier: Apache-2.0

// Integration tests against a PostgreSQL server of a person's Employee ID and a planned hire's
// requisition as plain text: refused with a hidden character when given, leaving the record as it
// was.

import type { Person } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, testPosition, turned, unique } from "./test-app.ts";
import {
  change,
  closeHireTests,
  editor,
  hireRequest,
  hireSeen,
  hiresSeen,
  liveHire,
  person,
  send,
  startHireTests,
} from "./test-hires.ts";

beforeAll(startHireTests);
afterAll(closeHireTests);

const peopleSeen = async (): Promise<Person[]> =>
  (await ok<{ people: Person[] }>(await send(editor, "GET", "/api/people")))
    .people;

describe("a person's Employee ID", () => {
  it("is refused with a hidden character when the person is added", async () => {
    const employeeId = turned(unique("E"));

    const response = await send(editor, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId,
          positionId: testPosition,
        },
      ],
    });

    expect(response.statusCode).toBe(400);
    expect((await peopleSeen()).map((one) => one.employeeId)).not.toContain(
      employeeId,
    );
  });

  it("is refused with a hidden character when changed", async () => {
    const id = await person();

    const response = await send(editor, "PATCH", `/api/people/${id}`, {
      employeeId: turned(unique("E")),
    });

    expect(response.statusCode).toBe(400);
    expect(
      (await peopleSeen()).find((one) => one.id === id)?.draft,
    ).toBeUndefined();
  });
});

describe("a planned hire's requisition", () => {
  it("is refused with a hidden character when the hire is added", async () => {
    const requisition = turned(unique("R"));

    const response = await send(
      editor,
      "POST",
      "/api/planned-hires",
      hireRequest({ requisition }),
    );

    expect(response.statusCode).toBe(400);
    expect(
      (await hiresSeen(editor)).hires.map((one) => one.requisition),
    ).not.toContain(requisition);
  });

  it("is refused with a hidden character when changed", async () => {
    const id = await liveHire();

    const response = await change(id, { requisition: turned(unique("R")) });

    expect(response.statusCode).toBe(400);
    expect((await hireSeen(id))?.draft).toBeUndefined();
  });
});
