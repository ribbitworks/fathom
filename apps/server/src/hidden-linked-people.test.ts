// SPDX-License-Identifier: Apache-2.0

// Access control tests for people not yet started, or who have left, whom a Record column links to: a
// role that can't see start and end dates is told of them nowhere, and keeps the links it can't see.

import { keepDatedDetails } from "./data/dated-values.ts";
import {
  drafts,
  fields,
  listItems,
  recordChanges,
  valueField,
} from "@fathom/db";
import type { Hires, Permission, ProjectPlan } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  generalApprover,
  rejectedInPlace,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  changeSetOf,
  closeUnpublishedTests,
  decide,
  history,
  keepingSide,
  livePeople,
  personOf,
  publish,
  reader,
  saved,
  send,
  startUnpublishedTests,
  test,
  type User,
  user,
} from "./test-unpublished.ts";

// Edits people and the hiring plan, but doesn't see start and end dates.
const hireEditor: Permission[] = [
  ...generalApprover,
  "people:edit",
  "hiring-plan:edit",
  "confidential:edit",
];
const historyPage = 200;
const reason = "Fictional reason naming them";

interface Column {
  one: string;
  several: string;
}
const columns: Record<"people" | "features", Column> = {
  people: { one: "", several: "" },
  features: { one: "", several: "" },
};
let current: string;
let other: string;
let joining: string;
let joiningName: string;
let left: string;
let leftName: string;

// Someone live with the dates given, whose history names them.
async function dated(
  preferredName: string,
  dates: { startDate: string; endDate?: string },
): Promise<string> {
  const { ids } = await saved<{ ids: string[] }>(alice, "POST", "/api/people", {
    people: [
      {
        preferredName,
        employeeId: unique("E"),
        positionId: testPosition,
        ...dates,
      },
    ],
  });
  await publish(alice);
  await approved({ people: ids });
  return String(ids[0]);
}

async function approved(body: object): Promise<void> {
  const response = await decide("approval", body);
  expect(response.statusCode, response.body).toBe(200);
}

// Rejected where it stands, as a draft no account made is, so others see it and may see its reason.
const rejected = (type: string, id: string) =>
  rejectedInPlace(test, { type, id }, reason);

beforeAll(async () => {
  await startUnpublishedTests();
  for (const tableName of ["people", "features"] as const) {
    const ids = { one: randomUUID(), several: randomUUID() };
    for (const [takes, id] of Object.entries(ids)) {
      await test.connection.insert(fields).values({
        id,
        tableName,
        name: unique("Fictional Contact"),
        type: "record",
        linkedTable: "people",
        visibility: "general",
        multiple: takes === "several",
      });
    }
    // The table is one of the two just above.
    // eslint-disable-next-line security/detect-object-injection
    columns[tableName] = ids;
  }
  [current, other] = (await livePeople(2)) as [string, string];
  joiningName = unique("Fictional Starter");
  joining = await dated(joiningName, { startDate: "2999-01-01" });
  leftName = unique("Fictional Leaver");
  left = await dated(leftName, {
    startDate: "2020-01-01",
    endDate: "2021-01-01",
  });
  // A page of later changes, so the history read holds none of their own, which would hide them too.
  for (let made = 0; made < historyPage; made += 1) {
    await recordChanges(test.connection, null, [
      {
        recordType: "person",
        recordId: current,
        action: "changed",
        field: "preferredName",
        tier: "general",
        oldValue: null,
        newValue: "Fictional Person",
      },
    ]);
  }
});

afterAll(closeUnpublishedTests);

type Takes = keyof Column;
const linkedIn = (
  table: "people" | "features",
  takes: Takes,
  ids: string[] | null,
) =>
  // The table and the column are fixed ones.
  // eslint-disable-next-line security/detect-object-injection
  ({ linked: { [columns[table][takes]]: ids } });

// A live person, with a published draft linking them to those given.
async function linking(...ids: string[]): Promise<string> {
  const [id] = (await livePeople(1)) as [string];
  await saved(
    alice,
    "PATCH",
    `/api/people/${id}`,
    linkedIn("people", "several", ids),
  );
  await publish(alice);
  return id;
}

// A live planned hire, with a published draft linking it to those given.
async function hireLinking(...ids: string[]): Promise<string> {
  const { ids: added } = await saved<{ ids: string[] }>(
    alice,
    "POST",
    "/api/planned-hires",
    { hires: [{ positionId: testPosition, targetDate: "2990-03-15" }] },
  );
  const id = String(added[0]);
  await publish(alice);
  await approved({ plannedHires: [id] });
  await saved(
    alice,
    "PATCH",
    `/api/planned-hires/${id}`,
    linkedIn("people", "several", ids),
  );
  await publish(alice);
  return id;
}

const featuresSeen = async (who: User) =>
  (await send(who, "GET", "/api/projects")).json<ProjectPlan>().features;
const featureSeen = async (who: User, id: string) =>
  (await featuresSeen(who)).find((feature) => feature.id === id);
const saveFeature = (who: User, id: string, name: string, links: object) =>
  saved(who, "PUT", `/api/features/${id}`, { name, ...links });

// A live feature, with a published draft linking it to those given.
async function featureLinking(
  takes: Takes,
  ...ids: string[]
): Promise<{ id: string; name: string }> {
  const name = unique("Fictional Feature");
  await saved(approver, "POST", "/api/features", { records: [{ name }] });
  await publish(approver);
  const id = String(
    (await featuresSeen(approver)).find((one) => one.name === name)?.id,
  );
  await approved({ records: [{ type: "feature", id }] });
  await saveFeature(approver, id, name, linkedIn("features", takes, ids));
  await publish(approver);
  return { id, name };
}

const projectSeen = async (who: User, id: string) =>
  (await send(who, "GET", "/api/projects"))
    .json<ProjectPlan>()
    .projects.find((project) => project.id === id);

const hireSeen = async (who: User, id: string) =>
  (await send(who, "GET", "/api/planned-hires"))
    .json<Hires>()
    .hires.find((hire) => hire.id === id);

const draftOf = async (recordType: string, id: string) =>
  (
    await test.connection
      .select({ action: drafts.action, fields: drafts.fields })
      .from(drafts)
      .where(and(eq(drafts.recordType, recordType), eq(drafts.recordId, id)))
  )[0];

describe("someone a role doesn't see on People, linked by a Record column", () => {
  it.each([
    ["not yet started", () => [joining, joiningName]],
    ["who has left", () => [left, leftName]],
  ] as [string, () => [string, string]][])(
    "is in the change history, %s, only for a role that sees start and end dates",
    async (_case, linked) => {
      const [id, name] = linked();
      await linking(id);

      expect(JSON.stringify(await history(approver))).toContain(name);
      const seen = await history(reader);
      expect(JSON.stringify(seen)).not.toContain(name);
      // Nor is a change that shows nobody, which would tell that someone hidden was linked.
      const latest = seen[0]?.records ?? [];
      expect(latest.flatMap((record) => record.fields)).toEqual([]);
    },
  );

  it("is sent in no value or draft, nor is a draft linking only them, live or drafted", async () => {
    // Given a person and a planned hire live with a leaver, and a feature live with nobody hidden
    const person = await linking(left);
    const hire = await hireLinking(left);
    const feature = await featureLinking("several", current);
    await approved({
      people: [person],
      plannedHires: [hire],
      records: [{ type: "feature", id: feature.id }],
    });

    // When someone joining is linked too, in drafts
    const links = linkedIn("people", "several", [left, joining]);
    await saved(alice, "PATCH", `/api/people/${person}`, links);
    await saved(alice, "PATCH", `/api/planned-hires/${hire}`, links);
    await publish(alice);
    await saveFeature(
      approver,
      feature.id,
      feature.name,
      linkedIn("features", "several", [current, joining]),
    );
    await publish(approver);

    // Then only a role that sees start and end dates is sent them, or any draft
    const planner = await user(generalApprover);
    const seenBy = async (who: User) => [
      await personOf(who, person),
      await hireSeen(who, hire),
      await featureSeen(who, feature.id),
    ];
    for (const record of await seenBy(approver)) {
      expect(JSON.stringify(record)).toContain(joining);
      expect(record?.draft).toBeDefined();
    }
    for (const record of [
      ...(await seenBy(reader)),
      ...(await seenBy(planner)),
    ]) {
      expect(record).toBeDefined();
      expect(JSON.stringify(record)).not.toContain(left);
      expect(JSON.stringify(record)).not.toContain(joining);
      expect(record?.draft).toBeUndefined();
    }
  });

  it("stays on the plan once they have left, for a Product Manager to unlink and approve", async () => {
    const manager = await user("product-manager");
    const { id, name } = await featureLinking("one", left);
    expect(JSON.stringify(await featureSeen(manager, id))).toContain(left);
    await approved({ records: [{ type: "feature", id }] });
    await saveFeature(approver, id, name, linkedIn("features", "one", []));
    await publish(approver);

    const response = await send(manager, "POST", "/api/drafts/approval", {
      records: [{ type: "feature", id }],
    });
    expect(response.statusCode, response.body).toBe(200);
  });

  it("stays hidden in a draft once removed from Fathom", async () => {
    const removed = await dated(unique("Fictional Starter"), {
      startDate: "2999-01-01",
    });
    const { id } = await featureLinking("one", removed);
    await saved(alice, "DELETE", `/api/people/${removed}`);
    await publish(alice);
    await approved({ people: [removed] });

    const feature = await featureSeen(reader, id);
    expect(feature).toBeDefined();
    expect(feature?.draft).toBeUndefined();
    expect(JSON.stringify(feature)).not.toContain(removed);
  });

  it("makes a draft linking only them no draft for a role that decides drafts, and one changing more refused", async () => {
    const planner = await user(generalApprover);
    const person = await linking(joining);
    const hire = await hireLinking(joining);
    const only = await featureLinking("several", joining);
    const more = await featureLinking("several", joining, current);
    const answers = [];
    for (const asked of [
      { people: [person] },
      { plannedHires: [hire] },
      { records: [{ type: "feature", id: only.id }] },
      { records: [{ type: "feature", id: more.id }] },
    ]) {
      const body = { ...asked, reason };
      answers.push(
        (await send(planner, "POST", "/api/drafts/rejection", body)).statusCode,
      );
    }
    expect(answers).toEqual([404, 404, 404, 403]);
  });

  it("marks a draft linking them beyond the role's approval beneath the role's own removal", async () => {
    // Given a draft linking two people, one joining whom no other record links
    const planner = await user(generalApprover);
    const unlinked = await dated(unique("Fictional Starter"), {
      startDate: "2999-01-01",
    });
    const { id } = await featureLinking("several", unlinked, current);

    // When a role that doesn't see them removes the feature privately
    await saved(planner, "DELETE", `/api/features/${id}`);

    // Then it reads as holding more than the role sees, as approving it is refused
    expect((await featureSeen(planner, id))?.draft).toMatchObject({
      action: "deleted",
      holdsUnseen: true,
    });
    const body = { records: [{ type: "feature", id }] };
    expect(
      (await send(planner, "POST", "/api/drafts/approval", body)).statusCode,
    ).toBe(403);
    await send(planner, "POST", "/api/unpublished/discard");
  });

  it("marks a new feature that links them, which a project's draft naming it takes along", async () => {
    // Given a feature drafted to be added, linking someone joining beside someone current
    const planner = await user(generalApprover);
    const feature = unique("Fictional Feature");
    const { ids: features } = await saved<{ ids: string[] }>(
      approver,
      "POST",
      "/api/features",
      { records: [{ name: feature }] },
    );
    const featureId = String(features[0]);
    await saveFeature(
      approver,
      featureId,
      feature,
      linkedIn("features", "several", [current, joining]),
    );

    // And a live project whose draft names it, both published
    const name = unique("Fictional Project");
    const { ids: projects } = await saved<{ ids: string[] }>(
      approver,
      "POST",
      "/api/projects",
      { records: [{ name }] },
    );
    const id = String(projects[0]);
    await publish(approver);
    await approved({ records: [{ type: "project", id }] });
    await saved(approver, "PUT", `/api/projects/${id}`, {
      name,
      featureIds: [featureId],
    });
    await publish(approver);

    // Then a role that doesn't see them is told the feature's draft holds more than it sees, which
    // marks the project's draft that takes it along, and approving the project is refused
    expect((await featureSeen(planner, featureId))?.draft?.holdsUnseen).toBe(
      true,
    );
    expect(
      (await projectSeen(planner, id))?.draft?.holdsUnseen,
    ).toBeUndefined();
    const body = { records: [{ type: "project", id }] };
    expect(
      (await send(planner, "POST", "/api/drafts/approval", body)).statusCode,
    ).toBe(403);
  });

  it("hides who linked them in a draft that changes more", async () => {
    // Given a draft Alice makes of a person, which Bob then links, in another column, to someone joining
    const id = await linking(current);
    await saved(
      bob,
      "PATCH",
      `/api/people/${id}`,
      linkedIn("people", "one", [joining]),
    );
    await publish(bob);

    const editors = async (who: User) =>
      (await personOf(who, id))?.draft?.editors;
    expect(await editors(approver)).toEqual([alice.name, bob.name]);
    expect(await editors(reader)).toEqual([alice.name]);
  });

  it.each([
    [
      "person's",
      async (...ids: string[]) => {
        const id = await linking(...ids);
        await rejected("person", id);
        return id;
      },
      personOf,
    ],
    [
      "planned hire's",
      async (...ids: string[]) => {
        const id = await hireLinking(...ids);
        await rejected("planned-hire", id);
        return id;
      },
      hireSeen,
    ],
    [
      "feature's",
      async (...ids: string[]) => {
        const { id } = await featureLinking("several", ...ids);
        await rejected("feature", id);
        return id;
      },
      featureSeen,
    ],
  ] as const)(
    "hides the reason a %s draft adding them was rejected",
    async (_kind, rejecting, seen) => {
      const planner = await user(generalApprover);
      const hidden = await rejecting(current, joining);

      const reasonFor = async (who: User, id: string) =>
        (await seen(who, id))?.draft?.reason;
      expect(await reasonFor(approver, hidden)).toBe(reason);
      expect((await seen(planner, hidden))?.draft).toBeDefined();
      expect(await reasonFor(planner, hidden)).toBeUndefined();
    },
  );

  it("hides the reason removing a feature linked to them was rejected", async () => {
    const { id } = await featureLinking("one", joining);
    await approved({ records: [{ type: "feature", id }] });
    await saved(approver, "DELETE", `/api/features/${id}`);
    await publish(approver);
    await rejected("feature", id);

    expect((await featureSeen(approver, id))?.draft?.reason).toBe(reason);
    const draft = (await featureSeen(reader, id))?.draft;
    expect(draft?.action).toBe("deleted");
    expect(draft?.reason).toBeUndefined();
  });

  it.each([["live"], ["published"]])(
    "is kept, %s, when a role that can't see them chooses someone else, then clears it",
    async (state) => {
      // Given a feature that looks to a Feature Lead to be linked to nobody
      const lead = await user("feature-lead");
      const { id, name } = await featureLinking("one", joining);
      if (state === "live")
        await approved({ records: [{ type: "feature", id }] });

      // When the Feature Lead chooses someone, clears the cell, and publishes
      for (const chosen of [[current], null]) {
        await saveFeature(lead, id, name, linkedIn("features", "one", chosen));
      }
      await send(lead, "POST", "/api/unpublished/publish");

      // Then the link is there still
      const feature = await featureSeen(approver, id);
      expect(feature?.linked).toEqual({ [columns.features.one]: [joining] });
    },
  );

  it("is kept with the links each side makes, when a role that can't see them publishes", async () => {
    // Given a Feature Lead's link, unpublished
    const lead = await user("feature-lead");
    const { id, name } = await featureLinking("several", current);
    const links = (...ids: string[]) => linkedIn("features", "several", ids);
    await saveFeature(lead, id, name, links(current, other));

    // When someone joining is linked too, approved first
    await saveFeature(approver, id, name, links(current, joining));
    await publish(approver);
    await approved({ records: [{ type: "feature", id }] });
    const response = await send(lead, "POST", "/api/unpublished/publish");

    // Then both are linked, without asking or giving anything up
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).not.toHaveProperty("givenUp");
    expect((await draftOf("feature", id))?.fields).toMatchObject({
      [valueField(columns.features.several)]: {
        people: [current, joining, other].sort(),
      },
    });
  });

  it("makes no difference to emptying a column that must be filled in", async () => {
    const editor = await user(["people:edit"]);
    const id = await linking(current, left);
    const required = (value: boolean) =>
      test.connection
        .update(fields)
        .set({ required: value })
        .where(eq(fields.id, columns.people.several));
    await required(true);
    const response = await send(
      editor,
      "PATCH",
      `/api/people/${id}`,
      linkedIn("people", "several", []),
    );
    await required(false);
    expect(response.statusCode).toBe(400);
    expect(response.body).toContain("must be filled in.");
  });

  it("is kept when such a role saves a person's or planned hire's links, and refused as a new link", async () => {
    const editor = await user(hireEditor);
    const person = await linking(left);
    const hire = await hireLinking(left);
    await approved({ people: [person], plannedHires: [hire] });
    const field = valueField(columns.people.several);
    for (const [kind, url, id] of [
      ["person", "people", person],
      ["planned-hire", "planned-hires", hire],
    ] as const) {
      const change = (ids: string[]) =>
        send(
          editor,
          "PATCH",
          `/api/${url}/${id}`,
          linkedIn("people", "several", ids),
        );
      const response = await change([current]);
      expect(response.statusCode, response.body).toBe(200);
      const refusal = await change([joining]);
      expect(refusal.statusCode).toBe(400);
      expect(refusal.body).toContain("no longer exists");
      await publish(editor);
      expect((await draftOf(kind, id))?.fields).toMatchObject({
        [field]: { people: [current, left].sort() },
      });
    }
  });

  it("is not taken away by undoing a change published alongside their link", async () => {
    const editor = await user(hireEditor);
    const person = await linking(current);
    const hire = await hireLinking(current);
    const [third] = (await livePeople(1)) as [string];
    for (const [kind, url, id] of [
      ["person", "people", person],
      ["planned-hire", "planned-hires", hire],
    ] as const) {
      const linkTo = (who: User, ids: string[]) =>
        changeSetOf(
          who,
          "PATCH",
          `/api/${url}/${id}`,
          linkedIn("people", "several", ids),
        );
      // Given a role without dates adding a link, unpublished, then someone else adding one to the
      // person joining, published, then the role adding another, published with theirs
      await linkTo(editor, [current, other]);
      await linkTo(alice, [current, joining]);
      await publish(alice);
      await approved(
        kind === "person" ? { people: [id] } : { plannedHires: [id] },
      );
      const last = await linkTo(editor, [current, other, third]);
      await publish(editor);

      // When the role undoes its last change, then it is refused, and every link stays
      const response = await send(editor, "POST", `/api/undo/${last}`);
      expect(response.statusCode, response.body).toBe(409);
      expect((await draftOf(kind, id))?.fields).toMatchObject({
        [valueField(columns.people.several)]: {
          people: [current, joining, other, third].sort(),
        },
      });
    }
  });

  it("is not named in refusing them as a planned hire's manager", async () => {
    const editor = await user(hireEditor);
    const id = await hireLinking(current);
    const refusal = (who: User, managerId: string) =>
      send(who, "PATCH", `/api/planned-hires/${id}`, { managerId });

    const unseen = await refusal(editor, joining);
    expect(unseen.statusCode).toBe(400);
    expect(unseen.body).toBe((await refusal(editor, randomUUID())).body);
    expect((await refusal(alice, joining)).body).toContain(joiningName);
  });

  it("is not named in refusing a hire's manager on approval, undo or a fill", async () => {
    // Given someone joining who managed planned hires, and no longer does
    const name = unique("Fictional Starter");
    const manager = await dated(name, { startDate: "2999-01-01" });
    const manages = (isManager: boolean) =>
      keepDatedDetails(
        test.connection,
        [{ personId: manager, isManager }],
        null,
      );
    const editor = await user(hireEditor);
    const planner = await user(generalApprover);
    const [drafted, undone, filled] = [
      await hireLinking(current),
      await hireLinking(current),
      await hireLinking(current),
    ];
    await manages(true);
    for (const id of [drafted, undone]) {
      await saved(alice, "PATCH", `/api/planned-hires/${id}`, {
        managerId: manager,
      });
    }
    await publish(alice);
    const cleared = await changeSetOf(
      editor,
      "PATCH",
      `/api/planned-hires/${undone}`,
      { managerId: null },
    );
    const [open] = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .where(eq(listItems.meaning, "open"))
      .limit(1);
    await saved(alice, "PATCH", `/api/planned-hires/${filled}`, {
      stateId: open?.id,
    });
    await publish(alice);
    await manages(false);

    // Then no refusal names them
    const refusals = [
      await send(planner, "POST", "/api/drafts/approval", {
        plannedHires: [drafted],
      }),
      await send(editor, "POST", `/api/undo/${cleared}`),
      await send(editor, "POST", `/api/planned-hires/${filled}/fill`, {
        by: "existing person",
        personId: current,
        managerId: manager,
      }),
    ];
    for (const refusal of refusals) {
      expect(refusal.body).toContain("Choose a manager from People.");
      expect(refusal.body).not.toContain(name);
    }
  });

  it("makes no clash unseen where publishing takes no hidden link away", async () => {
    // Given a person linked to someone who has left, whom a role without dates replaces, unpublished
    const editor = await user(["people:edit"]);
    const [id] = (await livePeople(1)) as [string];
    const url = `/api/people/${id}`;
    await saved(alice, "PATCH", url, linkedIn("people", "one", [left]));
    await publish(alice);
    await approved({ people: [id] });
    await saved(editor, "PATCH", url, linkedIn("people", "one", [current]));

    // When someone else replaces them too, approved first
    await saved(alice, "PATCH", url, linkedIn("people", "one", [other]));
    await publish(alice);
    await approved({ people: [id] });

    // Then the role is asked, and can keep its own
    const asked = await send(editor, "POST", "/api/unpublished/publish");
    expect(asked.statusCode, asked.body).toBe(409);
    expect((await keepingSide(editor, "mine")).statusCode).toBe(200);
    expect((await draftOf("person", id))?.fields).toMatchObject({
      [valueField(columns.people.one)]: { people: [current] },
    });
  });

  it("is kept when such a role publishes the removal of a feature linked to them since", async () => {
    const lead = await user("feature-lead");
    const { id, name } = await featureLinking("one", current);
    await saved(lead, "DELETE", `/api/features/${id}`);
    await saveFeature(
      approver,
      id,
      name,
      linkedIn("features", "one", [joining]),
    );
    await publish(approver);

    const response = await send(lead, "POST", "/api/unpublished/publish");
    expect(response.statusCode, response.body).toBe(200);
    expect((await draftOf("feature", id))?.action).toBe("changed");
  });

  it("holds a role's own link while a draft linking someone it can't see waits, naming nobody", async () => {
    // Given a role without dates linking someone to the person it sees, unpublished
    const editor = await user(["people:edit"]);
    const [id] = (await livePeople(1)) as [string];
    await saved(editor, "PATCH", `/api/people/${id}`, {
      linked: { [columns.people.one]: [current] },
    });

    // When someone else links them to the one joining, submitted first
    await saved(alice, "PATCH", `/api/people/${id}`, {
      linked: { [columns.people.one]: [joining] },
    });
    await publish(alice);
    const response = await send(editor, "POST", "/api/unpublished/publish");

    // Then the role's link stays private, held by a draft it isn't told the maker of
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ total: 0, left: 0, waiting: 1 });
    const listed = await send(editor, "GET", "/api/unpublished");
    expect(
      listed.json<{ changes: { heldBy?: { names: string[] } }[] }>().changes,
    ).toMatchObject([{ heldBy: { names: [] } }]);
    expect((await draftOf("person", id))?.fields).toMatchObject({
      [valueField(columns.people.one)]: { people: [joining] },
    });
    await send(editor, "POST", "/api/unpublished/discard");
  });
});
