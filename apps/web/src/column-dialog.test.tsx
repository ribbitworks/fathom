// SPDX-License-Identifier: Apache-2.0

// Tests for the column dialog: the types it offers on each table, and the names it refuses.

import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import {
  type ColumnTable,
  defaultClasses,
  plainTextNeeded,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { ColumnDialog, linkableTables } from "./column-dialog.tsx";
import { tablePlace } from "./column-places.ts";
import { show } from "./test-release-dialogs.tsx";
import { hours } from "./test-metrics-panel.tsx";

async function typesOn(table: ColumnTable): Promise<string[]> {
  show(() => (
    <ColumnDialog
      place={tablePlace(table)}
      fields={[]}
      order={[]}
      lists={[]}
      access={{
        permissions: ["people:view", "features:view"],
        dataClasses: defaultClasses,
      }}
      onSaved={() => undefined}
      onChanged={() => undefined}
      onCancel={() => undefined}
      onBusy={() => undefined}
    />
  ));
  await userEvent.click(screen.getByRole("combobox", { name: "Type" }));
  return (await screen.findAllByRole("option")).map(
    (option) => option.textContent,
  );
}

describe("the column dialog's types", () => {
  it("offer Record on People", async () => {
    expect(await typesOn("people")).toContain("Record");
  });

  it("leave out Record on Proposals, whose columns link to no table", async () => {
    const types = await typesOn("proposals");
    expect(types).not.toContain("Record");
    expect(types).toContain("Web link");
  });
});

describe("a new column's name", () => {
  const nameTyped = async (name: string) => {
    show(() => (
      <ColumnDialog
        place={tablePlace("people")}
        fields={[]}
        order={[]}
        lists={[]}
        access={{ permissions: ["people:view"], dataClasses: defaultClasses }}
        onSaved={() => undefined}
        onChanged={() => undefined}
        onCancel={() => undefined}
        onBusy={() => undefined}
      />
    ));
    await userEvent.click(screen.getByRole("textbox", { name: "Name" }));
    await userEvent.paste(name);
  };

  it("is refused under Name when it holds a character that turns the words after it round", async () => {
    await nameTyped("Due\u202Eetad");
    expect(screen.getByText(plainTextNeeded)).toBeTruthy();
  });

  it("is kept with a tab after it, which the server takes away", async () => {
    await nameTyped("Due\t");
    expect(screen.queryByText(plainTextNeeded)).toBeNull();
  });
});

describe("a saved column's dialog", () => {
  it("says under Type, turned off, why a column's type can't change", () => {
    show(() => (
      <ColumnDialog
        place={tablePlace("people")}
        field={hours}
        fields={[hours]}
        order={[]}
        lists={[]}
        access={{ permissions: ["people:view"], dataClasses: defaultClasses }}
        onSaved={() => undefined}
        onChanged={() => undefined}
        onCancel={() => undefined}
        onBusy={() => undefined}
      />
    ));
    const type = screen.getByRole("combobox", { name: "Type" });
    const reason = screen.getByText("A column's type cannot change");
    expect(type).toHaveProperty("disabled", true);
    expect(type.getAttribute("aria-describedby")).toContain(reason.id);
    expect(
      type.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("the tables a Record column may link to", () => {
  const personalReader = [
    "people:view",
    "hiring-plan:view",
    "personal:view",
  ] as const;

  it("judges Planned hires by the organization's classes", () => {
    // Given a role that sees Personal data but not Confidential data
    // Then it is offered Planned hires where the organization keeps the hiring plan Personal
    expect(
      linkableTables({
        permissions: personalReader,
        dataClasses: { ...defaultClasses, hiringPlan: "personal" },
      }),
    ).toEqual(["people", "planned_hires"]);
    // And not where the organization keeps it Confidential
    expect(
      linkableTables({
        permissions: personalReader,
        dataClasses: defaultClasses,
      }),
    ).toEqual(["people"]);
  });
});
