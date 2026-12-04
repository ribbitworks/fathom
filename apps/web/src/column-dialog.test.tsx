// SPDX-License-Identifier: Apache-2.0

// Tests for the types the column dialog offers on each table.

import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ColumnTable } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { ColumnDialog } from "./column-dialog.tsx";
import { tablePlace } from "./column-places.ts";
import { show } from "./test-release-dialogs.tsx";

async function typesOn(table: ColumnTable): Promise<string[]> {
  show(() => (
    <ColumnDialog
      place={tablePlace(table)}
      fields={[]}
      lists={[]}
      permissions={["people:view", "features:view"]}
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
