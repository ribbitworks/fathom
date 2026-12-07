// SPDX-License-Identifier: Apache-2.0

// Tests for the fictional files on a project, against a migrated PostgreSQL server: what is
// uploaded, that it opens as a persona opens it, that seeding again adds nothing, and removing it.

import {
  changes,
  type Database,
  fieldValues,
  fields,
  fileParts,
  files,
  projects,
  valueField,
} from "@fathom/db";
import { createDataAccess } from "@fathom/server/data";
import type { FileRef } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actorOf } from "./drafts.ts";
import { seedProjects, unseedProjects } from "./projects.ts";
import {
  papersColumnId,
  papersProjectId,
  seededPapers,
  seedFiles,
  unseedFiles,
} from "./seeded-files.ts";
import {
  type SeedTestDatabase,
  startSeedTestDatabase,
  type TestSeedCommand,
} from "./test-seed-command.ts";

let database: SeedTestDatabase;
let connection: Database;
let command: TestSeedCommand;

beforeAll(async () => {
  database = await startSeedTestDatabase();
  ({ connection, command } = database);
  await command.startClean();
});

afterAll(async () => {
  await database.remove();
});

beforeEach(async () => {
  await unseedFiles(connection);
  await unseedProjects(connection);
});

const seedTheProjects = () => seedProjects(connection, "2026-11-08", [], []);

async function bytesOf(id: string): Promise<Buffer> {
  const pieces = await connection
    .select({ bytes: fileParts.bytes })
    .from(fileParts)
    .where(eq(fileParts.fileId, id))
    .orderBy(fileParts.part);
  return Buffer.concat(pieces.map(({ bytes }) => bytes));
}

describe("the seeded files", () => {
  it("are added once, as Crane Control's Papers, each whole", async () => {
    await seedTheProjects();
    expect(await seedFiles(connection)).toBe(true);
    expect(await seedFiles(connection)).toBe(false);
    const [column] = await connection
      .select()
      .from(fields)
      .where(eq(fields.id, papersColumnId));
    expect(column).toMatchObject({
      tableName: "projects",
      name: "Papers",
      type: "files",
      visibility: "general",
    });
    const held = await connection
      .select({ name: files.name, type: files.type, id: files.id })
      .from(fieldValues)
      .innerJoin(files, eq(files.id, fieldValues.fileId))
      .where(
        and(
          eq(fieldValues.fieldId, papersColumnId),
          eq(fieldValues.projectId, papersProjectId),
        ),
      );
    expect(held.map(({ name, type }) => `${name} ${type}`).sort()).toEqual([
      "berth-plan.png png",
      "crane-inspection.pdf pdf",
      "crane-site-notes.txt txt",
      "quay-layout.png png",
    ]);
    for (const { name, id } of held) {
      expect(await bytesOf(id)).toEqual(
        seededPapers.find((paper) => paper.name === name)?.bytes,
      );
    }
  });

  it("open as the project's planner opens them, recorded in the project's history", async () => {
    await seedTheProjects();
    await seedFiles(connection);
    const planner = await actorOf(connection, "product.manager@fathom.test");
    const project = (
      await createDataAccess(connection).projects.read(planner)
    ).projects.find(({ id }) => id === papersProjectId);
    const byName = (refs: readonly FileRef[] = []) =>
      refs.toSorted((one, other) => one.name.localeCompare(other.name));
    const shown = byName(
      new Map(Object.entries(project?.files ?? {})).get(papersColumnId),
    );
    expect(shown.map(({ name }) => name)).toEqual([
      "berth-plan.png",
      "crane-inspection.pdf",
      "crane-site-notes.txt",
      "quay-layout.png",
    ]);
    const [history] = await connection
      .select({ newValue: changes.newValue })
      .from(changes)
      .where(
        and(
          eq(changes.recordId, papersProjectId),
          eq(changes.field, valueField(papersColumnId)),
        ),
      );
    const recorded = (history?.newValue ?? {}) as { files?: FileRef[] };
    expect(byName(recorded.files)).toEqual(shown);
  });

  it("are added again where seeding stopped part way, leaving the column without them", async () => {
    await seedTheProjects();
    await connection.insert(fields).values({
      id: papersColumnId,
      tableName: "projects",
      name: "Papers",
      type: "files",
      visibility: "general",
      multiple: true,
    });
    expect(await seedFiles(connection)).toBe(true);
    expect(
      await connection
        .select()
        .from(fieldValues)
        .where(eq(fieldValues.fieldId, papersColumnId)),
    ).toHaveLength(seededPapers.length);
  });

  it("are left out while their project isn't there", async () => {
    expect(await seedFiles(connection)).toBe(false);
    expect(
      await connection
        .select()
        .from(fields)
        .where(eq(fields.id, papersColumnId)),
    ).toEqual([]);
  });

  it("go with their column, bytes and all, recorded as removed", async () => {
    await seedTheProjects();
    await seedFiles(connection);
    await unseedFiles(connection);
    await unseedFiles(connection);
    expect(
      await connection
        .select()
        .from(files)
        .where(eq(files.fieldId, papersColumnId)),
    ).toEqual([]);
    expect(await connection.select().from(fileParts)).toEqual([]);
    expect(
      await connection
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, papersProjectId)),
    ).toHaveLength(1);
    const removed = await connection
      .select({ action: changes.action })
      .from(changes)
      .where(
        and(
          eq(changes.recordId, papersColumnId),
          eq(changes.action, "deleted"),
        ),
      );
    expect(removed.length).toBeGreaterThan(0);
  });
});
