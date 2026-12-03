// SPDX-License-Identifier: Apache-2.0

// Tests for a milestone's values in the columns added to Milestones, in the dialog that adds or
// changes it from its project's details.

import { noColumnValues } from "@fathom/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnsOf, lists, size } from "./test-feature-columns.tsx";
import {
  addingAnswer,
  milestone,
  milestoneId,
  openPage,
  plan,
  project,
  projectId,
  saved,
  sent,
  sentTo,
} from "./test-projects-page.tsx";
import { recordDraft } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const column = (
  end: string,
  name: string,
  type: "text" | "number" | "link" | "note" | "effort" | "duration",
  more: object = {},
) => ({
  ...size,
  id: `10000000-0000-4000-8000-0000000000${end}`,
  name,
  type,
  listId: null,
  visibility: "general" as const,
  table: "milestones" as const,
  ...more,
});
const gate = column("e1", "Fictional Gate", "text", { required: true });
const cost = column("e2", "Fictional Cost", "number");
const site = column("e3", "Fictional Site", "link");
const brief = column("e4", "Fictional Brief", "note");
const setUp = column("e5", "Fictional Set-up", "effort");
const float = column("e6", "Fictional Float", "duration", { unit: "d" });
const conversions = {
  "GET /api/effort-conversions": () =>
    Response.json({ hoursPerDay: 8, daysPerWeek: 5, daysPerMonth: 20 }),
};

const withColumns = (
  fields: Parameters<typeof columnsOf>[0],
  more: Parameters<typeof milestone>[0] = {},
) =>
  plan({
    projects: [project({ milestones: [milestone(more)] })],
    milestoneColumns: columnsOf(fields),
  });

const planEditor = ["plan:view", "plan:edit", "people:view"];
const changePath = `PUT /api/projects/${projectId}/milestones/${milestoneId}`;

const openDetails = (
  start: ReturnType<typeof plan>,
  more: object = {},
  view = "",
) =>
  openPage(
    `/projects?open=${projectId}${view}`,
    start,
    { "GET /api/lists": lists, ...more },
    planEditor,
  );

const newMilestone = async () => {
  await userEvent.click(
    await screen.findByRole("button", { name: "Add milestone" }),
  );
  return within(await screen.findByRole("dialog", { name: "New milestone" }));
};

const editMilestone = async () => {
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Actions for Fictional Kickoff",
    }),
  );
  await userEvent.click(await screen.findByRole("menuitem", { name: "Edit…" }));
  return within(await screen.findByRole("dialog", { name: "Edit milestone" }));
};

describe("a milestone's values in added columns, in its project's details", () => {
  it("are asked for under Columns, and added with it", async () => {
    // Given New milestone, with a column that must be filled in
    const { fetch } = await openDetails(withColumns([gate]), {
      "POST /api/milestones": addingAnswer(() => withColumns([gate])),
    });
    const dialog = await newMilestone();
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Name/ }),
      "Pilot",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Date/ }),
      "20300315",
    );
    const add = dialog.getByRole("button", { name: "Add milestone" });

    // When it is added without the value
    await userEvent.click(add);

    // Then it is refused under its row, with focus in it and nothing sent
    const columns = dialog.getByRole("region", { name: "Columns" });
    expect(
      await within(columns).findByText("Fictional Gate needed"),
    ).toBeDefined();
    const field = within(columns).getByRole("textbox", {
      name: "Fictional Gate",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    expect(sentTo(fetch)).not.toContain("POST /api/milestones");

    // And once typed, Enter adds it with the value
    await userEvent.type(field, "Design signed{Enter}");
    await waitFor(() => {
      expect(sent(fetch, "POST /api/milestones")).toEqual([
        {
          records: [
            {
              name: "Pilot",
              date: "2030-03-15",
              customerDelivery: false,
              values: {},
              ...noColumnValues(),
              texts: { [gate.id]: "Design signed" },
              projectId,
            },
          ],
        },
      ]);
    });
  });

  it("are refused after its own fields, which take focus first", async () => {
    await openDetails(withColumns([gate]));
    const dialog = await newMilestone();
    await userEvent.click(
      dialog.getByRole("button", { name: "Add milestone" }),
    );
    expect(await dialog.findByText("Name needed")).toBeDefined();
    expect(await dialog.findByText("Fictional Gate needed")).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        dialog.getByRole("textbox", { name: /^Name/ }),
      );
    });
  });

  it("send only those changed, one emptied included", async () => {
    // Given a milestone with a number, a link and an effort
    const start = withColumns([cost, site, setUp], {
      numbers: { [cost.id]: 12 },
      links: { [site.id]: { address: "https://example.test", text: "Site" } },
      efforts: { [setUp.id]: 20 },
    });
    const { fetch } = await openDetails(start, {
      [changePath]: saved(() => start),
      ...conversions,
    });
    const dialog = await editMilestone();
    const number = dialog.getByRole("textbox", { name: "Fictional Cost" });
    expect((number as HTMLInputElement).value).toBe("12");

    // When the number is emptied and it is saved
    await userEvent.clear(number);
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    // Then the request names the number alone
    await waitFor(() => {
      expect(sent(fetch, changePath)).toEqual([
        {
          name: "Fictional Kickoff",
          date: "2030-03-15",
          customerDelivery: true,
          values: {},
          ...noColumnValues(),
          numbers: { [cost.id]: null },
        },
      ]);
    });
  });

  it("are saved as an effort and a length typed in the units chosen", async () => {
    // Given a milestone with no effort or length
    const start = withColumns([setUp, float]);
    const { fetch } = await openDetails(start, {
      [changePath]: saved(() => start),
      ...conversions,
    });
    const dialog = await editMilestone();

    // When 3 person-days and 2 months are entered and saved
    await userEvent.selectOptions(
      await dialog.findByRole("combobox", { name: "Fictional Set-up unit" }),
      "person-days",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Fictional Set-up/ }),
      "3",
    );
    await userEvent.selectOptions(
      dialog.getByRole("combobox", { name: "Fictional Float unit" }),
      "mo",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Fictional Float/ }),
      "2",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    // Then the effort is sent in hours, and the length as typed
    await waitFor(() => {
      expect(sent(fetch, changePath)).toEqual([
        expect.objectContaining({
          efforts: { [setUp.id]: 24 },
          durations: { [float.id]: { amount: 2, unit: "mo" } },
        }),
      ]);
    });
  });

  it("are saved once, however often Enter is pressed, and again after a failure", async () => {
    // Given New milestone filled in, with a server that fails its first answer
    let answer: (response: Response) => void = () => undefined;
    const { fetch } = await openDetails(withColumns([cost]), {
      "POST /api/milestones": () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    const dialog = await newMilestone();
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Name/ }),
      "Pilot",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Date/ }),
      "20300315",
    );
    const requests = () =>
      sentTo(fetch).filter((one) => one === "POST /api/milestones").length;

    // When Enter is pressed twice in an added field
    const field = dialog.getByRole("textbox", { name: "Fictional Cost" });
    await userEvent.type(field, "5{Enter}{Enter}");

    // Then one request is sent
    await waitFor(() => {
      expect(requests()).toBe(1);
    });
    await userEvent.type(field, "{Enter}");
    expect(requests()).toBe(1);

    // And once it fails, Enter sends it again
    answer(new Response(null, { status: 500 }));
    await dialog.findByRole("alert");
    await userEvent.type(field, "{Enter}");
    await waitFor(() => {
      expect(requests()).toBe(2);
    });
  });

  it("read as live under Drafts applied where their draft was rejected", async () => {
    // Given a milestone whose drafted number was rejected
    await openDetails(
      withColumns([cost], {
        numbers: { [cost.id]: 99 },
        draft: {
          ...recordDraft({ changed: [cost.id], state: "rejected" }),
          live: { values: {}, numbers: { [cost.id]: 12 } } as never,
        },
      }),
      {},
      "&show=drafts",
    );

    // When it is opened to be changed
    const dialog = await editMilestone();

    // Then its live number shows
    expect(
      dialog.getByRole<HTMLInputElement>("textbox", { name: "Fictional Cost" })
        .value,
    ).toBe("12");
  });

  it("are lost only once Discard is chosen", async () => {
    // Given New milestone with a number typed
    await openDetails(withColumns([cost]));
    const dialog = await newMilestone();
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Fictional Cost" }),
      "5",
    );

    // When Cancel is chosen
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    // Then it asks first, and Discard closes the dialog
    const question = await screen.findByRole("dialog", {
      name: "Discard the new milestone?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("are asked about where one was refused, as Cancel or a second Esc leaves", async () => {
    // Given New milestone with words typed in a number
    await openDetails(withColumns([cost]));
    const dialog = await newMilestone();
    const field = dialog.getByRole("textbox", { name: "Fictional Cost" });
    await userEvent.type(field, "many");
    const name = "Discard the new milestone?";

    // When Esc is pressed, then they are refused, with the dialog still open
    await userEvent.keyboard("{Escape}");
    expect(
      await dialog.findByText(/^Type a number for Fictional Cost/),
    ).toBeDefined();

    // And a second Esc asks first, as Cancel does
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(await screen.findByRole("dialog", { name })).getByRole("button", {
        name: "Keep adding",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name })).toBeNull();
    });
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("dialog", { name })).toBeDefined();
  });

  it("are asked about where the dialog's × is chosen as one is being taken", async () => {
    // Given New milestone with a number typed as the only change
    await openDetails(withColumns([cost]));
    const dialog = await newMilestone();
    const field = dialog.getByRole("textbox", { name: "Fictional Cost" });
    await userEvent.type(field, "3");

    // When × is chosen before the page is drawn with it, as a tap does
    const close = within(dialog.getByRole("banner")).getByRole("button");
    act(() => {
      field.blur();
      close.click();
    });

    // Then it asks, rather than losing the number
    expect(
      await screen.findByRole("dialog", { name: "Discard the new milestone?" }),
    ).toBeDefined();
  });

  it("leave notes to the Milestones tab, saying so where one is needed", async () => {
    const { fetch } = await openDetails(
      withColumns([cost, { ...brief, required: true }]),
    );
    const dialog = await newMilestone();
    expect(dialog.queryByText("Fictional Brief")).toBeNull();
    const add = dialog.getByRole<HTMLButtonElement>("button", {
      name: "Add milestone",
    });
    expect(add.disabled).toBe(true);
    expect(
      dialog.getByText(
        "Fictional Brief is needed. Notes are added on the Milestones tab.",
      ),
    ).toBeDefined();

    // And Enter in an added field sends nothing, as the button is off
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Name/ }),
      "Pilot",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: /^Date/ }),
      "20300315",
    );
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Fictional Cost" }),
      "5{Enter}",
    );
    expect(sentTo(fetch)).not.toContain("POST /api/milestones");
  });

  it("keep a link's own form to itself, and wait while it's unfinished", async () => {
    // Given a milestone's link opened to be changed
    const start = withColumns([site]);
    const { fetch } = await openDetails(start, {
      [changePath]: saved(() => start),
    });
    const dialog = await editMilestone();
    const openLink = () =>
      userEvent.click(
        dialog.getByRole("button", { name: "Change Fictional Site" }),
      );
    const address = () => screen.findByRole("textbox", { name: "Address" });
    await openLink();

    // When Enter finishes it
    await userEvent.type(await address(), "https://example.test/site{Enter}");

    // Then the dialog holds it, saving nothing yet
    expect(await dialog.findByRole("link", { name: /example/ })).toBeDefined();
    expect(sentTo(fetch)).not.toContain(changePath);

    // And an address that won't do isn't saved over it
    await openLink();
    await userEvent.clear(await address());
    await userEvent.type(await address(), "nowhere");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(await address()).toBeDefined();
    expect(sentTo(fetch)).not.toContain(changePath);
  });

  it("are asked about as Esc leaves Edit milestone with one changed", async () => {
    await openDetails(withColumns([cost], { numbers: { [cost.id]: 12 } }));
    const dialog = await editMilestone();
    await userEvent.type(
      dialog.getByRole("textbox", { name: "Fictional Cost" }),
      "5{Tab}",
    );
    await userEvent.keyboard("{Escape}");
    expect(
      await screen.findByRole("dialog", {
        name: "Discard changes to the milestone?",
      }),
    ).toBeDefined();
  });
});
