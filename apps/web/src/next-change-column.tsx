// SPDX-License-Identifier: Apache-2.0

// People's Next change column: the next day a person's timeline changes after the day shown, as a
// link to that day.

import { builtInColumnNames, type Person } from "@fathom/shared";
import { Anchor } from "@mantine/core";
import { formatDay } from "./day-formats.ts";
import { fieldColumn } from "./grid-columns.tsx";
import { focusCell } from "./link-field.tsx";
import { cellClasses } from "./page-styles.ts";
import type { Column } from "./people-grid.tsx";
import type { RowChange } from "./people-rows.ts";
import type { DayLink } from "./record-timeline.tsx";

// The day, as a link that shows People on it where the reader may choose that day. In a table, Tab
// moves between cells, so the link keeps focus on its cell; in a person's details it is reached with
// Tab.
function NextChangeDay({
  day,
  dayLink,
  inTable,
}: {
  day: string;
  dayLink: DayLink | undefined;
  inTable: boolean;
}) {
  const date = formatDay(day);
  const onShow = dayLink?.(day);
  if (onShow === undefined) return date;
  return (
    <Anchor
      component="button"
      type="button"
      inherit
      className={cellClasses.cellLink}
      {...(inTable ? { tabIndex: -1 } : {})}
      onClick={(event) => {
        if (inTable) focusCell(event);
        onShow();
      }}
    >
      {date}
    </Anchor>
  );
}

export function nextChangeColumn(dayLink: DayLink | undefined): Column {
  // A person a draft removes has a plain date, struck through with the rest of their row.
  const shown = (person: Person, inTable: boolean) =>
    typeof person.nextChange === "string" ? (
      <NextChangeDay
        day={person.nextChange}
        dayLink={person.draft?.action === "deleted" ? undefined : dayLink}
        inTable={inTable}
      />
    ) : undefined;
  return {
    ...fieldColumn<Person, RowChange>("nextChange", "date", {
      // Every built-in column is named.
      label: builtInColumnNames.get("nextChange") as string,
      required: false,
      choices: [],
      multiple: false,
      readOnly: true,
    }),
    content: (person) => shown(person, true),
    // A Live row's date is dimmed and opens nothing, as every live value is.
    liveContent: () => undefined,
    details: (person) => shown(person, false),
  };
}
