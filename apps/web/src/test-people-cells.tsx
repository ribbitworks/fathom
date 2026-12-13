// SPDX-License-Identifier: Apache-2.0

// Helpers for the tests of a People column's cells: opening the page on a column's people, and
// discarding a person's draft from their cell's menu.

import { act, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import {
  confirmDiscard,
  positions,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

export type Answers = Parameters<typeof serverAnswers>[0];

// Opens People on the people a column's tests give, as the session given, over the answers given.
export const peopleOpener =
  (peopleAnswer: () => () => Response, editor: () => Response) =>
  async (answers: Answers = {}, session = editor) => {
    const fetch = serverAnswers({
      "GET /api/session": session,
      "GET /api/people": peopleAnswer(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      ...answers,
    });
    renderApp("/people");
    await screen.findByRole("grid", { name: "People" });
    return fetch;
  };

// The cell of the column under test in a person's row.
export const cell = (row: string) =>
  document.getElementById(`cell-${row}-f1`) as HTMLElement;

// Discards the first person's waiting draft from their cell's menu, the server then giving them as
// they are live.
export async function discardFirstDraft({
  open,
  answer,
  drafted,
  live,
  others,
  saved,
}: {
  open: (answers: Answers) => Promise<unknown>;
  answer: (people: object[]) => () => Response;
  drafted: { id: string };
  live: object;
  others: object[];
  saved: () => Response;
}) {
  let discarded = false;
  await open({
    "GET /api/people": () => answer([discarded ? live : drafted, ...others])(),
    [`DELETE /api/people/${drafted.id}/draft`]: () => {
      discarded = true;
      return saved();
    },
  });
  act(() => {
    cell(drafted.id).focus();
  });
  await userEvent.keyboard("{Shift>}{F10}{/Shift}");
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Discard draft…" }),
  );
  await confirmDiscard();
}
