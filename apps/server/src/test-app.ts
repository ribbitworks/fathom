// SPDX-License-Identifier: Apache-2.0

// A Fathom server for tests, against a migrated PostgreSQL database of its own offering two
// fictional positions, with helpers to sign in accounts, send requests as them, publishing each
// change unless asked not to, add live people, and approve lists' drafts. Used only by tests.

import {
  activities,
  allocations,
  changes,
  changeSets,
  createDatabase,
  createPool,
  type Database,
  drafts,
  features,
  listItems,
  lists,
  privateChanges,
  projects,
  rolePermissions,
  roles as roleTable,
  users,
} from "@fathom/db";
import type {
  BuiltInList,
  ChangeEntry,
  ChangeHistory,
  Meaning,
  Permission,
  PrivateConflicts,
  Role,
} from "@fathom/shared";
import {
  draftKey,
  monthOf,
  draftsAskedOf,
  permissionSchema,
  startingRoles,
  submittingAllButRejected,
  type Unpublished,
} from "@fathom/shared";
import {
  createTestCertificate,
  startTestDatabase,
  type TestCertificate,
  type TestDatabase,
} from "@fathom/test-utils";
import { and, asc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { actorFor } from "./access.ts";
import { type App, buildApp } from "./app.ts";
import { productionLimits } from "./config.ts";
import { createAccount } from "./data/accounts.ts";
import { type Auth, createAuth } from "./data/auth.ts";
import { createDataAccess } from "./data/index.ts";
import { findStartingRole, giveRole } from "./data/roles.ts";
import type { LogStream } from "./logging.ts";

// A fictional address for Fathom, and a session secret used only by tests.
export const publicUrl = "https://fathom.example.test";
const secret = "fictional-session-secret-for-tests-only-0123456789";
const password = "fictional password 1";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// A signed-in account the tests act as.
export interface TestUser {
  id: string;
  cookie: string;
}

// An identifier no record has.
export const missingRecord = "00000000-0000-4000-8000-000000000000";

let uniqueNames = 0;

// A role that sees people's General details, but not their Personal details, and edits
// allocations, for the tests of what such a reader sees.
export const generalReader: Permission[] = [
  "plan:view",
  "features:view",
  "allocations:edit",
  "people:view",
  "feature-teams:view",
];

// An Approver who sees people, Confidential data and the hiring plan, but not Personal data.
export const generalApprover: Permission[] = startingRoles[
  "project-manager"
].permissions.filter((permission) => permission !== "personal:view");

// A reader who sees Personal data but not Confidential data: an Engineering Manager without it.
export const personalReader: Permission[] = startingRoles[
  "engineering-manager"
].permissions.filter((permission) => permission !== "confidential:view");

// A name no other in the run has, so tests never collide on a name that must be unique.
export const unique = (prefix: string) => {
  uniqueNames += 1;
  return `${prefix} ${String(uniqueNames)}`;
};

// Who an allocation is to: a person or a planned hire.
export type Assignee = { personId: string } | { plannedHireId: string };

// Puts someone or a planned hire on a feature team from the month of a day, and takes them off it
// from the month of another day where given, by allocating them to a new in-progress feature of the
// team, straight into its tables.
export async function allocatedOnTeam(
  connection: Database,
  teamId: string,
  assignee: Assignee,
  {
    from,
    until,
    through = "feature",
  }: { from: string; until?: string; through?: "feature" | "activity" },
): Promise<void> {
  const work = {
    featureTeamId: teamId,
    statusId: await builtInChoice(
      connection,
      "feature-statuses",
      "in-progress",
    ),
  };
  const addActivity = async () => {
    // An activity belongs to a project or a release.
    const [project] = await connection
      .insert(projects)
      .values({ name: unique("Fictional Project") })
      .returning({ id: projects.id });
    return connection
      .insert(activities)
      .values({
        name: unique("Fictional Activity"),
        projectId: String(project?.id),
        ...work,
      })
      .returning({ id: activities.id });
  };
  const [made] =
    through === "feature"
      ? await connection
          .insert(features)
          .values({ name: unique("Fictional Feature"), ...work })
          .returning({ id: features.id })
      : await addActivity();
  await connection.insert(allocations).values({
    ...assignee,
    ...(through === "feature"
      ? { featureId: String(made?.id) }
      : { activityId: String(made?.id) }),
    months: {
      [monthOf(from)]: 100,
      ...(until === undefined ? {} : { [monthOf(until)]: null }),
    },
  });
}

// A body adding one record, as adding the plan's records takes a list of them.
export const addingOne = (record: object) => ({ records: [record] });

// Moves data to another class, as a classifier who sees every class.
export async function moveClass(
  app: TestApp,
  url: string,
  dataClass: string,
): Promise<void> {
  const classifier = await app.signedIn("engineering-director");
  const response = await app.request(classifier.cookie, "PUT", url, {
    dataClass,
  });
  expect(response.statusCode, response.body).toBe(200);
}

// A change set's entry in the change history, or undefined when the reader doesn't see it.
export async function changeEntry(
  app: TestApp,
  cookie: string,
  changeSetId: string | null,
): Promise<ChangeEntry | undefined> {
  const response = await app.request(cookie, "GET", "/api/changes");
  expect(response.statusCode).toBe(200);
  return response
    .json<ChangeHistory>()
    .entries.find((entry) => entry.id === changeSetId);
}

export const errorOf = (response: { json: () => unknown }) =>
  (response.json() as { error: string }).error;

export type InjectedResponse = Awaited<ReturnType<App["inject"]>>;

// The body of a response expected to have the status given.
export async function ok<T>(
  response: InjectedResponse,
  status = 200,
): Promise<T> {
  expect(response.statusCode, response.body).toBe(status);
  return Promise.resolve(response.json<T>());
}

// The positions every test app's Positions list offers, for the people and planned hires tests add.
export const testPosition = "00000000-0000-4000-8000-00000000f001";
export const otherTestPosition = "00000000-0000-4000-8000-00000000f002";

// A choice of a built-in list, of a meaning when one is named, for a record added straight to its
// table.
export async function builtInChoice(
  connection: Database,
  list: BuiltInList,
  meaning?: Meaning,
): Promise<string> {
  const [found] = await connection
    .select({ id: listItems.id })
    .from(listItems)
    .innerJoin(lists, eq(lists.id, listItems.listId))
    .where(
      and(
        eq(lists.builtIn, list),
        meaning === undefined ? undefined : eq(listItems.meaning, meaning),
      ),
    );
  return String(found?.id);
}

export interface User {
  id: string;
  cookie: string;
}

export interface TestApp {
  app: App;
  connection: Database;
  // Signs in a new account holding a starting role, or a role made for the test granting just these
  // permissions, and returns its identifier and session cookie.
  signedIn(
    role: Role | readonly Permission[],
  ): Promise<{ id: string; cookie: string }>;
  // Gives the account a role, made for the test, granting just these permissions, in place of the
  // role it held.
  holdOnly(userId: string, permissions: readonly Permission[]): Promise<void>;
  // Publishes the change straight after unless asked not to, or the app was started not to.
  request(
    cookie: string,
    method: Method,
    url: string,
    payload?: object,
    options?: { publish?: boolean },
  ): Promise<Awaited<ReturnType<App["inject"]>>>;
  // The changes recorded for a record, oldest first, with who made them.
  historyOf(id: string): Promise<
    {
      action: string;
      field: string;
      tier: string;
      oldValue: unknown;
      newValue: unknown;
      madeBy: string | null;
    }[]
  >;
  // Approves every draft of a list, a choice, a column, or an order, so the configuration set up for
  // a test is live, as a fictional Approver.
  approveLists(): Promise<void>;
  close(): Promise<void>;
}

// Sends requests as a user, or with a session cookie, to the test app the function gives, as tests
// start their app only once their helpers are made.
export const sender =
  (app: () => TestApp) =>
  (
    as: Pick<User, "cookie"> | string,
    method: Method,
    url: string,
    payload?: object,
    options?: { publish?: boolean },
  ) =>
    app().request(
      typeof as === "string" ? as : as.cookie,
      method,
      url,
      payload,
      options,
    );

// A fictional person who started in 2020, added with the editor's cookie and approved as given, so
// they are live, unless the details say otherwise.
export async function approvedPerson(
  test: TestApp,
  editor: string,
  approved: (id: string) => Promise<void>,
  details: object = {},
): Promise<string> {
  const { ids } = await ok<{ ids: string[] }>(
    await test.request(editor, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId: unique("FP"),
          positionId: testPosition,
          startDate: "2020-01-01",
          ...details,
        },
      ],
    }),
    201,
  );
  const id = String(ids[0]);
  await approved(id);
  return id;
}

const deciders = new WeakMap<object, Promise<{ id: string; cookie: string }>>();

interface RecordRef {
  type: string;
  id: string;
}

// Rejects published drafts where they stand, seen by everyone, as when none of their makers can have
// them back: the makers are deactivated while an account holding every permission rejects them, then
// made active again, so may Resubmit them.
export async function rejectedInPlace(
  test: Pick<TestApp, "connection" | "signedIn" | "request">,
  record: RecordRef | readonly RecordRef[],
  reason: string,
): Promise<void> {
  const records = "type" in record ? [record] : record;
  const decider = deciders.get(test) ?? test.signedIn(permissionSchema.options);
  deciders.set(test, decider);
  const { id: deciderId, cookie } = await decider;
  const makers = (
    await test.connection
      .selectDistinct({ id: changeSets.madeBy })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .innerJoin(users, eq(users.id, changeSets.madeBy))
      .where(
        and(
          or(
            ...records.map(({ type, id }) =>
              and(eq(changes.recordType, type), eq(changes.recordId, id)),
            ),
          ),
          eq(changes.draft, true),
          isNull(users.deactivatedAt),
        ),
      )
  ).flatMap(({ id }) => (id === null || id === deciderId ? [] : [id]));
  const active = async (deactivatedAt: Date | null) => {
    if (makers.length === 0) return;
    await test.connection
      .update(users)
      .set({ deactivatedAt })
      .where(inArray(users.id, makers));
  };
  await active(new Date());
  try {
    const response = await test.request(
      cookie,
      "POST",
      "/api/drafts/rejection",
      {
        ...draftsAskedOf(records.map(({ type, id }) => draftKey(type, id))),
        reason,
      },
      { publish: false },
    );
    expect(response.statusCode, response.body).toBe(200);
  } finally {
    await active(null);
  }
}

const conflict = 409;
const firstServerError = 500;
const errorLevel = 50;

export interface LoggedErrors {
  logStream: LogStream;
  errorsSince: (count: number) => string[];
  errorCount: () => number;
}

function levelOf(line: string): number | undefined {
  try {
    return (JSON.parse(line) as { level?: number }).level;
  } catch {
    return undefined;
  }
}

// The test's log stream, keeping the errors the server logs too, so a test failed by a server
// error can say what the error was.
export function keepingErrors(logStream: LogStream): LoggedErrors {
  const errors: string[] = [];
  return {
    logStream: {
      write(line) {
        if ((levelOf(line) ?? 0) >= errorLevel) errors.push(line.trim());
        logStream.write(line);
      },
    },
    errorsSince: (count) => errors.slice(count),
    errorCount: () => errors.length,
  };
}

// Publishes the user's unpublished changes after a change they send, as they would, so tests of
// published drafts need not; users who make no drafts are refused, which changes nothing. A change
// a rejection gave back waits for a test to submit it, as its maker would choose to. A publish
// refused for a clash or a rule, or failed by the server, fails the test at the change that led to
// it, since the change would stay private.
export async function publishingAfter(
  app: App,
  connection: Database,
  headers: { cookie: string; origin: string },
  method: Method,
  url: string,
  logged: Pick<LoggedErrors, "errorsSince" | "errorCount">,
): Promise<void> {
  if (method === "GET" || url.startsWith("/api/unpublished")) return;
  const errorsBefore = logged.errorCount();
  // The changes are listed only once some rejection has given one back.
  const givenBack =
    (await connection.$count(
      privateChanges,
      isNotNull(privateChanges.reason),
    )) > 0;
  const listed = givenBack
    ? await app.inject({ method: "GET", url: "/api/unpublished", headers })
    : undefined;
  const published = await app.inject({
    method: "POST",
    url: "/api/unpublished/publish",
    headers,
    payload: submittingAllButRejected(
      listed?.statusCode === 200 ? listed.json<Unpublished>().changes : [],
    ),
  });
  if (published.statusCode === conflict) {
    throw new Error(
      `Publishing after ${method} ${url} was refused: ${published.body}`,
    );
  }
  if (published.statusCode >= firstServerError) {
    throw new Error(
      [
        `Publishing after ${method} ${url} failed: ${published.body}`,
        "Errors the server logged meanwhile:",
        ...logged.errorsSince(errorsBefore),
      ].join("\n"),
    );
  }
}

export async function startTestApp({
  publishEachChange = true,
  logStream = { write: () => undefined },
  discussionPage,
}: {
  publishEachChange?: boolean;
  logStream?: LogStream;
  discussionPage?: number;
} = {}): Promise<TestApp> {
  const certificate: TestCertificate = createTestCertificate();
  const database: TestDatabase = await startTestDatabase();
  const pool = createPool(database.app, () => undefined);
  const connection = createDatabase(pool);
  const [positions] = await connection
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.builtIn, "positions"));
  await connection.insert(listItems).values([
    {
      id: testPosition,
      listId: String(positions?.id),
      label: "Fictional Engineer",
      position: 1,
    },
    {
      id: otherTestPosition,
      listId: String(positions?.id),
      label: "Fictional Lead",
      position: 2,
    },
  ]);
  const auth: Auth = createAuth(connection, { publicUrl, secret });
  const data = createDataAccess(connection, { discussionPage });
  const logged = keepingErrors(logStream);
  const app = await buildApp({
    data,
    database: connection,
    auth: { publicUrl, secret },
    tls: certificate,
    logStream: logged.logStream,
    // Many sign-ins from one address; sign-in limits are tested elsewhere.
    limits: { ...productionLimits, requestsPerMinute: 10_000 },
  });
  let accountCount = 0;
  let approverId: string | undefined;

  async function holdOnly(
    userId: string,
    permissions: readonly Permission[],
  ): Promise<void> {
    const [role] = await connection
      .insert(roleTable)
      .values({ name: `Fictional Test Role ${randomUUID()}` })
      .returning({ id: roleTable.id });
    const roleId = String(role?.id);
    if (permissions.length > 0) {
      await connection
        .insert(rolePermissions)
        .values(permissions.map((permission) => ({ roleId, permission })));
    }
    await giveRole(connection, userId, roleId);
  }

  return {
    app,
    connection,
    holdOnly,
    async signedIn(role) {
      accountCount += 1;
      const email = `person${String(accountCount)}@example.test`;
      const id = await createAccount(auth, connection, {
        name: `Fictional User ${String(accountCount)}`,
        email,
        password,
        roleId: await findStartingRole(
          connection,
          typeof role === "string" ? role : "team-member",
        ),
      });
      if (typeof role !== "string") await holdOnly(id, role);
      // Each from a fictional address of its own, so sign-in limits never interfere.
      const response = await app.inject({
        method: "POST",
        url: "/api/auth/sign-in/email",
        remoteAddress: `192.0.2.${String(accountCount % 250)}`,
        headers: { origin: publicUrl },
        payload: { email, password },
      });
      const cookie = [response.headers["set-cookie"]]
        .flat()
        .find((value) => value?.includes("session_token="));
      return { id, cookie: cookie?.split(";")[0] ?? "" };
    },
    async request(cookie, method, url, payload, options) {
      const headers = { cookie, origin: publicUrl };
      const response = await app.inject({
        method,
        url,
        headers,
        ...(payload === undefined ? {} : { payload }),
      });
      if (options?.publish ?? publishEachChange) {
        await publishingAfter(app, connection, headers, method, url, logged);
      }
      return response;
    },
    historyOf(id) {
      return connection
        .select({
          action: changes.action,
          field: changes.field,
          tier: changes.tier,
          oldValue: changes.oldValue,
          newValue: changes.newValue,
          madeBy: changeSets.madeBy,
        })
        .from(changes)
        .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
        .where(eq(changes.recordId, id))
        .orderBy(asc(changes.id));
    },
    async approveLists() {
      approverId ??= await createAccount(auth, connection, {
        name: "Fictional Approver of Lists",
        email: "list.approver@example.test",
        password,
        roleId: await findStartingRole(connection, "engineering-director"),
      });
      const waiting = await connection
        .select({ recordType: drafts.recordType, recordId: drafts.recordId })
        .from(drafts)
        .where(
          inArray(drafts.recordType, [
            "list",
            "list-item",
            "choice-order",
            "field",
          ]),
        );
      if (waiting.length === 0) return;
      const of = (recordType: string) =>
        waiting
          .filter((draft) => draft.recordType === recordType)
          .map(({ recordId }) => recordId);
      await data.drafts.approve(
        actorFor(
          { id: approverId, name: "Fictional Approver of Lists", email: "" },
          "engineering-director",
        ),
        {
          people: [],
          lists: of("list"),
          choices: of("list-item"),
          orders: of("choice-order"),
          columns: of("field"),
        },
      );
    },
    async close() {
      await app.close();
      await pool.end();
      await database.remove();
      certificate.remove();
    },
  };
}

// Publishes after being asked which side to keep, keeping one side of every clash asked about, as
// the user was shown it.
export async function publishKeeping<
  Answer extends { statusCode: number; body: string },
>(
  publish: (body?: object) => Promise<Answer>,
  keep: "mine" | "theirs",
): Promise<Answer> {
  const asked = await publish();
  expect(asked.statusCode, asked.body).toBe(409);
  return publish({
    resolutions: (JSON.parse(asked.body) as PrivateConflicts).conflicts.map(
      ({ recordType, recordId, field, token }) => ({
        recordType,
        recordId,
        ...(field === undefined ? {} : { field }),
        keep,
        token,
      }),
    ),
  });
}
