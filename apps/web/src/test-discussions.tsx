// SPDX-License-Identifier: Apache-2.0

// What the discussion tests share: people with Fathom's own IDs, messages, the server's answers,
// and opening Sasha's discussion beside her details.

import type { Discussion, Message } from "@fathom/shared";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import { positions, renderApp, serverAnswers } from "./test-support.tsx";
import {
  chart,
  panel,
  peopleAnswer,
  robin,
  sasha,
  uma,
  viewer,
} from "./test-person-panel.tsx";

const idOf = (n: number) =>
  `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const robinId = idOf(1);
export const sashaId = idOf(2);
export const umaId = idOf(3);

export const people = [
  { ...robin, id: robinId },
  { ...sasha, id: sashaId },
  { ...uma, id: umaId },
];

export const message = (n: number, more: Partial<Message> = {}): Message => ({
  id: `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  authorName: "Fictional Author",
  own: false,
  postedAt: "2026-12-01T10:00:00.000Z",
  editedAt: null,
  body: `Fictional message ${String(n)}`,
  isNew: false,
  ...more,
});

export const page = (
  messages: readonly Message[],
  olderBefore = false,
): Discussion => ({ messages: [...messages], olderBefore, newerAfter: false });

export const sashasDiscussion = `/api/discussions/person/${sashaId}`;
export const personCounts = "/api/discussions/counts/person";

export const counted = (messages: number, fresh: number) => () =>
  Response.json({ counts: [{ id: sashaId, messages, new: fresh }] });

export const answered = (body: unknown) => () => Response.json(body);

export const refused =
  (error: string, status = 409) =>
  () =>
    Response.json({ error, worded: true }, { status });

// Sasha's details beside People, for a role that reads Person discussions, her discussion holding
// two messages, the newest new, and nobody else reading it.
export function discussionAnswers(
  more: Record<string, () => Response | Promise<Response>> = {},
) {
  return serverAnswers({
    "GET /api/session": viewer,
    "GET /api/people": peopleAnswer(people),
    "GET /api/lists": () => Response.json({ lists: [positions] }),
    "GET /api/unpublished": () => Response.json({ changes: [] }),
    "GET /api/org-chart": () =>
      Response.json({ people: chart, drafted: chart }),
    "GET /api/feature-teams": () => Response.json({ teams: [] }),
    ...Object.fromEntries(
      people.map(({ id }) => [
        `GET /api/people/${id}/timeline`,
        () => Response.json({ days: [] }),
      ]),
    ),
    [`GET ${personCounts}`]: counted(2, 1),
    [`GET ${sashasDiscussion}`]: answered(
      page([message(1), message(2, { isNew: true })]),
    ),
    [`PUT ${sashasDiscussion}/read`]: () => new Response(null, { status: 204 }),
    [`GET ${sashasDiscussion}/mentionable`]: answered({ accounts: [] }),
    ...more,
  });
}

// How many times the app asked for a path.
export const timesAsked = (
  fetch: { mock: { calls: unknown[][] } },
  path: string,
) => fetch.mock.calls.filter(([url]) => url === path).length;

export const openButton = () =>
  screen.getByRole("button", { name: "Open Discussion" });

export const discussionPanel = () =>
  screen.findByRole("region", { name: "Discussion" });

// Sasha's details, with her Discussion row read.
export async function showSasha() {
  const history = renderApp("/people?open=E2");
  await panel("Sasha Fictional");
  await waitFor(() => {
    expect(openButton()).toBeDefined();
  });
  return history;
}

// Sasha's discussion opened beside her details, its messages shown.
export async function openSashas() {
  const history = await showSasha();
  await userEvent.click(openButton());
  const opened = await discussionPanel();
  await screen.findByRole("list", { name: "Messages" });
  return { history, opened };
}

// Opens the editor and types a message in its Markdown view.
export async function typeMessage(words: string) {
  await userEvent.click(screen.getByRole("button", { name: "Add message" }));
  await userEvent.click(await screen.findByRole("radio", { name: "Markdown" }));
  await userEvent.type(
    screen.getByRole("textbox", { name: "Markdown" }),
    words,
  );
}
