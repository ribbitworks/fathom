// SPDX-License-Identifier: Apache-2.0

// Tests for the top bar's Private going as soon as Submit is selected, with the server's answers
// simulated: it comes back when submitting fails or takes long, and an answer lost on the way is
// found out, so nothing is lost or submitted again.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const listed = (...names: string[]) =>
  Response.json({
    changes: names.map((name) => ({
      subject: name,
      action: "changed",
      key: `person ${name}`,
      linked: [],
    })),
  });

// Selects Submit, whose answer waits until it is given, with the changes the server then lists.
async function publishing(names: string[]) {
  let answer: (response: Response) => void = () => undefined;
  let lose: (error: Error) => void = () => undefined;
  let left: string[] | undefined = names;
  const fetch = serverAnswers({
    "GET /api/session": () =>
      Response.json({
        ...fictionalUser,
        permissions: ["people:view", "people:edit"],
      }),
    "GET /api/unpublished": () =>
      left === undefined ? Response.json({}, { status: 503 }) : listed(...left),
    "POST /api/unpublished/publish": () =>
      new Promise<Response>((resolve, reject) => {
        answer = resolve;
        lose = reject;
      }),
  });
  renderApp("/help/drafts");
  await userEvent.click(
    await screen.findByRole("button", { name: /^Private/ }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: /^Submit/ }),
  );
  return {
    fetch,
    list: (now: string[]) => {
      left = now;
    },
    answer: (response: Response, now = names) => {
      left = now;
      answer(response);
    },
    lose: (now: string[] | undefined) => {
      left = now;
      lose(new TypeError("Failed to fetch"));
    },
  };
}

const button = () => screen.queryByRole("button", { name: /^Private/ });

const gone = () =>
  waitFor(() => {
    expect(button()).toBeNull();
  });

describe("Private, once Submit is selected", () => {
  it("goes before the server answers, and stays gone once submitted", async () => {
    const { answer } = await publishing(["Kai"]);
    await gone();
    expect(screen.queryByText("Submitted 1 change.")).toBeNull();
    answer(Response.json({ total: 1, left: 0 }), []);
    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    expect(button()).toBeNull();
  });

  it("comes back with focus when the server refuses", async () => {
    const { answer } = await publishing(["Kai"]);
    await gone();
    answer(Response.json({ error: "No longer fits" }, { status: 409 }));
    expect(await screen.findByText("No longer fits")).toBeDefined();
    const back = await screen.findByRole("button", {
      name: "Private (1)",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(back);
    });
  });

  it("comes back with focus once a question about which value to keep is cancelled", async () => {
    const { answer } = await publishing(["Kai"]);
    await gone();
    answer(
      Response.json(
        {
          error: "Someone else changed some of these",
          going: ["person Kai"],
          conflicts: [],
          givenUp: [{ recordType: "person", recordId: "kai", subject: "Kai" }],
        },
        { status: 409 },
      ),
    );
    const question = await screen.findByRole("dialog", {
      name: "Submit 1 change?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Cancel" }),
    );
    const back = await screen.findByRole("button", {
      name: "Private (1)",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(back);
    });
  });

  it("comes back, busy, when submitting takes over a second", async () => {
    await publishing(["Kai"]);
    await gone();
    await waitFor(
      () => {
        expect(button()?.dataset["loading"]).toBe("true");
      },
      { timeout: 2000 },
    );
  });

  it("sends the request so that closing the page doesn't stop it", async () => {
    const { fetch } = await publishing(["Kai"]);
    const sent = fetch.mock.calls.find(
      ([url]) => url === "/api/unpublished/publish",
    );
    expect(sent?.[1]?.keepalive).toBe(true);
  });

  it("says what was submitted when the connection drops after the server submitted", async () => {
    const { fetch, lose } = await publishing(["Kai", "Noor"]);
    await gone();
    lose([]);
    expect(await screen.findByText("Submitted 2 changes.")).toBeDefined();
    expect(button()).toBeNull();
    expect(
      fetch.mock.calls.filter(([url]) => url === "/api/unpublished/publish"),
    ).toHaveLength(1);
  });

  it("comes back with every change when the connection drops before the server submitted", async () => {
    const { lose } = await publishing(["Kai", "Noor"]);
    await gone();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    lose(["Kai", "Noor"]);
    await vi.advanceTimersByTimeAsync(11_000);
    vi.useRealTimers();
    expect(
      await screen.findByText("Fathom could not submit the changes."),
    ).toBeDefined();
    expect(
      await screen.findByRole("button", { name: "Private (2)" }),
    ).toBeDefined();
  });

  it("waits for a submit still running when its connection drops", async () => {
    const { lose, list } = await publishing(["Kai", "Noor"]);
    await gone();
    lose(["Kai", "Noor"]);
    await waitFor(
      () => {
        expect(button()?.dataset["loading"]).toBe("true");
      },
      { timeout: 2000 },
    );
    expect(
      screen.queryByText("Fathom could not submit the changes."),
    ).toBeNull();
    list([]);
    expect(
      await screen.findByText("Submitted 2 changes.", {}, { timeout: 3000 }),
    ).toBeDefined();
    expect(button()).toBeNull();
  });

  it("finds out once the connection is back, when the changes can't be read at first", async () => {
    const { lose, list } = await publishing(["Kai", "Noor"]);
    await gone();
    lose(undefined);
    await waitFor(
      () => {
        expect(button()?.dataset["loading"]).toBe("true");
      },
      { timeout: 2000 },
    );
    list([]);
    expect(
      await screen.findByText("Submitted 2 changes.", {}, { timeout: 3000 }),
    ).toBeDefined();
  });
});
