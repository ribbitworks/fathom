// SPDX-License-Identifier: Apache-2.0

// Tests for lookup columns against a migrated PostgreSQL server: kept, changed and approved, left
// out for readers who don't see their table, and holding what they follow and its class in place.

import { named } from "@fathom/shared";
import type { Field, List, ProjectPlan } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  changeEntry,
  errorOf,
  ok,
  sender,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";

let test: TestApp;
const send = sender(() => test);

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const editor = () => test.signedIn("workforce-administrator");
const planner = () => test.signedIn("product-manager");

// A column drafted on a table and approved.
async function added(
  cookie: string,
  body: object,
  table = "people",
): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await send(cookie, "POST", `/api/${table}/columns`, {
      name: unique("Fictional Column"),
      visibility: "general",
      ...body,
    }),
    201,
  );
  await test.approveLists();
  return field;
}

const recordColumn = (
  cookie: string,
  table = "people",
  linkedTable = "people",
) => added(cookie, { type: "record", linkedTable }, table);

const lookup = (
  cookie: string,
  via: string,
  shows: string,
  { table = "people", visibility = "general" } = {},
) =>
  send(cookie, "POST", `/api/${table}/columns`, {
    name: unique("Fictional Lookup"),
    type: "lookup",
    visibility,
    lookupVia: via,
    lookupShows: shows,
  });

const fieldsOf = async (cookie: string) =>
  (await ok<{ fields: Field[] }>(await send(cookie, "GET", "/api/people")))
    .fields;

describe("a lookup", () => {
  it("is added following a Record column, and keeps its settings once approved", async () => {
    // Given a Record column on People linking to People
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);

    // When a lookup shows the linked person's name, and is approved
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    await test.approveLists();

    // Then it keeps what it follows and shows, and the table its Record column links to
    expect(
      (await fieldsOf(cookie)).find(({ id }) => id === field.id),
    ).toMatchObject({
      type: "lookup",
      lookupVia: mentor.id,
      lookupShows: "preferredName",
      linkedTable: "people",
      listId: null,
    });
  });

  it("shows an added column of the table it links to", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const note = await added(cookie, { type: "text" });
    expect((await lookup(cookie, mentor.id, note.id)).statusCode).toBe(201);
  });

  it("refuses showing another lookup, going one hop only", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const { field: name } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    const refused = await lookup(cookie, mentor.id, name.id);
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toBe("Choose a column of the table it links to.");
  });

  it("refuses following a column that isn't a Record column", async () => {
    const { cookie } = await editor();
    const date = await added(cookie, { type: "date" });
    const refused = await lookup(cookie, date.id, "preferredName");
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toBe("Choose a Record column on this table.");
  });

  it("changes what it follows and shows through one draft, named in the history and approved", async () => {
    // Given a live lookup showing a mentor's name
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const sponsor = await added(cookie, {
      type: "record",
      linkedTable: "features",
    });
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    await test.approveLists();

    // When its draft follows a Record column linking to Features, and shows a feature's Status
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(cookie, "PUT", `/api/people/columns/${field.id}`, {
        name: field.name,
        type: "lookup",
        visibility: "general",
        lookupVia: sponsor.id,
        lookupShows: "statusId",
      }),
    );

    // Then the history names both columns it followed and showed, before and after
    const fields = (await changeEntry(test, cookie, changeSetId))?.records.find(
      ({ kind }) => kind === "field",
    )?.fields;
    expect(fields).toContainEqual(
      expect.objectContaining({
        field: "lookupVia",
        oldValue: mentor.name,
        newValue: sponsor.name,
      }),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({
        field: "lookupShows",
        oldValue: "Name",
        newValue: "Status",
      }),
    );

    // And once approved it goes live with both, linking to Features
    await test.approveLists();
    expect(
      (await fieldsOf(cookie)).find(({ id }) => id === field.id),
    ).toMatchObject({
      lookupVia: sponsor.id,
      lookupShows: "statusId",
      linkedTable: "features",
    });
  });

  it("comes back with what it follows and shows once its discarding is undone", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(cookie, "DELETE", `/api/people/columns/${field.id}/draft`),
    );
    await ok(await send(cookie, "POST", `/api/undo/${changeSetId}`));
    await test.approveLists();
    expect(
      (await fieldsOf(cookie)).find(({ id }) => id === field.id),
    ).toMatchObject({
      lookupVia: mentor.id,
      lookupShows: "preferredName",
      linkedTable: "people",
    });
  });

  it("moves to another class while only drafted, keeping what it follows and shows", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    await ok(
      await send(cookie, "PUT", `/api/columns/${field.id}/class`, {
        dataClass: "personal",
      }),
    );
    await test.approveLists();
    expect(
      (await fieldsOf(cookie)).find(({ id }) => id === field.id),
    ).toMatchObject({
      visibility: "personal",
      lookupVia: mentor.id,
      lookupShows: "preferredName",
    });
  });

  it("is left out for a reader who doesn't see the table its Record column links to", async () => {
    // Given a lookup on Features showing the name of a linked person
    const { cookie } = await planner();
    const contact = await recordColumn(cookie, "features");
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, contact.id, "preferredName", { table: "features" }),
      201,
    );
    await test.approveLists();

    // When readers of Features, one seeing People and one not, read the table
    const both = await test.signedIn(["features:view", "people:view"]);
    const featuresOnly = await test.signedIn(["features:view"]);

    // Then only the one who sees People gets it
    const has = async (reader: { cookie: string }) =>
      (
        await ok<ProjectPlan>(await send(reader, "GET", "/api/projects"))
      ).featureColumns.fields.some(({ id }) => id === field.id);
    expect(await has(both)).toBe(true);
    expect(await has(featuresOnly)).toBe(false);
  });

  it("showing a feature's release is left out for a reader who doesn't see features", async () => {
    // Given a lookup on People showing the release of a linked feature
    const { cookie } = await editor();
    const worksOn = await recordColumn(cookie, "people", "features");
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, worksOn.id, "release"),
      201,
    );
    await test.approveLists();

    // When readers of People, one seeing Features and one not, read the table
    const both = await test.signedIn(["people:view", "features:view"]);
    const peopleOnly = await test.signedIn(["people:view"]);

    // Then only the one who sees Features gets it
    const has = async (reader: { cookie: string }) =>
      (await fieldsOf(reader.cookie)).some(({ id }) => id === field.id);
    expect(await has(both)).toBe(true);
    expect(await has(peopleOnly)).toBe(false);
  });
});

describe("the columns a lookup follows", () => {
  it("can't be removed while a lookup follows them", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const note = await added(cookie, { type: "text" });
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, note.id),
      201,
    );
    for (const followed of [mentor, note]) {
      const removed = await send(
        cookie,
        "DELETE",
        `/api/people/columns/${followed.id}`,
      );
      expect(removed.statusCode).toBe(409);
      expect(errorOf(removed)).toBe(
        `${named(field.name)} uses ${named(followed.name)}, so change or remove ${named(field.name)} first.`,
      );
    }
  });

  it("are approved before, or with, the lookup", async () => {
    const { cookie } = await editor();
    const { field: mentor } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Mentor"),
        type: "record",
        linkedTable: "people",
        visibility: "general",
      }),
      201,
    );
    const { field } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "preferredName"),
      201,
    );
    const approver = await test.signedIn("engineering-director");
    const decide = (columns: string[]) =>
      send(approver.cookie, "POST", "/api/drafts/approval", { columns });
    expect((await decide([field.id])).statusCode).toBe(409);
    expect((await decide([mentor.id, field.id])).statusCode).toBe(200);
  });
});

describe("a lookup's class", () => {
  it("is never looser than the column it shows", async () => {
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const secret = await added(cookie, {
      type: "text",
      visibility: "confidential",
    });
    const looser = await lookup(cookie, mentor.id, secret.id);
    expect(errorOf(looser)).toContain(
      `${named(secret.name)} is Confidential, so `,
    );
    expect(
      (
        await lookup(cookie, mentor.id, secret.id, {
          visibility: "confidential",
        })
      ).statusCode,
    ).toBe(201);
  });

  it("keeps what it shows, and the list it draws on, from moving to a stricter class", async () => {
    // Given General lookups showing an added choice column and the built-in Position
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const { list: sites } = await ok<{ list: List }>(
      await send(cookie, "POST", "/api/lists", {
        name: unique("Fictional Sites"),
        visibility: "general",
      }),
      201,
    );
    const site = await added(cookie, { type: "choice", listId: sites.id });
    const { field: sited } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, site.id),
      201,
    );
    const { field: positioned } = await ok<{ field: Field }>(
      await lookup(cookie, mentor.id, "positionId"),
      201,
    );
    await test.approveLists();
    const { lists } = await ok<{ lists: List[] }>(
      await send(cookie, "GET", "/api/lists"),
    );
    const positions = lists.find(({ builtIn }) => builtIn === "positions");

    // When the choice column's list, or the Positions list, is moved to Personal
    const classifier = await test.signedIn("engineering-director");
    const moved = (list: List | undefined) =>
      send(classifier.cookie, "PUT", `/api/lists/${String(list?.id)}/class`, {
        dataClass: "personal",
      });

    // Then each move is refused, naming the lookup
    const refusedSites = await moved(sites);
    expect(refusedSites.statusCode).toBe(409);
    expect(errorOf(refusedSites)).toBe(
      `${named(sited.name)} uses ${named(sites.name)}, so give ${named(sited.name)} that class first.`,
    );
    expect(errorOf(await moved(positions))).toBe(
      `${named(positioned.name)} uses ${named(positions?.name)}, so give ${named(positioned.name)} that class first.`,
    );
  });

  it("keeps an added column, or People's details, it shows from moving to a stricter class", async () => {
    // Given Personal lookups showing an added column, Start and Reporting since
    const { cookie } = await editor();
    const mentor = await recordColumn(cookie);
    const note = await added(cookie, { type: "text", visibility: "personal" });
    const shown = new Map<string, Field>();
    for (const shows of [note.id, "startDate", "managerFrom"]) {
      const { field } = await ok<{ field: Field }>(
        await lookup(cookie, mentor.id, shows, { visibility: "personal" }),
        201,
      );
      shown.set(shows, field);
    }
    await test.approveLists();

    // When each is moved to Confidential
    const classifier = await test.signedIn("engineering-director");
    const move = (url: string) =>
      send(classifier.cookie, "PUT", url, { dataClass: "confidential" });
    const name = (shows: string) => String(shown.get(shows)?.name);

    // Then each move is refused, naming the lookup
    expect(errorOf(await move(`/api/columns/${note.id}/class`))).toBe(
      `${named(name(note.id))} uses ${named(note.name)}, so give ${named(name(note.id))} that class first.`,
    );
    expect(errorOf(await move("/api/data-classes/startDate"))).toContain(
      `${named(name("startDate"))} uses `,
    );
    expect(errorOf(await move("/api/data-classes/managerHistory"))).toContain(
      `${named(name("managerFrom"))} uses `,
    );
  });
});
