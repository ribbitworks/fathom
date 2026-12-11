// SPDX-License-Identifier: Apache-2.0

// People's Next change column: the next day a person's timeline changes after the day shown, as a
// link to that day.

import { builtInColumnNames, type Person } from "@fathom/shared";
import { Anchor, Menu } from "@mantine/core";
import { useLayoutEffect, useRef } from "react";
import { comingKeys } from "./coming-manager.tsx";
import { type HeldWords, isComingKey } from "./coming-values.tsx";
import { formatDay } from "./day-formats.ts";
import { focusSoon } from "./focus.ts";
import { fieldColumn } from "./grid-columns.tsx";
import { focusCell } from "./link-field.tsx";
import { cellClasses } from "./page-styles.ts";
import { personPanelTitleId } from "./person-editing.tsx";
import { type TimelineLinks, timelineWords } from "./person-timeline.tsx";
import { phraseText } from "./phrase.tsx";
import type { Column } from "./people-grid.tsx";
import type { RowChange } from "./people-rows.ts";
import type { DayLink } from "./record-timeline.tsx";

// In a person's details, a date followed to a day with no later change goes, so focus goes to the
// details' title rather than the page.
function useFocusKeptInDetails(inTable: boolean) {
  const link = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = link.current;
    return () => {
      if (!inTable && element !== null && element === document.activeElement)
        focusSoon(personPanelTitleId);
    };
  }, [inTable]);
  return link;
}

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
  const link = useFocusKeptInDetails(inTable);
  const date = formatDay(day);
  const onShow = dayLink?.(day);
  if (onShow === undefined) return date;
  return (
    <Anchor
      ref={link}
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

const noLink = () => undefined;
const unlinked: TimelineLinks = { person: noLink, team: noLink, hire: noLink };

// The change a person's draft makes, or takes away, that moves their next change, as the timeline
// words it, with its day, such as Reports to Ana Ruiz changed from Leo Park on Jan 4, 2027.
export function nextChangeDraftedWords(
  person: Person,
  columnWords?: HeldWords,
): string | undefined {
  const drafted = person.nextChangeDrafted;
  if (drafted === undefined) return undefined;
  const links =
    columnWords === undefined ? unlinked : { ...unlinked, column: columnWords };
  const words = `${phraseText(timelineWords(drafted.change, links))} on ${formatDay(drafted.day)}`;
  return drafted.change.draft?.removed === true
    ? `${words}, taken away`
    : words;
}

const isComingField = (key: string) =>
  comingKeys.includes(key) || isComingKey(key);

// A column with a coming value, such as Reports to, beside Next change: a draft changing only the
// coming value leaves the column's value as it is, and moves Next change instead, which marks it.
export const comingMarkedOnNextChange = (column: Column): Column =>
  column.changesWith === undefined
    ? column
    : {
        ...column,
        changesWith: column.changesWith.filter((key) => !isComingField(key)),
      };

export function nextChangeColumn(
  dayLink: DayLink | undefined,
  columnWords?: HeldWords,
): Column {
  // A person a draft removes has a plain date, struck through with the rest of their row.
  const linkOf = (person: Person) =>
    person.draft?.action === "deleted" ? undefined : dayLink;
  const shown = (person: Person, inTable: boolean) =>
    typeof person.nextChange === "string" ? (
      <NextChangeDay
        day={person.nextChange}
        dayLink={linkOf(person)}
        inTable={inTable}
      />
    ) : undefined;
  // Tab passes the cell's link by, so the row's menu follows it from the keyboard.
  const onShowOf = (person: Person) =>
    typeof person.nextChange === "string"
      ? linkOf(person)?.(person.nextChange)
      : undefined;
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
    draftedChange: (person) => nextChangeDraftedWords(person, columnWords),
    menuItem: (person) => {
      const onShow = onShowOf(person);
      return onShow === undefined ? null : (
        <Menu.Item onClick={onShow}>Open Next change</Menu.Item>
      );
    },
  };
}
