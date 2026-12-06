// SPDX-License-Identifier: Apache-2.0

// A key in a note, a message or a Web link cell, as the record it names: its key, then its name
// linked to the record, to a reader shown it, and its kind alone, dimmed, to one who isn't.

import {
  type RecordKeyOf,
  shownRecordKey,
  unseenKeyKinds,
} from "@fathom/shared";
import { Link } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import classes from "./record-key.module.css";
import { goLink } from "./record-links.ts";
import { useRecordName } from "./record-names.ts";

// What a link to a record takes from where it is drawn, such as a table's cell.
export interface RecordLinkProps {
  tabIndex?: number | undefined;
  onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  className?: string | undefined;
}

export function RecordKeyName({
  record,
  link = {},
}: {
  record: RecordKeyOf;
  link?: RecordLinkProps;
}) {
  const { data } = useRecordName(record);
  // Until the name comes, and if it never does, the key shows as typed.
  if (data === undefined) {
    return <span className={classes.shown}>{shownRecordKey(record)}</span>;
  }
  if (data.name === undefined) {
    return <span className={classes.unseen}>{unseenKeyKinds[data.kind]}</span>;
  }
  // Neither the key nor the space after it breaks, so a key never ends a line apart from its name.
  return (
    <>
      <span className={classes.whole}>{shownRecordKey(record)}</span>
      {"\u00a0"}
      <Link {...goLink(record)} {...link}>
        {data.name}
      </Link>
    </>
  );
}
