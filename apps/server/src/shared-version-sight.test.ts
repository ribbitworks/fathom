// SPDX-License-Identifier: Apache-2.0

// Access control tests that the submitted draft beneath a reader's own private change tells them what
// it tells someone in the same role with no change of their own, and nothing more.

import { accessHistory, fields } from "@fathom/db";
import type {
  Hires,
  OrgChart,
  Permission,
  Person,
  PersonDraft,
  ProjectPlan,
  Timeline,
} from "@fathom/shared";
import { and, eq, like } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  generalApprover,
  otherTestPosition,
  personalReader,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  alice,
  approver,
  closeUnpublishedTests,
  decide,
  livePeople,
  personalColumn,
  publish,
  saved,
  send,
  startUnpublishedTests,
  test,
  type User,
  user,
} from "./test-unpublished.ts";

const later = "2990-01-01";

// The roles read as: one that sees neither dates nor Personal details, one that sees those but no
// plan for a later day, and one that sees everything.
const editing: Permission[] = [
  "people:edit",
  "people:approve",
  "plan:edit",
  "features:edit",
  "features:approve",
  "hiring-plan:edit",
  "hiring-plan:approve",
];
const roles = {
  "no start and end dates": [
    ...generalApprover,
    ...editing,
    "confidential:edit",
  ],
  "no planned changes": [...personalReader, ...editing, "personal:edit"],
  everything: [
    ...personalReader,
    ...editing,
    "personal:edit",
    "confidential:edit",
  ],
} satisfies Record<string, Permission[]>;
type RoleName = keyof typeof roles;
const roleNames = Object.keys(roles) as RoleName[];

const readers = new Map<RoleName, { colleague: User; own: User }>();
const contact = { people: randomUUID(), features: randomUUID() };
let joining: string;
let current: string;
let manager: string;
let alsoManager: string;
let personal: { id: string; choice: string };

beforeAll(async () => {
  await startUnpublishedTests();
  for (const name of roleNames) {
    // The name is one of the roles' own.
    // eslint-disable-next-line security/detect-object-injection
    const permissions = [...new Set(roles[name])];
    readers.set(name, {
      colleague: await user(permissions),
      own: await user(permissions),
    });
  }
  for (const [tableName, id] of Object.entries(contact)) {
    await test.connection.insert(fields).values({
      id,
      tableName,
      name: unique("Fictional Contact"),
      type: "record",
      linkedTable: "people",
      visibility: "general",
    });
  }
  [current, manager, alsoManager] = (await livePeople(3)) as [
    string,
    string,
    string,
  ];
  const { column, choice } = await personalColumn();
  personal = { id: column.id, choice: choice.id };
  const { ids } = await saved<{ ids: string[] }>(alice, "POST", "/api/people", {
    people: [
      {
        preferredName: unique("Fictional Starter"),
        employeeId: unique("E"),
        positionId: testPosition,
        startDate: "2999-01-01",
        isManager: true,
      },
    ],
  });
  joining = String(ids[0]);
  for (const id of [manager, alsoManager]) {
    await saved(alice, "PATCH", `/api/people/${id}`, { isManager: true });
  }
  await publish(alice);
  await decided({ people: [joining, manager, alsoManager] });
});

afterAll(closeUnpublishedTests);

async function decided(body: object): Promise<void> {
  const response = await decide("approval", body);
  expect(response.statusCode, response.body).toBe(200);
}

interface Read {
  values: Record<string, unknown>;
  draft: PersonDraft | undefined;
}

interface Kind {
  maker: () => User;
  added: () => Promise<string>;
  change: (who: User, id: string, body: object) => Promise<unknown>;
  read: (who: User, id: string) => Promise<Read>;
}

// A row's values named as its draft names them.
const personValues = (person: Person): Record<string, unknown> => ({
  ...person,
  managerId: person.manager?.id ?? null,
  comingManagerId: person.comingManager?.id ?? null,
});

const plan = async (who: User) =>
  (await send(who, "GET", "/api/projects")).json<ProjectPlan>();

const planKind = (table: "features" | "projects", type: string): Kind => ({
  maker: () => approver,
  added: async () => {
    const name = unique("Fictional Work");
    await saved(approver, "POST", `/api/${table}`, { records: [{ name }] });
    await publish(approver);
    // The table is one of the two named above.
    // eslint-disable-next-line security/detect-object-injection
    const found = (await plan(approver))[table].find(
      (one) => one.name === name,
    );
    await decided({ records: [{ type, id: found?.id }] });
    return String(found?.id);
  },
  change: (who, id, body) =>
    saved(who, "PUT", `/api/${table}/${id}`, {
      name: unique("Fictional Renamed"),
      ...body,
    }),
  read: async (who, id) => {
    // eslint-disable-next-line security/detect-object-injection
    const record = (await plan(who))[table].find((one) => one.id === id);
    return {
      values: { ...record },
      draft: record?.draft as unknown as PersonDraft | undefined,
    };
  },
});

const rowOf = async (who: User, id: string, on?: string): Promise<Read> => {
  const response = await send(
    who,
    "GET",
    on === undefined ? "/api/people" : `/api/people?on=${on}`,
  );
  expect(response.statusCode, response.body).toBe(200);
  const person = response
    .json<{ people: Person[] }>()
    .people.find((one) => one.id === id);
  return {
    values: person === undefined ? {} : personValues(person),
    draft: person?.draft,
  };
};

const kinds = {
  person: {
    maker: () => alice,
    added: async () => String((await livePeople(1))[0]),
    change: (who, id, body) => saved(who, "PATCH", `/api/people/${id}`, body),
    read: rowOf,
  },
  "planned hire": {
    maker: () => alice,
    added: async () => {
      const { ids } = await saved<{ ids: string[] }>(
        alice,
        "POST",
        "/api/planned-hires",
        { hires: [{ positionId: testPosition, targetDate: "2990-03-15" }] },
      );
      await publish(alice);
      await decided({ plannedHires: ids });
      return String(ids[0]);
    },
    change: (who, id, body) =>
      saved(who, "PATCH", `/api/planned-hires/${id}`, body),
    read: async (who, id) => {
      const { hires } = (
        await send(who, "GET", "/api/planned-hires")
      ).json<Hires>();
      const hire = hires.find((one) => one.id === id);
      // The People table sends the same draft, named as a person's is.
      const row = await rowOf(who, id);
      expect(row.draft?.shared?.changed.length).toBe(
        hire?.draft?.shared?.changed.length,
      );
      return row;
    },
  },
  feature: planKind("features", "feature"),
  project: planKind("projects", "project"),
} satisfies Record<string, Kind>;

const linking = (table: keyof typeof contact) => () => ({
  // The table is one of the two added above.
  // eslint-disable-next-line security/detect-object-injection
  linked: { [contact[table]]: [joining] },
});

// Each part of a submitted draft some role doesn't see, with a change that role does, and the
// reader's own change over both.
const cases: [
  what: string,
  kind: keyof typeof kinds,
  hiding: () => object,
  seen: () => object,
  own: () => object,
][] = [
  [
    "a manager from a later day",
    "person",
    () => ({ managerId: manager, managerFrom: later }),
    () => ({ preferredName: unique("Fictional Submitted") }),
    () => ({ employeeId: unique("E") }),
  ],
  [
    "a Position from a later day",
    "person",
    () => ({ positionId: otherTestPosition, positionFrom: later }),
    () => ({ preferredName: unique("Fictional Submitted") }),
    () => ({ employeeId: unique("E") }),
  ],
  [
    "Has reports from a later day",
    "person",
    () => ({ isManager: true, isManagerFrom: later }),
    () => ({ preferredName: unique("Fictional Submitted") }),
    () => ({ employeeId: unique("E") }),
  ],
  [
    "a Personal column's value",
    "person",
    () => ({ values: { [personal.id]: [personal.choice] } }),
    () => ({ preferredName: unique("Fictional Submitted") }),
    () => ({ employeeId: unique("E") }),
  ],
  [
    "a link to someone yet to start",
    "person",
    linking("people"),
    () => ({ preferredName: unique("Fictional Submitted") }),
    () => ({ linked: { [contact.people]: [current] } }),
  ],
  [
    "a link to someone yet to start",
    "planned hire",
    linking("people"),
    () => ({ name: unique("Fictional Submitted") }),
    () => ({ targetDate: "2990-05-15" }),
  ],
  [
    "a link to someone yet to start",
    "feature",
    linking("features"),
    () => ({ name: unique("Fictional Submitted") }),
    () => ({ linked: { [contact.features]: [current] } }),
  ],
  [
    "an owner yet to start",
    "project",
    () => ({ ownerId: joining }),
    () => ({ name: unique("Fictional Submitted") }),
    () => ({ ownerId: current }),
  ],
];

// The hiring plan is Confidential.
const rolesOf = (kind: keyof typeof kinds) =>
  roleNames.filter(
    (role) => kind !== "planned hire" || role !== "no planned changes",
  );

// What a draft sends of who made it and where it stands.
const standingOf = (
  draft: PersonDraft | NonNullable<PersonDraft["shared"]> | undefined,
) => ({
  action: draft?.action,
  state: draft?.state,
  madeBy: draft?.madeBy,
  madeAs: draft?.madeAs,
  madeAt: draft?.madeAt,
  editors: draft?.editors,
});

// Expects the submitted draft beneath a reader's own change to tell them what it tells a colleague in
// the same role, who has no change of their own.
function expectToldAsAlone(
  alone: Read,
  draft: PersonDraft | undefined,
  reader: User,
): void {
  if (alone.draft === undefined) {
    expect(draft).not.toHaveProperty("shared");
    expect(draft?.editors).toEqual([reader.name]);
    return;
  }
  const { changed, changedBy } = alone.draft;
  expect(standingOf(draft?.shared)).toEqual(standingOf(alone.draft));
  const told = new Map(Object.entries(draft?.shared?.fields ?? {}));
  const shown = new Map(Object.entries(alone.values));
  const makers = new Map(Object.entries(draft?.shared?.changedBy ?? {}));
  for (const field of changed) {
    expect(draft?.shared?.changed).toContain(field);
    expect([field, makers.get(field)]).toEqual([
      field,
      new Map(Object.entries(changedBy ?? {})).get(field),
    ]);
    if (shown.has(field)) {
      expect([field, told.get(field)]).toEqual([field, shown.get(field)]);
    }
  }
  // A field the reader's own change alone makes names nobody the colleague isn't told of.
  const named = new Set([null, ...Object.values(changedBy ?? {})]);
  for (const field of draft?.shared?.changed ?? []) {
    if (!changed.includes(field)) {
      expect(named).toContain(makers.get(field) ?? null);
    }
  }
}

// A person on the Org chart, live and drafted, and their timeline.
const elsewhere = async (who: User, id: string) => {
  const chart = await send(who, "GET", "/api/org-chart");
  const timeline = await send(who, "GET", `/api/people/${id}/timeline`);
  expect([chart.statusCode, timeline.statusCode]).toEqual([200, 200]);
  const { people, drafted } = chart.json<OrgChart>();
  return {
    chart: people.find((one) => one.id === id),
    drafted: drafted.find((one) => one.id === id),
    timeline: timeline.json<Timeline>(),
  };
};

const noDates = () =>
  readers.get("no start and end dates") as { colleague: User; own: User };
const noPlans = () =>
  readers.get("no planned changes") as { colleague: User; own: User };

describe("a reader's own change over a submitted draft they aren't told all of", () => {
  it.each([
    [
      "Position",
      () => ({ positionId: otherTestPosition }),
      () => ({ positionId: otherTestPosition, positionFrom: later }),
      "positionId",
    ],
    [
      "manager",
      () => ({ managerId: manager }),
      () => ({ managerId: alsoManager, managerFrom: later }),
      "managerId",
    ],
    [
      "Has reports",
      () => ({ isManager: true }),
      () => ({ isManager: true, isManagerFrom: later }),
      "isManager",
    ],
  ])(
    "keeps their own %s when another is submitted from a later day",
    async (_detail, mine, theirs, field) => {
      // Given the change of a role not told of plans for a later day, unpublished
      const { own } = noPlans();
      const id = await kinds.person.added();
      await kinds.person.change(own, id, mine());
      const before = await kinds.person.read(own, id);
      expect(before.draft?.changed).toContain(field);
      const beforeElsewhere = await elsewhere(own, id);
      expect(JSON.stringify(beforeElsewhere.timeline)).toContain('"draft"');

      // When someone submits a change of the same detail from a later day
      await kinds.person.change(alice, id, theirs());
      await publish(alice);

      // Then the role reads its own change as it did, on the Org chart and their timeline too
      expect(await kinds.person.read(own, id)).toEqual(before);
      expect(await elsewhere(own, id)).toEqual(beforeElsewhere);
      await send(own, "POST", "/api/unpublished/discard");
    },
  );

  // Today, a day before the submitted changes start, the last before, and the day they start.
  const days = [undefined, "2989-01-01", "2989-12-31", later];

  it.each<[own: string, change: (who: User, id: string) => Promise<unknown>]>([
    [
      "another detail",
      (who, id) => kinds.person.change(who, id, { employeeId: unique("E") }),
    ],
    [
      "a Position from a day before",
      (who, id) =>
        kinds.person.change(who, id, {
          positionId: otherTestPosition,
          positionFrom: "2989-06-01",
        }),
    ],
    [
      "a Position from the same day",
      (who, id) =>
        kinds.person.change(who, id, {
          positionId: otherTestPosition,
          positionFrom: later,
        }),
    ],
    [
      "a manager from today",
      (who, id) => kinds.person.change(who, id, { managerId: alsoManager }),
    ],
    ["a removal", (who, id) => saved(who, "DELETE", `/api/people/${id}`)],
  ])(
    "over a manager submitted from a later day, with %s, reads it on each day as it is alone",
    async (_own, change) => {
      // Given a manager submitted from a later day, and a reader who sees it
      const { colleague, own } = readers.get("everything") as {
        colleague: User;
        own: User;
      };
      const id = await kinds.person.added();
      await kinds.person.change(alice, id, {
        managerId: manager,
        managerFrom: later,
      });
      await publish(alice);

      // When the reader makes their own change, privately
      await change(own, id);

      // Then each day reads the submitted draft beneath it as a colleague reads it
      for (const day of days) {
        const alone = await rowOf(colleague, id, day);
        expect(alone.draft?.changed).toContain(
          day === later ? "managerId" : "nextChange",
        );
        const { draft } = await rowOf(own, id, day);
        expectToldAsAlone(alone, draft, own);
        expect(draft).not.toHaveProperty("takesBack");
      }
      await send(own, "POST", "/api/unpublished/discard");
    },
  );

  it("keeps the reason it was rejected, whatever others submit since", async () => {
    // Given a reader's change, rejected back to them
    const { own } = noDates();
    const id = await kinds.person.added();
    await kinds.person.change(own, id, { employeeId: unique("E") });
    await publish(own);
    const reason = "Fictional reason";
    const response = await decide("rejection", { people: [id], reason });
    expect(response.statusCode, response.body).toBe(200);
    const reasonShown = async () =>
      (await kinds.person.read(own, id)).draft?.reason;
    expect(await reasonShown()).toBe(reason);

    // When someone else submits a link to someone the reader doesn't see
    await kinds.person.change(alice, id, linking("people")());
    await publish(alice);

    // Then the reason is still theirs to read
    expect(await reasonShown()).toBe(reason);
    await send(own, "POST", "/api/unpublished/discard");
  });

  it("names no planned hire's submitted manager who is yet to start", async () => {
    const { own } = noDates();
    const id = await kinds["planned hire"].added();
    await kinds["planned hire"].change(alice, id, { managerId: joining });
    await publish(alice);
    await kinds["planned hire"].change(own, id, { name: "Fictional Mine" });

    const { draft } = await kinds["planned hire"].read(own, id);
    expect(JSON.stringify(draft)).not.toContain(joining);
    await send(own, "POST", "/api/unpublished/discard");
  });
});

describe("a save over a plan only the submitted draft beneath it holds", () => {
  it.each([
    [
      "manager",
      () => ({ managerId: manager, managerFrom: later }),
      () => ({ managerId: alsoManager }),
      "comingFrom",
      "reorganizations-viewed",
    ],
    [
      "Position",
      () => ({ positionId: otherTestPosition, positionFrom: later }),
      () => ({ positionId: otherTestPosition }),
      "comingPositionFrom",
      "planned-values-viewed",
    ],
  ])(
    "records the view of a later %s, and no other",
    async (_plan, theirs, mine, day, view) => {
      // Given a plan submitted for a later day, and someone new in a role that sees it
      const id = await kinds.person.added();
      await kinds.person.change(alice, id, theirs());
      await publish(alice);
      const own = await user([...new Set(roles["no start and end dates"])]);

      // When they make their own change of the same detail, answered with that person's row alone
      const { rows } = await saved<{ rows: Record<string, Person[]> }>(
        own,
        "PATCH",
        `/api/people/${id}`,
        mine(),
      );

      // Then only the submitted draft in the answer holds the plan
      const answered = Object.values(rows)
        .flat()
        .find((one) => one.id === id);
      expect(answered).not.toHaveProperty(day);
      expect(answered?.draft?.live).not.toHaveProperty(day, later);
      expect(answered?.draft?.shared?.fields).toHaveProperty(day, later);

      // And the access history records that they viewed it
      const recorded = await test.connection
        .select({ action: accessHistory.action })
        .from(accessHistory)
        .where(
          and(
            eq(accessHistory.actorId, own.id),
            like(accessHistory.action, "%-viewed"),
          ),
        );
      expect(recorded).toEqual([{ action: view }]);
      await send(own, "POST", "/api/unpublished/discard");
    },
  );
});

describe.each(cases)("%s in a %s's submitted draft", (...each) => {
  const [, kindName, hiding, seen, own] = each;
  // The name is one of the kinds' own.
  // eslint-disable-next-line security/detect-object-injection
  const kind: Kind = kinds[kindName];

  it.each(
    rolesOf(kindName).flatMap((role) => [
      [role, "alone", () => ({})] as const,
      [role, "with more", seen] as const,
    ]),
  )(
    "is told beneath their own change as it is alone to a role that sees %s, %s",
    async (role, _more, more) => {
      const { colleague, own: reader } = readers.get(role) as {
        colleague: User;
        own: User;
      };
      const id = await kind.added();
      await kind.change(kind.maker(), id, { ...hiding(), ...more() });
      await publish(kind.maker());
      await kind.change(reader, id, own());

      const alone = await kind.read(colleague, id);
      const { draft } = await kind.read(reader, id);
      expect(draft?.unpublished).toBe(true);
      expect(draft?.holdsUnseen).toBe(alone.draft?.holdsUnseen);
      expectToldAsAlone(alone, draft, reader);
      await send(reader, "POST", "/api/unpublished/discard");
    },
  );
});
