// SPDX-License-Identifier: Apache-2.0

// Tests for a dialog's form with a record's values in added columns: what it opens with, what it
// saves, and when it doesn't.

import type { Field, PlanColumns } from "@fathom/shared";
import { Button, MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { useAddedFields } from "./added-fields.tsx";
import { DialogForm } from "./dialog-form.tsx";
import type { CellRecord } from "./record-table.ts";
import { noPlanColumns, testTheme } from "./test-support.tsx";

const field = (id: string, name: string, type: Field["type"]): Field => ({
  id,
  keyNumber: 1,
  name,
  type,
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
});
const theme = field("f1", "Theme", "text");
const spec = field("f2", "Spec", "link");
const notes = { ...field("f3", "Background", "note"), required: true };

const columns = (...fields: Field[]): PlanColumns => ({
  ...noPlanColumns,
  fields,
});

function Form({
  added,
  record,
  saving = false,
  onSave,
}: {
  added: PlanColumns;
  record?: CellRecord;
  saving?: boolean;
  onSave: (change: object) => void;
}) {
  const fields = useAddedFields({
    added,
    record,
    notesOn: "the Fictional tab",
  });
  return (
    <DialogForm
      added={fields}
      saving={saving}
      refused={false}
      onTried={vi.fn()}
      onSave={() => {
        onSave(fields.change());
      }}
      actions={
        <>
          {fields.turnedOff}
          <Button type="submit">Save</Button>
        </>
      }
    >
      Fictional fields
    </DialogForm>
  );
}

const show = (props: Omit<Parameters<typeof Form>[0], "onSave">) => {
  const onSave = vi.fn();
  render(
    <MantineProvider theme={testTheme}>
      <Form {...props} onSave={onSave} />
    </MantineProvider>,
  );
  return onSave;
};

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });

it("opens with a record's values, and saves only those changed", async () => {
  const onSave = show({
    added: columns(theme, field("f4", "Owner", "text")),
    record: {
      id: "r1",
      values: {},
      links: {},
      texts: { f1: "Faster search", f4: "Priya" },
    },
  });
  expect([box("Theme").value, box("Owner").value]).toEqual([
    "Faster search",
    "Priya",
  ]);

  await userEvent.clear(box("Theme"));
  await userEvent.type(box("Theme"), "Quieter alerts{Enter}");

  expect(onSave.mock.calls).toEqual([
    [expect.objectContaining({ texts: { f1: "Quieter alerts" } })],
  ]);
});

it("doesn't save again by Enter while a save is under way", async () => {
  const onSave = show({ added: columns(theme), saving: true });

  await userEvent.type(box("Theme"), "Quieter alerts{Enter}");

  expect(onSave).not.toHaveBeenCalled();
});

it("says where a required note is added, and doesn't save without it, by Enter either", async () => {
  const onSave = show({ added: columns(theme, notes) });
  expect(
    screen.getByText(
      "Background is needed. Notes are added on the Fictional tab.",
      { exact: false },
    ),
  ).toBeDefined();

  await userEvent.type(box("Theme"), "Quieter alerts{Enter}");

  expect(onSave).not.toHaveBeenCalled();
});

it("keeps a link's own form from saving the dialog's", async () => {
  const onSave = show({ added: columns(spec) });
  await userEvent.click(screen.getByRole("button", { name: "Change Spec" }));
  const form = await screen.findByRole("form", { name: "Spec" });

  await userEvent.type(
    within(form).getByRole("textbox", { name: "Address" }),
    "example.com{Enter}",
  );

  expect(await screen.findByText("example.com")).toBeDefined();
  expect(onSave).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onSave).toHaveBeenCalledTimes(1);
});
