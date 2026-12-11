// SPDX-License-Identifier: Apache-2.0

// Tests of the plan's activities against a real PostgreSQL server.

import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { databaseCodes } from "./errors.ts";
import {
  addPlannedHire,
  addPosition,
  addStreams,
  anyStatus,
  errorCodeOf,
  firstId,
  notNullViolation,
  withClient,
} from "./test-clients.ts";

let database: TestDatabase;

beforeAll(async () => {
  database = await startTestDatabase();
  await withClient(database.app, addPosition);
});

afterAll(async () => {
  await database.remove();
});

describe("activities", () => {
  const { uniqueViolation, checkViolation, restrictViolation } = databaseCodes;
  const prefix = "Fictional Activity Test";

  afterEach(async () => {
    await withClient(database.app, async (client) => {
      await client.query(
        `DELETE FROM allocations WHERE person_id IN (SELECT id FROM people WHERE preferred_name LIKE '${prefix}%')`,
      );
      await client.query(
        `DELETE FROM allocations WHERE planned_hire_id IN (SELECT id FROM planned_hires WHERE requisition LIKE '${prefix}%')`,
      );
      await client.query(
        `DELETE FROM people WHERE preferred_name LIKE '${prefix}%'`,
      );
      await client.query(
        `DELETE FROM planned_hires WHERE requisition LIKE '${prefix}%'`,
      );
      await client.query(`DELETE FROM activities WHERE name LIKE '${prefix}%'`);
      await client.query(`DELETE FROM fields WHERE name LIKE '${prefix}%'`);
      await client.query(
        `DELETE FROM feature_teams WHERE name LIKE '${prefix}%'`,
      );
      await client.query(`DELETE FROM features WHERE name LIKE '${prefix}%'`);
      await client.query(`DELETE FROM projects WHERE name LIKE '${prefix}%'`);
      await client.query(`DELETE FROM releases WHERE name LIKE '${prefix}%'`);
      await client.query(
        `DELETE FROM release_streams WHERE name LIKE '${prefix}%'`,
      );
    });
  });

  const addProject = (client: Client, name = `${prefix} Project`) =>
    firstId(client, "INSERT INTO projects (name) VALUES ($1) RETURNING id", [
      name,
    ]);

  const addRelease = async (client: Client) => {
    const [stream] = await addStreams(client, `${prefix} Stream`);
    return firstId(
      client,
      "INSERT INTO releases (stream_id, name, first_cycle, last_cycle) VALUES ($1, $2, '2027-01-04', '2027-01-04') RETURNING id",
      [stream, `${prefix} Release`],
    );
  };

  const addActivity = (
    client: Client,
    owner: { projectId?: string | null; releaseId?: string | null },
    values: Readonly<Record<string, unknown>> = {},
  ) =>
    firstId(
      client,
      `INSERT INTO activities (project_id, release_id, name, status_id, description, note, estimate_hours, needed_by, feature_team_id, start_month) VALUES ($1, $2, $3, ${anyStatus}, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        owner.projectId ?? null,
        owner.releaseId ?? null,
        values.name ?? `${prefix} One`,
        values.description ?? null,
        values.note ?? null,
        values.estimateHours ?? null,
        values.neededBy ?? null,
        values.featureTeamId ?? null,
        values.startMonth ?? null,
      ],
    );

  const addPerson = (client: Client) =>
    firstId(
      client,
      `INSERT INTO people (preferred_name, employee_id) VALUES ($1, $2) RETURNING id`,
      [`${prefix} Person`, `${prefix}-1`],
    );

  const addFeature = (client: Client) =>
    firstId(
      client,
      `INSERT INTO features (status_id, name) VALUES (${anyStatus}, $1) RETURNING id`,
      [`${prefix} Feature`],
    );

  const allocate = (
    client: Client,
    personId: string,
    work: { featureId?: string | null; activityId?: string | null },
  ) =>
    client.query(
      "INSERT INTO allocations (person_id, feature_id, activity_id, months) VALUES ($1, $2, $3, '{}')",
      [personId, work.featureId ?? null, work.activityId ?? null],
    );

  it("lets an activity belong to a project or to a release", async () => {
    await withClient(database.app, async (client) => {
      await addActivity(client, { projectId: await addProject(client) });
      await addActivity(client, { releaseId: await addRelease(client) });
      const added = await client.query(
        `SELECT count(*)::int AS count FROM activities WHERE name LIKE '${prefix}%'`,
      );
      expect(added.rows).toEqual([{ count: 2 }]);
    });
  });

  it("refuses an activity of both a project and a release, or of neither", async () => {
    await withClient(database.app, async (client) => {
      const projectId = await addProject(client);
      const releaseId = await addRelease(client);
      expect(
        await errorCodeOf(addActivity(client, { projectId, releaseId })),
      ).toBe(checkViolation);
      expect(await errorCodeOf(addActivity(client, {}))).toBe(checkViolation);
    });
  });

  it("keeps an activity's name unique within its project, ignoring letter case", async () => {
    await withClient(database.app, async (client) => {
      const projectId = await addProject(client);
      await addActivity(client, { projectId });
      expect(
        await errorCodeOf(
          addActivity(client, { projectId }, { name: `${prefix} ONE` }),
        ),
      ).toBe(uniqueViolation);
    });
  });

  it("keeps an activity's name unique within its release, ignoring letter case", async () => {
    await withClient(database.app, async (client) => {
      const releaseId = await addRelease(client);
      await addActivity(client, { releaseId });
      expect(
        await errorCodeOf(
          addActivity(client, { releaseId }, { name: `${prefix} one` }),
        ),
      ).toBe(uniqueViolation);
    });
  });

  it("lets another project or a release have an activity of the same name", async () => {
    await withClient(database.app, async (client) => {
      await addActivity(client, { projectId: await addProject(client) });
      await addActivity(client, {
        projectId: await addProject(client, `${prefix} Project Two`),
      });
      await addActivity(client, { releaseId: await addRelease(client) });
      const added = await client.query(
        `SELECT count(*)::int AS count FROM activities WHERE name = '${prefix} One'`,
      );
      expect(added.rows).toEqual([{ count: 3 }]);
    });
  });

  it.each([
    ["an empty note", { note: "" }],
    ["an empty description", { description: "" }],
    ["a negative estimate", { estimateHours: "-1" }],
    ["an estimate that is not a number", { estimateHours: "NaN" }],
    ["a Needed by that isn't a month", { neededBy: "2027-13" }],
    ["a Start that isn't a month", { startMonth: "2027-04-01" }],
  ])("refuses %s", async (_case, values) => {
    await withClient(database.app, async (client) => {
      const projectId = await addProject(client);
      expect(
        await errorCodeOf(addActivity(client, { projectId }, values)),
      ).toBe(checkViolation);
    });
  });

  it("gives each activity a key of its own kind", async () => {
    await withClient(database.app, async (client) => {
      const id = await addActivity(client, {
        projectId: await addProject(client),
      });
      const keys = await client.query(
        "SELECT kind FROM record_keys WHERE record_id = $1",
        [id],
      );
      expect(keys.rows).toEqual([{ kind: "activity" }]);
    });
  });

  it("numbers an activity drafted to be added", async () => {
    await withClient(database.app, async (client) => {
      const id = randomUUID();
      await client.query(
        "INSERT INTO drafts (record_type, record_id, action) VALUES ('activity', $1, 'created')",
        [id],
      );
      const keys = await client.query(
        "SELECT kind FROM record_keys WHERE record_id = $1",
        [id],
      );
      await client.query("DELETE FROM drafts WHERE record_id = $1", [id]);
      expect(keys.rows).toEqual([{ kind: "activity" }]);
    });
  });

  it("refuses an activity with no status", async () => {
    await withClient(database.app, async (client) => {
      const projectId = await addProject(client);
      expect(
        await errorCodeOf(
          client.query(
            "INSERT INTO activities (project_id, name) VALUES ($1, $2)",
            [projectId, `${prefix} One`],
          ),
        ),
      ).toBe(notNullViolation);
    });
  });

  it("keeps a status or feature team an activity uses from being deleted", async () => {
    await withClient(database.app, async (client) => {
      const featureTeamId = await firstId(
        client,
        "INSERT INTO feature_teams (name) VALUES ($1) RETURNING id",
        [`${prefix} Team`],
      );
      const activityId = await addActivity(
        client,
        { projectId: await addProject(client) },
        { featureTeamId },
      );
      expect(
        await errorCodeOf(
          client.query(
            "DELETE FROM list_items WHERE id = (SELECT status_id FROM activities WHERE id = $1)",
            [activityId],
          ),
        ),
      ).toBe(restrictViolation);
      expect(
        await errorCodeOf(
          client.query("DELETE FROM feature_teams WHERE id = $1", [
            featureTeamId,
          ]),
        ),
      ).toBe(restrictViolation);
    });
  });

  const addColumn = (client: Client, type: "link" | "note" | "number") =>
    firstId(
      client,
      "INSERT INTO fields (table_name, name, type, visibility) VALUES ('activities', $1, $2, 'general') RETURNING id",
      [`${prefix} ${type}`, type],
    );

  const valueOf = new Map([
    [
      "link",
      "link_address, link_text) VALUES ($1, $2, 'https://example.com/one', '')",
    ],
    ["note", "note) VALUES ($1, $2, 'One')"],
    ["number", "number) VALUES ($1, $2, 1)"],
  ]);

  const addValue = (
    client: Client,
    type: "link" | "note" | "number",
    fieldId: string,
    activityId: string,
  ) =>
    client.query(
      `INSERT INTO field_values (field_id, activity_id, ${String(valueOf.get(type))}`,
      [fieldId, activityId],
    );

  it.each(["link", "note", "number"] as const)(
    "keeps one %s value for each activity and column",
    async (type) => {
      await withClient(database.app, async (client) => {
        const fieldId = await addColumn(client, type);
        const activityId = await addActivity(client, {
          projectId: await addProject(client),
        });
        await addValue(client, type, fieldId, activityId);
        expect(
          await errorCodeOf(addValue(client, type, fieldId, activityId)),
        ).toBe(uniqueViolation);
      });
    },
  );

  it("keeps each choice once for each activity and column", async () => {
    await withClient(database.app, async (client) => {
      const listId = await firstId(
        client,
        "INSERT INTO lists (name, visibility) VALUES ($1, 'general') RETURNING id",
        [`${prefix} List`],
      );
      const choiceId = await firstId(
        client,
        "INSERT INTO list_items (list_id, label, position) VALUES ($1, 'One', 1) RETURNING id",
        [listId],
      );
      const fieldId = await firstId(
        client,
        "INSERT INTO fields (table_name, name, list_id, multiple) VALUES ('activities', $1, $2, true) RETURNING id",
        [`${prefix} Choice`, listId],
      );
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      const choose = () =>
        client.query(
          "INSERT INTO field_values (field_id, activity_id, choice_id) VALUES ($1, $2, $3)",
          [fieldId, activityId, choiceId],
        );
      await choose();
      const repeated = await errorCodeOf(choose());
      await client.query("DELETE FROM field_values WHERE field_id = $1", [
        fieldId,
      ]);
      await client.query("DELETE FROM fields WHERE id = $1", [fieldId]);
      await client.query("DELETE FROM lists WHERE id = $1", [listId]);
      expect(repeated).toBe(uniqueViolation);
    });
  });

  it("refuses a value of both an activity and a feature", async () => {
    await withClient(database.app, async (client) => {
      const fieldId = await addColumn(client, "note");
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      expect(
        await errorCodeOf(
          client.query(
            "INSERT INTO field_values (field_id, activity_id, feature_id, note) VALUES ($1, $2, $3, 'One')",
            [fieldId, activityId, await addFeature(client)],
          ),
        ),
      ).toBe(checkViolation);
    });
  });

  it("removes an activity's values with it", async () => {
    await withClient(database.app, async (client) => {
      const fieldId = await addColumn(client, "note");
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      await addValue(client, "note", fieldId, activityId);
      await client.query("DELETE FROM activities WHERE id = $1", [activityId]);
      const left = await client.query(
        "SELECT count(*)::int AS count FROM field_values WHERE field_id = $1",
        [fieldId],
      );
      expect(left.rows).toEqual([{ count: 0 }]);
    });
  });

  it("keeps a project or release with activities from being deleted", async () => {
    await withClient(database.app, async (client) => {
      const projectId = await addProject(client);
      const releaseId = await addRelease(client);
      await addActivity(client, { projectId });
      await addActivity(client, { releaseId });
      expect(
        await errorCodeOf(
          client.query("DELETE FROM projects WHERE id = $1", [projectId]),
        ),
      ).toBe(restrictViolation);
      expect(
        await errorCodeOf(
          client.query("DELETE FROM releases WHERE id = $1", [releaseId]),
        ),
      ).toBe(restrictViolation);
    });
  });

  it("allocates someone to an activity, once", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      await allocate(client, personId, { activityId });
      expect(
        await errorCodeOf(allocate(client, personId, { activityId })),
      ).toBe(uniqueViolation);
    });
  });

  it("allocates a planned hire to an activity, once", async () => {
    await withClient(database.app, async (client) => {
      const hireId = await addPlannedHire(client, `${prefix} REQ`);
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      const allocateHire = () =>
        client.query(
          "INSERT INTO allocations (planned_hire_id, activity_id, months) VALUES ($1, $2, '{}')",
          [hireId, activityId],
        );
      await allocateHire();
      expect(await errorCodeOf(allocateHire())).toBe(uniqueViolation);
    });
  });

  it("refuses an allocation to both a feature and an activity, or to neither", async () => {
    await withClient(database.app, async (client) => {
      const personId = await addPerson(client);
      const featureId = await addFeature(client);
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      expect(
        await errorCodeOf(
          allocate(client, personId, { featureId, activityId }),
        ),
      ).toBe(checkViolation);
      expect(await errorCodeOf(allocate(client, personId, {}))).toBe(
        checkViolation,
      );
    });
  });

  it("keeps an activity with allocations from being deleted", async () => {
    await withClient(database.app, async (client) => {
      const activityId = await addActivity(client, {
        projectId: await addProject(client),
      });
      await allocate(client, await addPerson(client), { activityId });
      expect(
        await errorCodeOf(
          client.query("DELETE FROM activities WHERE id = $1", [activityId]),
        ),
      ).toBe(restrictViolation);
    });
  });
});
