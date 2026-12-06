// SPDX-License-Identifier: Apache-2.0

// Tests that dropping a dragged choice moves it, the drop made as test-drag.ts sets out.

import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { drop as dropAt } from "./test-drag.ts";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";

vi.mock("@hello-pangea/dnd", async (importOriginal) =>
  (await import("./test-drag.ts")).withDropCaught(importOriginal),
);

const choice = (id: string, label: string) => ({
  id,
  label,
  description: "",
  retired: false,
});

async function openWithDrop() {
  const fetch = serverAnswers({
    "GET /api/session": () =>
      Response.json({
        ...fictionalUser,
        permissions: ["configuration:edit", "configuration:view"],
      }),
    "GET /api/lists": () =>
      Response.json({
        lists: [
          {
            id: "l1",
            keyNumber: 1,
            name: "Locations",
            description: "",
            visibility: "general",
            retired: false,
            choices: [choice("c1", "Kestrel Bay"), choice("c2", "Northmere")],
          },
        ],
      }),
    "PUT /api/lists/l1/choices/c1/position": () =>
      new Response(null, { status: 204 }),
  });
  renderApp("/lists/l1");
  await screen.findByRole("heading", { name: "Locations", level: 2 });
  const drop = (destination: number) => {
    dropAt("choices", "c1", 0, destination);
  };
  const moves = () =>
    fetch.mock.calls
      .filter(([url]) => url.endsWith("/position"))
      .map(([, init]) => init?.body);
  return { drop, moves };
}

describe("dropping a dragged choice", () => {
  it("moves it after the choice it lands below", async () => {
    const { drop, moves } = await openWithDrop();
    drop(1);
    await waitFor(() => {
      expect(moves()).toEqual([JSON.stringify({ after: "c2" })]);
    });
  });

  it("does nothing when it lands where it started", async () => {
    const { drop, moves } = await openWithDrop();
    drop(0);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(moves()).toEqual([]);
  });
});
