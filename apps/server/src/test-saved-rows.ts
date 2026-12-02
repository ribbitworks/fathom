// SPDX-License-Identifier: Apache-2.0

// Helpers for tests of the rows a save answers with, each checked against its table read before
// and after the save.

import { isDeepStrictEqual } from "node:util";
import { expect } from "vitest";
import { type InjectedResponse, ok } from "./test-app.ts";

interface Answer<Row> {
  rows: { changed: Row[]; gone: string[] };
}

type Send = (
  as: { cookie: string },
  method: "PATCH" | "POST" | "DELETE",
  url: string,
  payload?: object,
  options?: { publish?: boolean },
) => Promise<InjectedResponse>;

export const sorted = (ids: readonly string[]) => [...ids].sort();

export const idsOf = (answer: Answer<{ id: string }>) =>
  sorted(answer.rows.changed.map(({ id }) => id));

// Saves as the account given, or the one the tests sign in first, leaving the change unpublished, as
// a page does. The first account is given as a function, since tests sign in only once they start.
export const unpublishedSaves =
  (send: Send, first: () => { cookie: string }) =>
  (
    method: "PATCH" | "POST" | "DELETE",
    url: string,
    body?: object,
    who: { cookie: string } = first(),
  ) =>
    send(who, method, url, body, { publish: false });

// Makes a save, and checks its answer against the table read before and after it: every row it
// changed or added is answered as the table now shows it, every row it took off is gone, and
// nothing else is gone.
export const answeredFrom =
  <Row extends { id: string }>(tableNow: () => Promise<readonly Row[]>) =>
  async <Saved extends Answer<Row>>(
    saving: () => Promise<InjectedResponse>,
    status = 200,
  ): Promise<Saved> => {
    const before = new Map((await tableNow()).map((row) => [row.id, row]));
    const answer = await ok<Saved>(await saving(), status);
    const after = await tableNow();
    const now = new Map(after.map((row) => [row.id, row]));
    const differing = after
      .filter((row) => !isDeepStrictEqual(row, before.get(row.id)))
      .map(({ id }) => id);
    expect(answer.rows.changed.map(({ id }) => id)).toEqual(
      expect.arrayContaining(differing),
    );
    for (const row of answer.rows.changed) expect(row).toEqual(now.get(row.id));
    const takenOff = [...before.keys()].filter((id) => !now.has(id));
    expect(sorted(answer.rows.gone)).toEqual(sorted(takenOff));
    return answer;
  };
