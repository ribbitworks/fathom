// SPDX-License-Identifier: Apache-2.0

// Tests of a person's draft on the People page from their details and their row: discarding it,
// submitting it, and Submit turned off while another's waiting draft holds it.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bodyOf,
  confirmDiscard,
  renderApp,
  rowActions,
  serverAnswers,
} from "./test-support.tsx";
import {
  editor,
  listsAnswer,
  site,
  role,
  avery,
  blake,
  order,
  savedAs,
  openPeople,
  draftOf,
} from "./test-people-page.tsx";
import { detailsItem } from "./test-menus.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a person's draft from their details and their row", () => {
  const changedName = draftOf({
    action: "changed",
    changed: ["preferredName"],
    live: { preferredName: "Avery Before", values: {} },
  });
  const itemsIn = (menu: HTMLElement) =>
    within(menu)
      .getAllByRole("menuitem")
      .map(({ textContent }) => textContent);

  it("discards a person's draft from the ⋯ in their details, offering what their row does", async () => {
    // Given a person with a draft, their details open beside People
    const fetch = serverAnswers({
      "GET /api/session": editor,
      "GET /api/people": () =>
        Response.json({
          people: [{ ...avery, draft: changedName }, blake],
          fields: [site, role],
          order,
        }),
      "GET /api/lists": listsAnswer,
      "DELETE /api/people/p1/draft": savedAs(),
    });
    renderApp("/people?open=E1");
    const details = await screen.findByRole("region", {
      name: "Avery Fictional",
    });

    // When the ⋯ in their details is opened
    await userEvent.click(
      within(details).getByRole("button", {
        name: "Actions for Avery Fictional",
      }),
    );

    // Then it offers what their row's menu does, but Show details, and discards the draft
    expect(itemsIn(await screen.findByRole("menu"))).toEqual([
      "Copy link",
      "Discard draft…",
      "Remove person",
    ]);
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Discard draft…" }),
    );
    await confirmDiscard();
    await waitFor(() => {
      expect(
        fetch.mock.calls
          .filter(([, init]) => init?.method === "DELETE")
          .map(([url]) => url),
      ).toEqual(["/api/people/p1/draft"]);
    });
  });

  it("publishes a person's unpublished draft from their row", async () => {
    // Given the user's own unpublished change to a person, which goes with no other
    const fetch = await openPeople({
      "GET /api/people": () =>
        Response.json({
          people: [
            { ...avery, draft: { ...changedName, unpublished: true } },
            blake,
          ],
          fields: [site, role],
          order,
        }),
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            {
              subject: "the person Avery Fictional",
              action: "changed",
              key: "person p1",
              linked: [],
            },
          ],
        }),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 1, left: 0 }),
    });

    // When Submit for approval… is chosen in their row's menu
    await userEvent.click(rowActions("Avery Fictional"));
    expect(itemsIn(await screen.findByRole("menu"))).toEqual([
      detailsItem,
      "Copy link",
      "Add to timeline",
      "Submit for approval…",
      "Discard private change",
      "Remove person",
    ]);
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Submit for approval…" }),
    );

    // Then the person's draft alone is published, and the notification says so
    expect(await screen.findByText("Submitted 1 change.")).toBeDefined();
    expect(
      (
        bodyOf(fetch, "POST", "/api/unpublished/publish") as {
          drafts: { people: string[] };
        }[]
      ).map(({ drafts }) => drafts.people),
    ).toEqual([["p1"]]);
  });

  it("turns Submit off in a person's row while another's waiting draft holds their change, saying whose", async () => {
    // Given the user's own change to a person, held by another account's waiting draft
    const fetch = await openPeople({
      "GET /api/people": () =>
        Response.json({
          people: [
            { ...avery, draft: { ...changedName, unpublished: true } },
            blake,
          ],
          fields: [site, role],
          order,
        }),
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            {
              subject: "the person Avery Fictional",
              action: "changed",
              key: "person p1",
              linked: [],
              heldBy: {
                names: ["Engineering Operations Manager"],
                submittedAt: "2026-12-11T10:00:00Z",
              },
            },
          ],
        }),
    });
    const why = "Engineering Operations Manager's draft is waiting.";

    // Then the changed value's ring says so in its tip
    const row = (await screen.findByText("Avery Fictional")).closest("tr");
    await waitFor(() => {
      expect(
        [...(row?.querySelectorAll("[data-tip]") ?? [])].some((marked) =>
          marked.getAttribute("data-tip")?.endsWith(`. ${why}`),
        ),
      ).toBe(true);
    });

    // And Submit for approval… in their row's menu is turned off, saying why under it
    await userEvent.click(rowActions("Avery Fictional"));
    const submit = await screen.findByRole("menuitem", {
      name: "Submit for approval…",
    });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    expect(
      document.getElementById(submit.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ).toBe(why);
    await userEvent.click(submit);
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toEqual([]);
  });
});
