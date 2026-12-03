// SPDX-License-Identifier: Apache-2.0

// Integration tests that a project, customer or milestone keeps its values in added columns through every way
// it is written, and that required columns hold in each, against a PostgreSQL server of their own.

import {
  customers,
  drafts,
  fields,
  fieldValues,
  milestones,
  projects,
} from "@fathom/db";
import { type Field, type ProjectPlan } from "@fathom/shared";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import {
  closePlanColumnTests,
  draftFeature,
  draftRecordOn,
  newRecordOn,
  planApprover,
  planner,
  type ProjectsPageRecord as Rec,
  recordsOn,
  recordUrl,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";
import {
  errorOf,
  type InjectedResponse,
  type Method,
  ok,
  publishKeeping,
  unique,
} from "./test-app.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

const runbook = { address: "https://example.com/runbook", text: "" };
const changed = { address: "https://example.com/changed", text: "" };

const send = (
  method: Method,
  url: string,
  body?: object,
  as = planner,
  publish = true,
) => test.request(as.cookie, method, url, body, { publish });

const approve = async (body: object) =>
  ok(await send("POST", "/api/drafts/approval", body, planApprover));

const publishAs = (as: { cookie: string }, body: object = {}) =>
  test.request(as.cookie, "POST", "/api/unpublished/publish", body);

const projectIdOf = (record: Rec) =>
  "projectId" in record ? record.projectId : record.id;
const projectOf = (record: Rec) => `/api/projects/${projectIdOf(record)}`;

// The ways a milestone is changed but for its values that another record isn't: its date, and
// changes to its project, each followed by a new name, so there is a change of its own to approve.
const milestoneWays = (
  rename: (record: Rec) => Promise<InjectedResponse>,
): [string, (record: Rec) => Promise<unknown>][] => [
  [
    "moved to another date",
    async (record) =>
      ok(
        await send("PUT", recordUrl("milestones", record), {
          name: record.name,
          date: "2031-01-01",
        }),
      ),
  ],
  [
    "renamed after its project",
    async (record) => {
      const name = unique("Fictional Project");
      await ok(await send("PUT", projectOf(record), { name }));
      await ok(await rename(record));
    },
  ],
  [
    "renamed once the draft removing its project is discarded",
    async (record) => {
      await ok(await send("DELETE", projectOf(record)));
      await ok(
        await send(
          "DELETE",
          `/api/records/project/${projectIdOf(record)}/draft`,
        ),
      );
      await ok(await rename(record));
    },
  ],
];

describe.each([
  {
    table: "projects",
    kind: "project",
    live: projects,
    holder: fieldValues.projectId,
  },
  {
    table: "customers",
    kind: "customer",
    live: customers,
    holder: fieldValues.customerId,
  },
  {
    table: "milestones",
    kind: "milestone",
    live: milestones,
    holder: fieldValues.milestoneId,
  },
] as const)("a record of $table", ({ table, kind, live, holder }) => {
  const urlOf = (record: Rec) => recordUrl(table, record);
  const draftOf = ({ id }: Rec) => `/api/records/${kind}/${id}/draft`;

  async function column(body: object = {}): Promise<Field> {
    const { field } = await ok<{ field: Field }>(
      await send("POST", `/api/${table}/columns`, {
        name: unique("Fictional Column"),
        type: "link",
        visibility: "general",
        ...body,
      }),
      201,
    );
    await approve({ columns: [field.id] });
    return field;
  }

  async function read(id: string, as = planner): Promise<Rec> {
    const plan = await ok<ProjectPlan>(
      await send("GET", "/api/projects", undefined, as),
    );
    return recordsOn(plan, table).find((record) => record.id === id) as Rec;
  }

  const draft = (links: object) => draftRecordOn(table, { links });

  // A live record with a value in each of two columns.
  async function valued() {
    const [first, second] = [await column(), await column()];
    const id = await draft({ [first.id]: runbook, [second.id]: runbook });
    await approve({ records: [{ type: kind, id }] });
    return { first, second, record: await read(id) };
  }

  const stored = async ({ id }: Rec) =>
    (
      await test.connection
        .select({ address: fieldValues.linkAddress })
        .from(fieldValues)
        .where(eq(holder, id))
    ).map(({ address }) => address);

  const rename = (record: Rec, as = planner, publish = true, also = {}) =>
    send(
      "PUT",
      urlOf(record),
      { name: unique("Fictional Record"), date: "2030-01-01", ...also },
      as,
      publish,
    );

  // Each way a record is changed but for its values, sent one after another.
  const ways: [string, (record: Rec) => Promise<unknown>][] = [
    ["renamed", async (record) => ok(await rename(record))],
    [
      "changed in a draft rejected and sent again",
      async (record) => {
        await ok(await rename(record));
        await ok(
          await send(
            "POST",
            "/api/drafts/rejection",
            {
              records: [{ type: kind, id: record.id }],
              reason: "Fictional reason",
            },
            planApprover,
          ),
        );
        await ok(await send("DELETE", `${draftOf(record)}/rejection`));
      },
    ],
    [
      "kept by discarding the draft removing it",
      async (record) => {
        await ok(await send("DELETE", urlOf(record)));
        await ok(await send("DELETE", draftOf(record)));
        await ok(await rename(record));
      },
    ],
    ...(table === "projects"
      ? [
          [
            "given a feature from the feature's side",
            async (record: Rec) => {
              const feature = await draftFeature();
              await ok(
                await send(
                  "PUT",
                  `/api/features/${feature.id}/projects-and-proposals`,
                  { projectIds: [record.id] },
                ),
              );
            },
          ] as [string, (record: Rec) => Promise<unknown>],
        ]
      : []),
    ...(table === "milestones" ? milestoneWays(rename) : []),
  ];

  it.each(ways)("keeps its values when %s", async (_way, write) => {
    const { first, second, record } = await valued();

    await write(record);

    const drafted = await read(record.id);
    expect(drafted.draft?.changed).toHaveLength(1);
    expect(drafted.links).toEqual({
      [first.id]: runbook,
      [second.id]: runbook,
    });
    await approve({ records: [{ type: kind, id: record.id }] });
    expect(await stored(record)).toEqual([runbook.address, runbook.address]);
  });

  it.each([
    ["published", false, false],
    ["approved", true, false],
    ["published with another name", false, true],
  ])(
    "keeps a value someone else changed, %s, when renamed by a private change",
    async (_case, approved, clashes) => {
      // Given a private new name, and someone else's change to a value since
      const { first, second, record } = await valued();
      const maker = await test.signedIn("product-manager");
      await ok(await rename(record, maker, false));
      const mine = (await read(record.id, maker)).name;
      await ok(
        await rename(record, planner, true, {
          ...(clashes ? {} : { name: record.name }),
          links: { [second.id]: changed },
        }),
      );
      if (approved) await approve({ records: [{ type: kind, id: record.id }] });

      // When the new name is published, kept where both changed it
      await ok(
        clashes
          ? await publishKeeping((body) => publishAs(maker, body), "mine")
          : await publishAs(maker),
      );

      // Then the record has both changes, and the value neither touched
      const shown = await read(record.id);
      expect(shown.name).toBe(mine);
      expect(shown.links).toEqual({
        [first.id]: runbook,
        [second.id]: changed,
      });
    },
  );

  it.runIf(table === "milestones")(
    "keeps a milestone's value changed while its project is privately renamed, then removed",
    async () => {
      // Given a project renamed privately, and someone else's change to its milestone's value since
      const { first, second, record } = await valued();
      const project = projectOf(record);
      const maker = await test.signedIn("product-manager");
      const name = unique("Fictional Project");
      await ok(await send("PUT", project, { name }, maker, false));
      await ok(
        await rename(record, planner, true, {
          name: record.name,
          links: { [second.id]: changed },
        }),
      );

      // When the new name is published, then the project's removal is drafted privately and discarded
      await ok(await publishAs(maker));
      const published = await read(record.id);
      await ok(await send("DELETE", project, undefined, maker, false));
      await ok(await send("POST", "/api/unpublished/discard", {}, maker));

      // Then the milestone has both its values, each time
      const values = { [first.id]: runbook, [second.id]: changed };
      expect(published.links).toEqual(values);
      expect((await read(record.id)).links).toEqual(values);
    },
  );

  it.runIf(table === "milestones")(
    "gives up a milestone's values, recorded, once its project's removal is approved",
    async () => {
      const { first, record } = await valued();

      await ok(await send("DELETE", projectOf(record)));
      await approve({
        records: [{ type: "project", id: projectIdOf(record) }],
      });

      expect(await stored(record)).toEqual([]);
      expect(await test.historyOf(record.id)).toContainEqual(
        expect.objectContaining({
          action: "deleted",
          field: `value:${first.id}`,
          oldValue: runbook,
        }),
      );
    },
  );

  it("gives up its values, recorded, once its removal is approved", async () => {
    const { first, record } = await valued();

    await ok(await send("DELETE", urlOf(record)));
    await approve({ records: [{ type: kind, id: record.id }] });

    expect(await stored(record)).toEqual([]);
    expect(await test.historyOf(record.id)).toContainEqual(
      expect.objectContaining({
        action: "deleted",
        field: `value:${first.id}`,
        oldValue: runbook,
      }),
    );
  });

  it("keeps a value changed in its draft when renamed", async () => {
    const { first, second, record } = await valued();
    await ok(
      await rename(record, planner, true, {
        name: record.name,
        links: { [second.id]: changed },
      }),
    );

    await ok(await rename(record));

    expect((await read(record.id)).links).toEqual({
      [first.id]: runbook,
      [second.id]: changed,
    });
  });

  it("keeps its values when renamed while only drafted to be added", async () => {
    const field = await column();
    const id = await draft({ [field.id]: runbook });

    await ok(await rename(await read(id)));

    const drafted = await read(id);
    expect(drafted.links).toEqual({ [field.id]: runbook });
    await approve({ records: [{ type: kind, id }] });
    expect(await stored(drafted)).toEqual([runbook.address]);
  });

  it("must fill a required column when added, changed and published", async () => {
    // Given no records, one added privately, and then a required column
    await test.connection.delete(milestones);
    await test.connection.delete(live);
    await test.connection.delete(drafts).where(eq(drafts.recordType, kind));
    const maker = await test.signedIn("product-manager");
    const empty = await newRecordOn(table);
    await ok(await send("POST", `/api/${table}`, empty, maker, false), 201);
    const field = await column({ required: true });
    onTestFinished(async () => {
      await test.connection.delete(fields).where(eq(fields.id, field.id));
    });

    // When each way leaves it empty
    const published = await publishAs(maker);
    const added = await send("POST", `/api/${table}`, await newRecordOn(table));
    const filled = await read(await draft({ [field.id]: runbook }));
    const emptied = await rename(filled, planner, true, {
      links: { [field.id]: null },
    });

    // Then each is refused, naming the column
    expect(published.statusCode).toBe(409);
    for (const refused of [published, added, emptied]) {
      expect(errorOf(refused)).toContain(`${field.name} must be filled in`);
    }
  });
});
