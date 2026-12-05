// SPDX-License-Identifier: Apache-2.0

// Tests for who may open a file and add one, as each starting role, against a migrated PostgreSQL
// server, each expected answer worked out from the role's permissions alone.

import {
  type Permission,
  type Role,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { noField } from "./data/column-state.ts";
import { noFile } from "./data/file-transfers.ts";
import {
  errorOf,
  startTestApp,
  type TestApp,
  type TestUser,
} from "./test-app.ts";
import { fileTests, pdfName, pdfOf, type Placed } from "./test-files.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const {
  editor,
  column,
  upload,
  opened,
  editsPlan,
  onPerson,
  onHire,
  onFeature,
  onPrivatePage,
} = fileTests(() => test);

// Expected answers come from each role's permissions alone.
const roles = Object.keys(startingRoles) as Role[];
const holds = (role: Role, ...wanted: Permission[]) =>
  wanted.every((permission) =>
    // The role is always one of the starting roles.
    // eslint-disable-next-line security/detect-object-injection
    withImplied(startingRoles[role].permissions).includes(permission),
  );

const readers = new Map<Role, Promise<TestUser>>();
const signedInAs = (role: Role) => {
  const reader = readers.get(role) ?? test.signedIn(role);
  readers.set(role, reader);
  return reader;
};

describe("downloading as each starting role", () => {
  const cases: readonly [
    string,
    () => Promise<{ placed: Placed }>,
    (role: Role) => boolean,
  ][] = [
    [
      "a General column on Features",
      onFeature,
      (role) => holds(role, "features:view"),
    ],
    [
      "a General column on People",
      () => onPerson(),
      (role) => holds(role, "people:view"),
    ],
    [
      "a Personal column on People",
      () => onPerson("personal"),
      (role) => holds(role, "people:view", "personal:view"),
    ],
    [
      "a Confidential column on People",
      () => onPerson("confidential"),
      (role) => holds(role, "people:view", "confidential:view"),
    ],
    [
      "a column on a planned hire",
      () => onHire(),
      (role) => holds(role, "people:view"),
    ],
    [
      "a column on someone who has left",
      () => onPerson("general", { endDate: "2021-06-30" }),
      (role) => holds(role, "people:view", "personal:view"),
    ],
    ["another user's private page", () => onPrivatePage(), () => false],
  ];

  describe.each(cases)("a file in %s", (_where, place, opens) => {
    let placed: Placed;

    beforeAll(async () => {
      ({ placed } = await place());
    });

    it.each(roles)("as %s", async (role) => {
      const response = await opened(await signedInAs(role), placed);
      if (opens(role)) {
        expect(response.statusCode).toBe(200);
        expect(response.rawPayload).toEqual(pdfOf(placed.file.size));
      } else {
        expect(response.statusCode).toBe(404);
        expect(errorOf(response)).toBe(noFile);
      }
    });
  });

  it("opens a private page's file for its maker, only while their role may make pages", async () => {
    const { maker, placed } = await onPrivatePage();
    expect((await opened(maker, placed)).statusCode).toBe(200);
    await test.holdOnly(maker.id, startingRoles["team-member"].permissions);
    const response = await opened(maker, placed);
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(noFile);
  });
});

describe("uploading as each starting role", () => {
  // Where the role sees the column, and where it may also change it.
  const cases: readonly [
    string,
    () => Promise<string>,
    (role: Role) => { sees: boolean; edits: boolean },
  ][] = [
    [
      "a General column on Features",
      async () => {
        const user = await editsPlan();
        return (await column(user.cookie, { table: "features" })).id;
      },
      (role) => ({
        sees: holds(role, "features:view"),
        edits: holds(role, "features:edit"),
      }),
    ],
    ...(["general", "personal", "confidential"] as const).map(
      (visibility): (typeof cases)[number] => [
        `a ${visibility} column on People`,
        async () => (await column((await editor()).cookie, { visibility })).id,
        (role) => ({
          sees: holds(
            role,
            "people:view",
            ...(visibility === "general"
              ? []
              : [`${visibility}:view` as const]),
          ),
          edits: holds(
            role,
            "people:edit",
            ...(visibility === "general"
              ? []
              : [`${visibility}:edit` as const]),
          ),
        }),
      ],
    ),
    [
      "another user's private page",
      async () => (await onPrivatePage()).placed.columnId,
      () => ({ sees: false, edits: false }),
    ],
  ];

  describe.each(cases)("to %s", (_where, made, may) => {
    let columnId: string;

    beforeAll(async () => {
      columnId = await made();
    });

    it.each(roles)("as %s", async (role) => {
      const response = await upload(
        (await signedInAs(role)).cookie,
        columnId,
        pdfOf(2048),
        pdfName(),
      );
      const { sees, edits } = may(role);
      expect(response.statusCode).toBe(!sees ? 404 : edits ? 201 : 403);
      if (!sees) expect(errorOf(response)).toBe(noField);
    });
  });

  it("takes a private page's file from its maker, only while their role may make pages", async () => {
    const { maker, placed } = await onPrivatePage();
    expect(
      (await upload(maker.cookie, placed.columnId, pdfOf(9), pdfName()))
        .statusCode,
    ).toBe(201);
    await test.holdOnly(maker.id, startingRoles["team-member"].permissions);
    const response = await upload(
      maker.cookie,
      placed.columnId,
      pdfOf(9),
      pdfName(),
    );
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(noField);
  });
});
