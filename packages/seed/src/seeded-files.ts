// SPDX-License-Identifier: Apache-2.0

// The fictional files seeded on a project, in a Files column of the Projects table, uploaded as a
// persona uploads them, and removing them. A development-only package, never in the runtime image.

import {
  type ChangeRecord,
  type Database,
  fieldValues,
  fields,
  files,
  projects,
  recordChanges,
  valueField,
} from "@fathom/db";
import { fictionalId } from "@fathom/fixtures";
import { createDataAccess } from "@fathom/server/data";
import type { FileRef } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { Readable } from "node:stream";
import { accountDomain } from "./accounts.ts";
import { drawnPng } from "./drawn-png.ts";
import { actorOf } from "./drafts.ts";
import { projectId } from "./projects.ts";
import { recorded } from "./recorded.ts";

export const papersColumnId = fictionalId("field:project-papers");

const papersColumn = {
  tableName: "projects",
  name: "Papers",
  type: "files",
  visibility: "general",
  multiple: true,
  required: false,
};

// The project the files are on: Crane Control, which the Harbour Cranes Upgrade proposal won.
export const papersProjectId = projectId("crane-control");

const uploaderEmail = `product.manager@${accountDomain}`;

// A one-page PDF reading the line given, with its cross-reference table's offsets worked out.
function pdfReading(line: string): Buffer {
  const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let text = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const at = text.length;
    text += `${String(index + 1)} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const table = text.length;
  text += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`;
  for (const at of offsets)
    text += `${String(at).padStart(10, "0")} 00000 n \n`;
  text += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(table)}\n%%EOF\n`;
  return Buffer.from(text, "latin1");
}

const water = [43, 143, 181] as const;
const quay = [160, 160, 150] as const;
const rail = [60, 60, 60] as const;
const crane = [230, 140, 30] as const;
const hull = [180, 50, 50] as const;
const paper = [250, 250, 245] as const;

// A short note, two drawn plans, and a one-page document, each small enough to send at once.
export const seededPapers: readonly { name: string; bytes: Buffer }[] = [
  {
    name: "crane-site-notes.txt",
    bytes: Buffer.from(
      "Site walk at the east quay.\nCrane 2 rail needs shimming before the factory test.\n",
    ),
  },
  {
    name: "quay-layout.png",
    bytes: drawnPng(480, 270, [
      { x: 0, y: 0, width: 480, height: 270, colour: water },
      { x: 0, y: 170, width: 480, height: 100, colour: quay },
      { x: 0, y: 182, width: 480, height: 4, colour: rail },
      { x: 0, y: 236, width: 480, height: 4, colour: rail },
      { x: 60, y: 60, width: 24, height: 190, colour: crane },
      { x: 30, y: 60, width: 150, height: 16, colour: crane },
      { x: 300, y: 80, width: 24, height: 170, colour: crane },
      { x: 270, y: 80, width: 150, height: 16, colour: crane },
      { x: 120, y: 120, width: 140, height: 40, colour: hull },
    ]),
  },
  {
    name: "berth-plan.png",
    bytes: drawnPng(360, 240, [
      { x: 0, y: 0, width: 360, height: 240, colour: paper },
      { x: 20, y: 20, width: 100, height: 200, colour: water },
      { x: 130, y: 20, width: 100, height: 200, colour: quay },
      { x: 240, y: 20, width: 100, height: 200, colour: water },
      { x: 150, y: 40, width: 60, height: 30, colour: crane },
    ]),
  },
  {
    name: "crane-inspection.pdf",
    bytes: pdfReading("Crane inspection: passed, with two notes."),
  },
];

// Adds the Papers column with the files on its project, unless the project already holds them or
// isn't there. The project's planner uploads them, so their accounts must be there first; a file
// is uploaded only to a column that is there, so a seeding that stopped part way can leave the
// column without them, which goes first. Returns whether it added them.
export async function seedFiles(database: Database): Promise<boolean> {
  const [value] = await database
    .select({ id: fieldValues.id })
    .from(fieldValues)
    .where(eq(fieldValues.fieldId, papersColumnId));
  const [project] = await database
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, papersProjectId));
  if (value !== undefined || project === undefined) return false;
  await unseedFiles(database);
  const uploader = await actorOf(database, uploaderEmail);
  await database.insert(fields).values({ id: papersColumnId, ...papersColumn });
  const data = createDataAccess(database);
  const held: FileRef[] = [];
  for (const { name, bytes } of seededPapers) {
    held.push(
      await data.files.upload(uploader, papersColumnId, {
        name: encodeURIComponent(name),
        size: bytes.length,
        body: Readable.from([bytes]),
      }),
    );
  }
  await database.insert(fieldValues).values(
    held.map(({ id }) => ({
      fieldId: papersColumnId,
      projectId: papersProjectId,
      fileId: id,
    })),
  );
  const change: ChangeRecord = {
    recordType: "project",
    recordId: papersProjectId,
    action: "changed",
    field: valueField(papersColumnId),
    tier: "general",
    oldValue: null,
    newValue: { files: held },
  };
  await recordChanges(database, null, [
    ...recorded("field", papersColumnId, "created", papersColumn),
    change,
  ]);
  return true;
}

// Removes the Papers column, with its values and its files' bytes.
export async function unseedFiles(database: Database): Promise<void> {
  await database.transaction(async (transaction) => {
    const [column] = await transaction
      .delete(fields)
      .where(eq(fields.id, papersColumnId))
      .returning();
    if (column === undefined) return;
    await transaction.delete(files).where(eq(files.fieldId, papersColumnId));
    const { id, ...settings } = column;
    await recordChanges(
      transaction,
      null,
      recorded("field", id, "deleted", settings),
    );
  });
}
