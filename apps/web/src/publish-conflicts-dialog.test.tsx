// SPDX-License-Identifier: Apache-2.0

// Tests for the question publishing asks when someone else changed some of the changes since, with
// the server's answers simulated: both sides of each value, Publish turned off until one is kept of
// each, the sides kept sent back, and the changes given up named.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, fictionalUser, wholeText } from "./test-support.tsx";
import { ownChangeTo, submitAllOnDrafts } from "./test-drafts-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const editor = () =>
  Response.json({
    ...fictionalUser,
    permissions: ["people:view", "people:edit"],
  });

const changes = () =>
  Response.json({
    changes: [
      {
        subject: "Kai Lindqvist",
        action: "changed",
        key: "person kai",
        linked: [],
      },
      {
        subject: "Noor Haddad",
        action: "created",
        key: "person noor",
        linked: [],
      },
    ],
  });

const clash = {
  recordType: "person",
  recordId: "kai",
  subject: "Kai Lindqvist",
  field: "value:site",
  mine: {
    field: "value",
    column: "Site",
    oldValue: "Leeds",
    newValue: "Lisbon",
  },
  theirs: {
    field: "value",
    column: "Site",
    oldValue: "Leeds",
    newValue: "Porto",
  },
  state: "waiting",
  by: "Ana Brandt",
  token: "t1",
};

const refused = (details: object) => () =>
  Response.json(
    {
      worded: true,
      error:
        "Someone else changed some of these since. Choose which to keep, then submit again.",
      going: ["person kai", "person noor"],
      ...details,
    },
    { status: 409 },
  );

// Answers each publish in turn: those given, then the last again.
function inTurn(answers: (() => Response)[]) {
  let sent = 0;
  return () => {
    const answer = answers[
      Math.min(sent, answers.length - 1)
    ] as () => Response;
    sent += 1;
    return answer();
  };
}

const people = [
  ownChangeTo("kai", "Kai Lindqvist"),
  ownChangeTo("noor", "Noor Haddad"),
];

async function publish(answers: (() => Response)[]) {
  const { fetch } = await submitAllOnDrafts(people, {
    "GET /api/session": editor,
    "GET /api/unpublished": changes,
    "POST /api/unpublished/publish": inTurn(answers),
  });
  return fetch;
}

async function publishing(answers: (() => Response)[]) {
  const fetch = await publish(answers);
  return {
    fetch,
    dialog: await screen.findByRole("dialog", { name: "Submit 2 changes?" }),
  };
}

const published = () => Response.json({ total: 2, left: 0 });

describe("publishing over a value someone else changed since", () => {
  it("asks once about a value and its day, and sends the one side kept", async () => {
    // Given a clash over a site and the day it holds from
    const from = (newValue: string) => ({
      field: "valueFrom",
      column: "Site",
      oldValue: null,
      newValue,
    });
    const beside = [{ mine: from("2025-03-01"), theirs: from("2026-02-01") }];
    const { fetch, dialog } = await publishing([
      refused({ conflicts: [{ ...clash, beside }] }),
      published,
    ]);

    // When the side from the other day is kept
    const sides = within(dialog).getByRole("radiogroup", {
      name: "Site of Kai Lindqvist",
    });
    within(sides).getByRole("radio", { name: /Lisbon on Mar\s1,\s2025/u });
    const user = userEvent.setup();
    await user.click(
      within(sides).getByRole("radio", { name: /Porto on Feb\s1,\s2026/u }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Submit 2 changes" }),
    );

    // Then one answer keeps it all
    await waitFor(() => {
      expect(
        bodyOf(fetch, "POST", "/api/unpublished/publish").at(-1),
      ).toMatchObject({
        resolutions: [{ field: "value:site", keep: "theirs", token: "t1" }],
      });
    });
  });

  it("shows both values, and waits until one is kept", async () => {
    const { dialog } = await publishing([refused({ conflicts: [clash] })]);
    expect(
      within(dialog).getByText(
        wholeText(
          "Ana Brandt also changed Kai Lindqvist's Site. It was Leeds.",
        ),
      ),
    ).toBeDefined();
    const sides = within(dialog).getByRole("radiogroup", {
      name: "Site of Kai Lindqvist",
    });
    expect(within(sides).getByText("Lisbon")).toBeDefined();
    expect(within(sides).getByText("Private")).toBeDefined();
    expect(within(sides).getByText("Porto")).toBeDefined();
    expect(within(sides).getByText("Ana Brandt, waiting")).toBeDefined();
    expect(
      within(dialog).getByText(wholeText("Added Noor Haddad")),
    ).toBeDefined();
    const publish = within(dialog).getByRole("button", {
      name: "Submit 2 changes",
    });
    expect(publish).toHaveProperty("disabled", true);
    expect(
      within(dialog)
        .getByText(wholeText("First choose which to keep for Site"))
        .getAttribute("id"),
    ).toBe(publish.getAttribute("aria-describedby"));
    expect(
      within(dialog).getByText("Site", { selector: "strong" }),
    ).toBeDefined();
  });

  it("sends the value kept, and publishes", async () => {
    const { fetch, dialog } = await publishing([
      refused({ conflicts: [clash] }),
      published,
    ]);
    await userEvent.click(within(dialog).getByText("Porto"));
    const publish = within(dialog).getByRole("button", {
      name: "Submit 2 changes",
    });
    expect(publish).toHaveProperty("disabled", false);
    await userEvent.click(publish);
    expect(await screen.findByText("Submitted 2 changes.")).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish").at(-1)).toEqual({
      drafts: {
        people: ["kai", "noor"],
        plannedHires: [],
        featureTeams: [],
        lists: [],
        choices: [],
        orders: [],
        columns: [],
        records: [],
      },
      resolutions: [
        {
          recordType: "person",
          recordId: "kai",
          field: "value:site",
          keep: "theirs",
          token: "t1",
        },
      ],
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("asks again for a value changed again, keeping the rest", async () => {
    const other = {
      ...clash,
      recordId: "lee",
      subject: "Lee Park",
      token: "t3",
    };
    const { fetch, dialog } = await publishing([
      refused({ conflicts: [clash, other] }),
      refused({ conflicts: [{ ...clash, token: "t2" }, other] }),
      published,
    ]);
    await userEvent.click(
      within(
        within(dialog).getByRole("radiogroup", {
          name: "Site of Kai Lindqvist",
        }),
      ).getByText("Lisbon"),
    );
    await userEvent.click(
      within(
        within(dialog).getByRole("radiogroup", { name: "Site of Lee Park" }),
      ).getByText("Porto"),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit 2 changes" }),
    );
    expect(
      await within(dialog).findByText(
        wholeText("First choose which to keep for Site"),
      ),
    ).toBeDefined();
    expect(
      within(
        within(dialog).getByRole("radiogroup", { name: "Site of Lee Park" }),
      ).getByRole("radio", { name: /Porto/u }),
    ).toHaveProperty("checked", true);

    // Then both sides are sent once the changed one is chosen again
    await userEvent.click(
      within(
        within(dialog).getByRole("radiogroup", {
          name: "Site of Kai Lindqvist",
        }),
      ).getByText("Lisbon"),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit 2 changes" }),
    );
    expect(await screen.findByText("Submitted 2 changes.")).toBeDefined();
    expect(
      bodyOf(fetch, "POST", "/api/unpublished/publish").at(-1),
    ).toMatchObject({
      resolutions: [
        { recordId: "kai", keep: "mine", token: "t2" },
        { recordId: "lee", keep: "theirs", token: "t3" },
      ],
    });
  });

  it("names the changes given up, and cancels keeping everything", async () => {
    const { fetch, dialog } = await publishing([
      refused({
        conflicts: [clash],
        givenUp: [
          { recordType: "person", recordId: "mo", subject: "Mo Ellis" },
        ],
      }),
    ]);
    expect(
      within(dialog).getByText(
        "Mo Ellis: the change was given up, since someone else changed it and this role can't see it.",
      ),
    ).toBeDefined();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodyOf(fetch, "POST", "/api/unpublished/publish")).toHaveLength(1);
  });

  it("asks about a record someone else removed", async () => {
    const { dialog } = await publishing([
      refused({
        conflicts: [
          {
            recordType: "person",
            recordId: "kai",
            subject: "Kai Lindqvist",
            removedBy: "theirs",
            state: "live",
            by: "Ana Brandt",
            token: "t1",
          },
        ],
      }),
    ]);
    expect(
      within(dialog).getByText("Ana Brandt removed Kai Lindqvist."),
    ).toBeDefined();
    const sides = within(dialog).getByRole("radiogroup", {
      name: "Kai Lindqvist",
    });
    expect(within(sides).getByText("Removed")).toBeDefined();
    expect(within(sides).getByText("Ana Brandt, live")).toBeDefined();
    expect(within(sides).getByText("Changed")).toBeDefined();
    expect(
      within(dialog).getByText("First choose which to keep"),
    ).toBeDefined();
  });

  it("names a refusal about anything else in a notification", async () => {
    await publish([
      () =>
        Response.json(
          {
            worded: true,
            error: "The list Sites: This list's choices have drafts",
          },
          { status: 409 },
        ),
    ]);
    expect(
      await screen.findByText(
        "The list Sites: This list's choices have drafts",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the question open with the reason when publishing fails while asking", async () => {
    const { dialog } = await publishing([
      refused({ conflicts: [clash] }),
      () => Response.json({}, { status: 500 }),
    ]);
    await userEvent.click(within(dialog).getByText("Porto"));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit 2 changes" }),
    );
    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "Fathom could not submit the changes.",
    );
  });

  it("says so when the changes can't be read again to ask", async () => {
    await submitAllOnDrafts(people, {
      "GET /api/session": editor,
      "GET /api/unpublished": inTurn([
        changes,
        () => Response.json({}, { status: 500 }),
      ]),
      "POST /api/unpublished/publish": refused({ conflicts: [clash] }),
    });
    expect(
      await screen.findByText("Fathom could not submit the changes."),
    ).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names changes given up when publishing without asking", async () => {
    await publish([
      () =>
        Response.json({
          total: 2,
          left: 0,
          givenUp: [
            { recordType: "person", recordId: "mo", subject: "Mo Ellis" },
          ],
        }),
    ]);
    expect(
      await screen.findByText(
        "Submitted 2 changes. 1 value was given up, since someone else changed it and this role can't see it.",
      ),
    ).toBeDefined();
  });
});
