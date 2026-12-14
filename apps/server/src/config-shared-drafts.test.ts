// SPDX-License-Identifier: Apache-2.0

// Integration tests that a private change to a list, a choice, an order of choices or a column is
// read with the submitted draft it stands over, as everyone else sees it, so discarding it can say
// it takes that draft away too; and with none over the live record.

import type { Field, List } from "@fathom/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  closeColumnDraftTests,
  editor,
  liveColumn,
  liveList,
  readPeople,
  startColumnDraftTests,
  test,
} from "./test-column-drafts.ts";

beforeAll(startColumnDraftTests);
afterAll(closeColumnDraftTests);

// A change by the editor, submitted as made, or kept private.
const change = async (url: string, body: object, submitted: boolean) => {
  const response = await test.request(editor.cookie, "PUT", url, body, {
    publish: submitted,
  });
  expect(response.statusCode, response.body).toBeLessThan(300);
};

const readList = async (id: string) =>
  (await test.request(editor.cookie, "GET", "/api/lists"))
    .json<{ lists: List[] }>()
    .lists.find((list) => list.id === id) as List;

const readColumn = async (id: string) =>
  (await readPeople()).fields.find((field) => field.id === id) as Field;

// Each kind: a change to make to it, given a live list and its first choice, and its draft as read
// once changed.
const kinds = [
  {
    kind: "a list",
    change: (list: List) => (submitted: boolean) =>
      change(
        `/api/lists/${list.id}`,
        { name: unique("Fictional Renamed List") },
        submitted,
      ),
    draftOf: async (list: List) => (await readList(list.id)).draft,
  },
  {
    kind: "a choice",
    change: (list: List, choice: string) => (submitted: boolean) =>
      change(
        `/api/lists/${list.id}/choices/${choice}`,
        { label: unique("Fictional Choice") },
        submitted,
      ),
    draftOf: async (list: List, choice: string) =>
      (await readList(list.id)).choices.find(({ id }) => id === choice)?.draft,
  },
  {
    kind: "an order of choices",
    // Moves the first choice to last, then to second, each an order the live one isn't.
    change: (list: List, choice: string) => async (submitted: boolean) => {
      const order = (await readList(list.id)).choices.map(({ id }) => id);
      await change(
        `/api/lists/${list.id}/choices/${choice}/position`,
        { after: order[0] === choice ? order.at(-1) : order[0] },
        submitted,
      );
    },
    draftOf: async (list: List) => (await readList(list.id)).orderDraft,
  },
];

it.each(kinds)(
  "reads a private change to $kind with the submitted draft under it",
  async ({ change: changeOf, draftOf }) => {
    // Given a live list of live choices, changed and submitted, then changed again privately
    const { list, choices } = await liveList(["A", "B", "C"]);
    const choice = String(choices[0]?.id);
    const changing = changeOf(list, choice);
    await changing(true);
    await changing(false);

    // When it is read
    const draft = await draftOf(list, choice);

    // Then the private change stands over the submitted draft
    expect(draft).toMatchObject({
      unpublished: true,
      shared: { state: "waiting" },
    });
  },
);

it.each(kinds)(
  "reads a private change to $kind over its live record alone",
  async ({ change: changeOf, draftOf }) => {
    // Given a live list of live choices, changed privately
    const { list, choices } = await liveList(["A", "B", "C"]);
    const choice = String(choices[0]?.id);
    await changeOf(list, choice)(false);

    // When it is read, then the private change stands over nothing submitted
    const draft = await draftOf(list, choice);
    expect(draft?.unpublished).toBe(true);
    expect(draft).not.toHaveProperty("shared");
  },
);

it("reads a private change to a column with the submitted draft under it, as it changes it", async () => {
  // Given a live column, renamed and submitted, then renamed again privately
  const { list } = await liveList(["A"]);
  const field = await liveColumn(list.id);
  const submitted = unique("Fictional Submitted Column");
  await change(
    `/api/people/columns/${field.id}`,
    { name: submitted, listId: list.id },
    true,
  );
  await change(
    `/api/people/columns/${field.id}`,
    { name: unique("Fictional Private Column"), listId: list.id },
    false,
  );

  // When it is read, then its draft stands over the submitted rename
  expect((await readColumn(field.id)).draft).toMatchObject({
    unpublished: true,
    shared: { state: "waiting", fields: { name: submitted } },
  });
});

it("reads a private change setting a value back to live with the submitted value under it", async () => {
  // Given a live list described and submitted, then described as it is live again privately, and
  // renamed privately so the private change has a field of its own
  const { list } = await liveList(["A"]);
  const submitted = unique("Fictional Submitted Description");
  await change(
    `/api/lists/${list.id}`,
    { name: list.name, description: submitted, visibility: list.visibility },
    true,
  );
  const renamed = unique("Fictional Private List");
  await change(
    `/api/lists/${list.id}`,
    {
      name: renamed,
      description: list.description,
      visibility: list.visibility,
    },
    false,
  );

  // When it is read, then the submitted draft under it still changes the description
  const { draft } = await readList(list.id);
  expect([
    draft?.changed,
    draft?.shared?.changed,
    draft?.shared?.fields,
  ]).toEqual([
    ["name"],
    expect.arrayContaining(["name", "description"]),
    expect.objectContaining({ name: list.name, description: submitted }),
  ]);
});
