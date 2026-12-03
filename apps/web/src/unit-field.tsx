// SPDX-License-Identifier: Apache-2.0

// A number in a form or panel, with the units to enter it in in a menu beside its field.

import { Group, NativeSelect } from "@mantine/core";
import type { FocusEventHandler, KeyboardEventHandler, ReactNode } from "react";
import classes from "./record-details.module.css";

export function UnitField({
  field,
  label,
  unit,
  units,
  onUnit,
  onBlur,
  onKeyDown,
}: {
  field: ReactNode;
  // The field's label, which names the menu.
  label: string;
  unit: string;
  units: readonly { value: string; label: string }[];
  onUnit: (unit: string) => void;
  onBlur?: FocusEventHandler<HTMLDivElement> | undefined;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement> | undefined;
}) {
  return (
    <Group
      gap={6}
      wrap="nowrap"
      align="flex-start"
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <div className={classes.unitField}>{field}</div>
      <NativeSelect
        size="sm"
        aria-label={`${label} unit`}
        value={unit}
        data={units}
        onChange={(event) => {
          onUnit(event.currentTarget.value);
        }}
      />
    </Group>
  );
}
