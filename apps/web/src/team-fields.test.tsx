// SPDX-License-Identifier: Apache-2.0

// Tests for a Calculated team size's and end date's fields in the column dialog: the tables and
// roles offered them, the columns each list offers, and each field refused while empty.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import {
  type ColumnTable,
  defaultClasses,
  type Field,
  type Permission,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { ColumnDialog } from "./column-dialog.tsx";
import { tablePlace } from "./column-places.ts";
import { showsSpan } from "./team-fields.tsx";
import { show } from "./test-release-dialogs.tsx";

const plans: Permission[] = ["features:view", "configuration:view"];
const effort = {
  id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f70",
  name: "Fictional build effort",
  type: "effort",
} as Field;
const crew = {
  id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f71",
  name: "Fictional crew",
  type: "number",
} as Field;

function dialogOn(
  table: ColumnTable,
  permissions: readonly Permission[] = plans,
  fields: Field[] = [],
  editing?: Field,
) {
  show(() => (
    <ColumnDialog
      place={tablePlace(table)}
      {...(editing === undefined ? {} : { field: editing })}
      fields={fields}
      order={[]}
      lists={[]}
      access={{ permissions, dataClasses: defaultClasses }}
      onSaved={() => undefined}
      onChanged={() => undefined}
      onCancel={() => undefined}
      onBusy={() => undefined}
    />
  ));
  return document.body;
}

async function optionsOf(
  dialog: HTMLElement,
  label: string,
): Promise<(string | null)[]> {
  await userEvent.click(within(dialog).getByRole("combobox", { name: label }));
  return (await screen.findAllByRole("option")).map(
    ({ textContent }) => textContent,
  );
}

async function choose(dialog: HTMLElement, label: string, option: string) {
  await userEvent.click(within(dialog).getByRole("combobox", { name: label }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

const teamTypes = ["Calculated team size", "Calculated end date"];

describe("the team types in the column dialog", () => {
  it("are offered on Features to a role that sees the planning settings", async () => {
    const dialog = dialogOn("features");
    expect(await optionsOf(dialog, "Type")).toEqual(
      expect.arrayContaining(teamTypes),
    );
  });

  it("are not offered to a role that doesn't see the planning settings", async () => {
    const dialog = dialogOn("features", ["features:view"]);
    const types = await optionsOf(dialog, "Type");
    expect(types).not.toContain(teamTypes[0]);
    expect(types).not.toContain(teamTypes[1]);
  });

  it("are not offered on Customers, which shows no planning settings", async () => {
    const dialog = dialogOn("customers", plans, [effort]);
    expect(await optionsOf(dialog, "Type")).not.toContain(teamTypes[0]);
  });

  it("are offered on Projects only once it has an Effort column", async () => {
    expect(await optionsOf(dialogOn("projects"), "Type")).not.toContain(
      teamTypes[0],
    );
    document.body.replaceChildren();
    expect(
      await optionsOf(dialogOn("projects", plans, [effort]), "Type"),
    ).toContain(teamTypes[0]);
  });

  it("are offered on Proposals, whose own Effort is the features' total", async () => {
    expect(await optionsOf(dialogOn("proposals"), "Type")).toContain(
      teamTypes[0],
    );
  });
});

describe("a Calculated end date's fields", () => {
  it("offer the table's cycles, a fixed date and today as its Start", async () => {
    const dialog = dialogOn("features", plans, [effort, crew]);
    await choose(dialog, "Type", "Calculated end date");
    expect(await optionsOf(dialog, "Start")).toEqual(
      expect.arrayContaining([
        "Start cycle",
        "Target cycle",
        "A fixed date",
        "Today",
      ]),
    );
  });

  it("offer an activity's Start and Needed by as its Start", async () => {
    const dialog = dialogOn("activities", plans);
    await choose(dialog, "Type", "Calculated end date");
    expect(await optionsOf(dialog, "Start")).toEqual([
      "Start",
      "Needed by",
      "A fixed date",
      "Today",
    ]);
  });

  it("offer the Effort columns as its Effort, and Number columns or a fixed number as its Team size", async () => {
    const dialog = dialogOn("features", plans, [effort, crew]);
    await choose(dialog, "Type", "Calculated end date");
    expect(await optionsOf(dialog, "Effort")).toEqual(["Effort", effort.name]);
    await userEvent.keyboard("{Escape}");
    expect(await optionsOf(dialog, "Team size")).toEqual([
      crew.name,
      "A fixed number",
    ]);
  });

  it("name each field needed, then People needed and refused, once added", async () => {
    const dialog = dialogOn("features", plans, [effort]);
    await choose(dialog, "Type", "Calculated end date");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    expect(within(dialog).getByText("Start needed")).toBeDefined();
    expect(within(dialog).getByText("Effort needed")).toBeDefined();
    expect(within(dialog).getByText("Team size needed")).toBeDefined();

    await choose(dialog, "Team size", "A fixed number");
    expect(within(dialog).getByText("People needed")).toBeDefined();
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "People" }),
      "0",
    );
    expect(
      within(dialog).getByText("People needs to be a number above 0"),
    ).toBeDefined();
  });
});

describe("a Calculated team size's fields", () => {
  it("name its End needed beside its Start and Effort", async () => {
    const dialog = dialogOn("features");
    await choose(dialog, "Type", "Calculated team size");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    for (const label of ["Start", "End", "Effort"]) {
      expect(within(dialog).getByText(`${label} needed`)).toBeDefined();
    }
    expect(within(dialog).queryByLabelText("Team size")).toBeNull();
  });
});

const milestone = {
  id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f72",
  name: "Fictional milestone",
  type: "record",
  linkedTable: "milestones",
} as Field;
const shownOf = (id: string, name: string, lookupShows: string) =>
  ({
    id,
    name,
    type: "lookup",
    lookupVia: milestone.id,
    lookupShows,
  }) as Field;
const milestoneDay = shownOf(
  "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f73",
  "Milestone day",
  "date",
);
const milestoneName = shownOf(
  "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f74",
  "Milestone name",
  "name",
);
const kickOff = {
  id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f75",
  name: "Fictional kick-off",
  type: "date",
} as Field;
const removed = {
  id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f76",
  name: "Fictional removed",
  type: "date",
  draft: { action: "deleted" },
} as unknown as Field;

describe("the lookups a team size may work from", () => {
  const reviewed = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f77";
  const memo = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f78";
  const linked = [
    { id: reviewed, type: "date" },
    { id: memo, type: "text" },
  ] as Field[];

  it("are those showing a linked record's day, month or cycle", () => {
    const fields = [milestone];
    expect(showsSpan(milestoneDay, fields, [])).toBe(true);
    expect(showsSpan(milestoneName, fields, [])).toBe(false);
    expect(showsSpan(shownOf("l1", "", reviewed), fields, linked)).toBe(true);
    expect(showsSpan(shownOf("l2", "", memo), fields, linked)).toBe(false);
    expect(showsSpan(shownOf("l3", "", crew.id), fields, linked)).toBe(false);
  });

  it("aren't any without their Record column", async () => {
    expect(showsSpan(milestoneDay, [], [])).toBe(false);
    const dialog = dialogOn("features", plans, [milestoneDay]);
    await choose(dialog, "Type", "Calculated team size");
    expect(await optionsOf(dialog, "Start")).not.toContain(milestoneDay.name);
  });
});

describe("a Calculated team size's lists", () => {
  it("offer Date columns and lookups showing a day, leaving out a column being removed", async () => {
    const dialog = dialogOn("features", plans, [
      kickOff,
      removed,
      milestone,
      milestoneDay,
      milestoneName,
    ]);
    await choose(dialog, "Type", "Calculated team size");
    const offered = await optionsOf(dialog, "Start");
    expect(offered).toEqual(
      expect.arrayContaining([kickOff.name, milestoneDay.name]),
    );
    expect(offered).not.toContain(milestoneName.name);
    expect(offered).not.toContain(removed.name);
  });

  it("take a fixed date typed for the Start and End", async () => {
    const dialog = dialogOn("features");
    await choose(dialog, "Type", "Calculated team size");
    await choose(dialog, "Start", "A fixed date");
    await choose(dialog, "End", "A fixed date");
    await choose(dialog, "Effort", "Effort");
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Start date" }),
      "20270405",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "End date" }),
      "20270409",
    );
    expect(
      within(dialog).getByRole("textbox", { name: "End date" }),
    ).toHaveProperty("value", "2027-04-09");
  });

  it("leave out of each of Start and End the Date column chosen in the other, but never a fixed date or Today", async () => {
    // Given a table with two Date columns
    const handover = {
      id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7b",
      name: "Fictional handover",
      type: "date",
    } as Field;
    const dialog = dialogOn("features", plans, [kickOff, handover]);
    await choose(dialog, "Type", "Calculated team size");

    // When Kick-off is chosen as the Start
    await choose(dialog, "Start", kickOff.name);

    // Then End offers the other, a fixed date and Today, but not Kick-off
    const ends = await optionsOf(dialog, "End");
    expect(ends).toEqual(
      expect.arrayContaining([handover.name, "A fixed date", "Today"]),
    );
    expect(ends).not.toContain(kickOff.name);
    await userEvent.keyboard("{Escape}");

    // And once Handover is the End, Start no longer offers it
    await choose(dialog, "End", handover.name);
    const starts = await optionsOf(dialog, "Start");
    expect(starts).toContain(kickOff.name);
    expect(starts).not.toContain(handover.name);
  });

  it("leave out a column already working out from the one being changed", async () => {
    const needed = {
      id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f79",
      name: "Team needed",
      type: "calculated_team_size",
      calculation: {
        start: { column: kickOff.id },
        end: { column: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7a" },
        effort: { column: "estimateHours" },
      },
    } as Field;
    const finish = {
      id: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f7a",
      name: "Finish",
      type: "calculated_end_date",
      calculation: {
        start: { column: kickOff.id },
        effort: { column: "estimateHours" },
        team: { column: needed.id },
      },
    } as Field;
    const dialog = dialogOn(
      "features",
      plans,
      [kickOff, needed, finish],
      needed,
    );
    const offered = await optionsOf(dialog, "Start");
    expect(offered).toContain(kickOff.name);
    expect(offered).not.toContain(finish.name);
  });
});

describe("an Effort on Proposals", () => {
  it("is its own Effort, then the Effort columns added to it", async () => {
    const dialog = dialogOn("proposals", plans, [effort]);
    await choose(dialog, "Type", "Calculated end date");
    expect(await optionsOf(dialog, "Effort")).toEqual(["Effort", effort.name]);
  });
});

describe("a fixed team", () => {
  it("is taken once People is a number above 0", async () => {
    const dialog = dialogOn("features");
    await choose(dialog, "Type", "Calculated end date");
    await choose(dialog, "Team size", "A fixed number");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "People" }),
      "2.5",
    );
    expect(within(dialog).queryByText(/^People need/u)).toBeNull();
  });
});
