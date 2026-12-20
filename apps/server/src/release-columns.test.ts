// SPDX-License-Identifier: Apache-2.0

// Integration tests for the columns added to Releases and Schedules, against a PostgreSQL server of
// their own: values kept through every way a record is written, required columns, and who sees the
// columns and approves them.

import {
  cyclePatterns,
  drafts,
  fields,
  fieldValues,
  releases,
  releaseStreams,
} from "@fathom/db";
import {
  type Field,
  type Permission,
  type Release,
  releaseColumnKeys,
  type ReleaseStream,
  type ReleaseStreams,
  scheduleColumnKeys,
} from "@fathom/shared";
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
  approver,
  closeReleaseTests,
  firstHalf,
  liveStream,
  planner,
  readStream,
  readStreams,
  startReleaseTests,
  test,
} from "./test-releases.ts";
import { errorOf, type Method, ok, unique } from "./test-app.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

const runbook = { address: "https://example.com/runbook", text: "" };
const changed = { address: "https://example.com/changed", text: "" };

const send = (
  method: Method,
  url: string,
  body?: object,
  as: { cookie: string } = planner,
  publish = true,
) => test.request(as.cookie, method, url, body, { publish });

const approve = async (body: object, as: { cookie: string } = approver) =>
  send("POST", "/api/drafts/approval", body, as);

type Valued = Release | ReleaseStream;

interface Table {
  table: "releases" | "schedules";
  kind: "release" | "release-stream";
  keys: readonly string[];
  holder: typeof fieldValues.releaseId | typeof fieldValues.releaseStreamId;
  // Drafts adding a record with the values given, in the stream given.
  add: (
    stream: ReleaseStream,
    values: object,
    maker?: { cookie: string },
    publish?: boolean,
  ) => ReturnType<typeof send>;
  records: (streams: ReleaseStreams) => readonly Valued[];
  urlOf: (stream: ReleaseStream, id: string) => string;
  // Each way a record is changed but for its values.
  ways: readonly (readonly [string, string, Method, object])[];
}

const tables: readonly Table[] = [
  {
    table: "releases",
    kind: "release",
    keys: releaseColumnKeys,
    holder: fieldValues.releaseId,
    add: (stream, values, maker, publish) =>
      send(
        "POST",
        `/api/release-streams/${stream.id}/releases`,
        { name: unique("Fictional Release"), ...firstHalf, ...values },
        maker,
        publish,
      ),
    records: ({ streams }) => streams.flatMap(({ releases }) => releases),
    urlOf: (stream, id) => `/api/release-streams/${stream.id}/releases/${id}`,
    ways: [
      ["renamed", "", "PUT", { name: "Fictional Renamed", ...firstHalf }],
      ["given a note", "/note", "PUT", { note: "Fictional note" }],
    ],
  },
  {
    table: "schedules",
    kind: "release-stream",
    keys: scheduleColumnKeys,
    holder: fieldValues.releaseStreamId,
    add: (_stream, values, maker, publish) =>
      send(
        "POST",
        "/api/release-streams",
        { name: unique("Fictional Stream"), ...values },
        maker,
        publish,
      ),
    records: ({ streams }) => streams,
    urlOf: (_stream, id) => `/api/release-streams/${id}`,
    ways: [
      ["renamed", "", "PUT", { name: unique("Fictional Renamed") }],
      ["retired", "/retired", "PUT", { retired: true }],
      ["given a last day", "/ends-on", "PUT", { endsOn: "2028-12-31" }],
    ],
  },
];

async function addColumn(table: string, body: object = {}): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await send("POST", `/api/${table}/columns`, {
      name: unique("Fictional Column"),
      type: "link",
      visibility: "general",
      ...body,
    }),
    201,
  );
  return field;
}

async function liveColumn(table: string, body: object = {}): Promise<Field> {
  const field = await addColumn(table, body);
  await ok(await approve({ columns: [field.id] }));
  return field;
}

// A live choice column with a list of its own, and its choices.
async function choiceColumn(
  table: "releases" | "schedules",
  body: object = {},
) {
  const { id, name, listId } = await liveColumn(table, {
    type: "choice",
    visibility: undefined,
    newList: {
      name: unique("Fictional List"),
      choices: [{ label: "Fictional Gold" }, { label: "Fictional Silver" }],
    },
    ...body,
  });
  const { releaseColumns, scheduleColumns } = await readStreams(planner.cookie);
  const list = [...releaseColumns.lists, ...scheduleColumns.lists].find(
    (one) => one.id === listId,
  );
  return {
    id,
    name,
    listId,
    choices: list?.choices.map((one) => one.id) ?? [],
  };
}

describe.each(tables)(
  "columns on $table",
  ({ table, kind, keys, holder, add, records, urlOf, ways }) => {
    const read = async (id: string) =>
      records(await readStreams(planner.cookie)).find(
        (record) => record.id === id,
      ) as Valued;

    // A record drafted to be added, with links in some columns, in a live schedule.
    async function draft(links: object, more: object = {}) {
      const stream = await liveStream();
      const before = new Set(
        records(await readStreams(planner.cookie)).map(({ id }) => id),
      );
      await ok(await add(stream, { links, ...more }), 201);
      const added = records(await readStreams(planner.cookie)).find(
        ({ id }) => !before.has(id),
      ) as Valued;
      return { stream, id: added.id, url: urlOf(stream, added.id) };
    }

    const approveRecord = async (id: string) =>
      ok(await approve({ records: [{ type: kind, id }] }));

    // A live record with a value in each of two columns.
    async function valued() {
      const [first, second] = [
        await liveColumn(table),
        await liveColumn(table),
      ];
      const record = await draft({ [first.id]: runbook, [second.id]: runbook });
      await approveRecord(record.id);
      return { first, second, ...record };
    }

    const stored = async (id: string) =>
      (
        await test.connection
          .select({ address: fieldValues.linkAddress })
          .from(fieldValues)
          .where(eq(holder, id))
      )
        .map(({ address }) => address)
        .sort();

    it("are sent after the table's own, with a record's values in them", async () => {
      const { first, second, id } = await valued();

      const streams = await readStreams(planner.cookie);

      const { order, fields: shown } =
        table === "releases" ? streams.releaseColumns : streams.scheduleColumns;
      expect(order.slice(0, keys.length)).toEqual(keys);
      expect(order.slice(-2)).toEqual([first.id, second.id]);
      expect(shown.map((field) => field.id)).toContain(first.id);
      expect(await read(id)).toMatchObject({
        links: { [first.id]: runbook, [second.id]: runbook },
      });
      expect(await stored(id)).toEqual([runbook.address, runbook.address]);
    });

    it.each(ways)(
      "keep a record's values when it is %s",
      async (_way, end, method, body) => {
        const { first, second, id, url } = await valued();

        await ok(await send(method, `${url}${end}`, body));

        const drafted = await read(id);
        expect(drafted.draft?.changed).toHaveLength(1);
        expect(drafted.links).toEqual({
          [first.id]: runbook,
          [second.id]: runbook,
        });
        await approveRecord(id);
        expect(await stored(id)).toEqual([runbook.address, runbook.address]);
      },
    );

    it("take a new value in one column, or none, keeping the rest, until the draft is discarded", async () => {
      const { first, second, id, url } = await valued();

      await ok(
        await send("PUT", `${url}/values`, {
          links: { [first.id]: changed, [second.id]: null },
        }),
      );

      const drafted = await read(id);
      expect(drafted.links).toEqual({ [first.id]: changed });
      expect(drafted.draft).toMatchObject({
        changed: [first.id, second.id].sort(),
        live: { links: { [first.id]: runbook, [second.id]: runbook } },
      });
      await ok(await send("DELETE", `/api/records/${kind}/${id}/draft`));
      expect((await read(id)).links).toEqual({
        [first.id]: runbook,
        [second.id]: runbook,
      });
    });

    it("must be filled in when required, in adding, changing and publishing a record", async () => {
      // Given no records, one added privately, and then a required column
      const stream = await liveStream();
      await test.connection.delete(releases);
      if (table === "schedules") {
        await test.connection.delete(cyclePatterns);
        await test.connection.delete(releaseStreams);
      }
      await test.connection.delete(drafts);
      const maker = await test.signedIn("product-manager");
      await ok(await add(stream, {}, maker, false), 201);
      const field = await liveColumn(table, { required: true });
      onTestFinished(async () => {
        await test.connection.delete(fields).where(eq(fields.id, field.id));
      });

      // When each way leaves it empty
      const published = await send(
        "POST",
        "/api/unpublished/publish",
        {},
        maker,
      );
      const added = await add(stream, {});
      await ok(await add(stream, { links: { [field.id]: runbook } }), 201);
      const [filled] = records(await readStreams(planner.cookie));
      const emptied = await send(
        "PUT",
        `${urlOf(stream, String(filled?.id))}/values`,
        { links: { [field.id]: null } },
      );

      // Then each is refused, naming the column
      for (const refused of [published, added, emptied]) {
        expect(errorOf(refused)).toContain(`${field.name} must be filled in.`);
      }
    });

    it("can't be required while a record has no value, or take one choice while one has several", async () => {
      const field = await choiceColumn(table, { multiple: true });
      const { id } = await draft({}, { values: { [field.id]: field.choices } });
      await approveRecord(id);
      await approveRecord((await draft({})).id);
      await test.connection.delete(drafts);
      const change = (body: object) =>
        send("PUT", `/api/${table}/columns/${field.id}`, {
          name: field.name,
          listId: field.listId,
          ...body,
        });

      expect(errorOf(await change({ multiple: true, required: true }))).toMatch(
        / ha(s|ve) no .+, so it can't be required yet\.$/u,
      );
      expect(errorOf(await change({ multiple: false }))).toBe(
        `1 ${table === "releases" ? "release" : "schedule"} has several choices for ${field.name}, so it can't take only one yet.`,
      );
    });

    it("can't link to records", async () => {
      const response = await send("POST", `/api/${table}/columns`, {
        name: unique("Fictional Lead"),
        type: "record",
        visibility: "general",
        linkedTable: "features",
      });

      expect(errorOf(response)).toMatch(/ columns can't link to records\.$/u);
    });

    it("can't be a required note, which the dialog adding a record can't take", async () => {
      const response = await send("POST", `/api/${table}/columns`, {
        name: unique("Fictional Notes"),
        type: "note",
        visibility: "general",
        required: true,
      });

      expect(errorOf(response)).toMatch(
        /^A note column on .+ can't be required\.$/u,
      );
    });

    it("are found by their links, and in the change history, only by those who see the table", async () => {
      const field = await liveColumn(table);
      const seenWith = async (permission: Permission) => {
        const reader = await test.signedIn([permission]);
        const link = await send(
          "GET",
          `/api/go/column/${String(field.keyNumber)}`,
          undefined,
          reader,
        );
        const history = await send("GET", "/api/changes", undefined, reader);
        return [link.json<object>(), history.body.includes(field.name)];
      };
      const found = { result: "found", kind: "column", id: field.id, table };

      const unseen = [{ result: "nothing" }, false];

      expect(await seenWith("features:view")).toEqual([found, true]);
      expect(await seenWith("plan:view")).toEqual(unseen);
      expect(await seenWith("configuration:view")).toEqual(
        table === "schedules" ? [found, true] : unseen,
      );
    });
  },
);

describe("a role that sees planning configuration but not features", () => {
  it("is sent Schedules' columns and values, and nothing of Releases'", async () => {
    // Given a release and its schedule, each with a value in a column drawing on a list of its own
    const onReleases = await choiceColumn("releases");
    const onSchedules = await choiceColumn("schedules");
    const first = ({ id, choices }: typeof onReleases) => ({
      [id]: choices.slice(0, 1),
    });
    const stream = await liveStream();
    const url = `/api/release-streams/${stream.id}`;
    await ok(
      await send("PUT", `${url}/values`, { values: first(onSchedules) }),
    );
    await ok(
      await send("POST", `${url}/releases`, {
        name: unique("Fictional Release"),
        ...firstHalf,
        values: first(onReleases),
      }),
      201,
    );

    // When the role reads the schedules
    const reader = await test.signedIn(["configuration:view"]);
    const response = await send(
      "GET",
      "/api/release-streams",
      undefined,
      reader,
    );

    // Then it has the schedule's value and column, and nothing of the release's
    const { streams, scheduleColumns, releaseColumns } =
      response.json<ReleaseStreams>();
    expect(streams.find(({ id }) => id === stream.id)?.values).toEqual(
      first(onSchedules),
    );
    expect(scheduleColumns.lists.map(({ id }) => id)).toContain(
      onSchedules.listId,
    );
    expect(releaseColumns).toEqual({ fields: [], order: [], lists: [] });
    for (const hidden of [onReleases.id, onReleases.listId]) {
      expect(response.body).not.toContain(hidden);
    }
  });
});

describe("a role that edits or approves the plan but sees no schedules", () => {
  it("can neither change nor approve Schedules' columns", async () => {
    const field = await addColumn("schedules");
    const editor = await test.signedIn(["plan:edit", "people:view"]);
    const decider = await test.signedIn([
      "plan:approve",
      "plan:view",
      "people:view",
    ]);

    const added = await send(
      "POST",
      "/api/schedules/columns",
      { name: unique("Fictional Column"), type: "link", visibility: "general" },
      editor,
    );
    const approved = await approve({ columns: [field.id] }, decider);

    expect([added.statusCode, approved.statusCode]).toEqual([403, 403]);
  });
});

describe("a change of cycles that moves a release", () => {
  it.each([
    ["features:view", (name: string) => `the new column ${name}`],
    ["configuration:view", () => "a new column"],
  ] as const)(
    "can't approve a column only drafted on Releases without Approve Features, named only to a role that sees them, such as with %s",
    async (sight, called) => {
      // Given a live release given a value in a column only drafted to be added
      const stream = await liveStream();
      const url = `/api/release-streams/${stream.id}`;
      const later = { firstCycle: "2027-07-01", lastCycle: "2027-10-01" };
      await ok(
        await send("POST", `${url}/releases`, {
          name: "Fictional Later",
          ...later,
        }),
        201,
      );
      const [release] = (await readStream(stream.id, planner.cookie))
        ?.releases as [Release];
      await ok(
        await approve({ records: [{ type: "release", id: release.id }] }),
      );
      const field = await addColumn("releases");
      await ok(
        await send("PUT", `${url}/releases/${release.id}/values`, {
          links: { [field.id]: runbook },
        }),
      );

      // When a cycle's new length moves it, and a role without Approve Features approves that
      await ok(
        await send("PUT", `${url}/cycles/2027-04-01/length`, {
          length: 2,
          later: "move",
        }),
      );
      const moved = await readStream(stream.id, planner.cookie);
      const patterns = moved?.patterns.filter(
        ({ draft }) => draft !== undefined,
      );
      const decider = await test.signedIn([
        "plan:approve",
        "plan:view",
        sight,
        "people:view",
      ]);
      const approved = await approve(
        {
          records: patterns?.map(({ id }) => ({ type: "cycle-pattern", id })),
        },
        decider,
      );

      // Then it is refused, the release keeping its value and the column its draft
      expect(moved?.releases[0]?.links).toEqual({ [field.id]: runbook });
      expect(approved.statusCode, approved.body).toBe(403);
      expect(errorOf(approved)).toBe(
        `Approving this also approves ${called(field.name)}, which needs Approve Features and releases.`,
      );
      expect(
        await test.connection
          .select()
          .from(fields)
          .where(eq(fields.id, field.id)),
      ).toEqual([]);
    },
  );
});
