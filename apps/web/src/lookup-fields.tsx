// SPDX-License-Identifier: Apache-2.0

// The fields that set a lookup column: the Record column it follows, and the column of the linked
// table it shows.

import {
  addedColumnsOfLinked,
  builtInShownTier,
  type ClassAccess,
  columnClass,
  type Field,
  type LinkedTable,
  type List,
  lookupShowable,
  mostSensitive,
  removedWhenApplied,
  seesClass,
  type Tier,
} from "@fathom/shared";
import { Select } from "@mantine/core";
import { useState } from "react";
import { useLinkedFields } from "./linkable-reads.ts";
import { liveFields } from "./live-records.ts";
import { wholeList } from "./theme.ts";

// A column a lookup may show, with the class it is read at.
export interface ShownChoice {
  value: string;
  label: string;
  tier: Tier;
}

export interface LookupPicks {
  via: string | null;
  shows: string | null;
}

// The added columns of each table whose records a Record column may link to, as the page has read
// them.
export type LinkedFields = (table: LinkedTable) => readonly Field[];

const neverShown: ReadonlySet<Field["type"]> = new Set(["record", "lookup"]);

// The Record columns a lookup may follow: the table's own, but those a draft removes.
export const recordColumnsOf = (fields: readonly Field[]): Field[] =>
  fields.filter(
    (field) =>
      field.type === "record" &&
      field.linkedTable != null &&
      !removedWhenApplied(field),
  );

// The columns a lookup through a Record column to the table may show: its built-in columns, then
// its added columns but Record and lookup ones, each with its class, of those the role sees.
export function showableOf(
  table: LinkedTable,
  linkedFields: readonly Field[],
  lists: readonly List[],
  { permissions, dataClasses }: ClassAccess,
): ShownChoice[] {
  const listClass = (key: string) =>
    lists.find(({ builtIn }) => builtIn === key)?.visibility ?? "general";
  const tiers = {
    positionTier: listClass("positions"),
    stateTier: listClass("hiring-states"),
    dataClasses,
  };
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const holder = addedColumnsOfLinked[table];
  return [
    // The table is one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    ...[...lookupShowable[table]].map(([key, label]) => ({
      value: key,
      label,
      tier: builtInShownTier(table, key, tiers),
    })),
    ...(holder === null ? [] : linkedFields)
      .filter(
        (field) => !neverShown.has(field.type) && !removedWhenApplied(field),
      )
      .map((field) => ({
        value: field.id,
        label: field.name,
        tier:
          columnClass(
            field,
            lists.find(({ id }) => id === field.listId),
          ) ?? "general",
      })),
  ].filter(({ tier }) => seesClass(permissions, tier));
}

// A lookup's class: at least as strict as the Record column it follows and the column it shows.
export const classWithLookup = (
  own: Tier,
  via: Field | undefined,
  shown: ShownChoice | undefined,
): Tier =>
  mostSensitive([own, via?.visibility ?? "general", shown?.tier ?? "general"]);

// A lookup's picks as a dialog holds them: the Record column it follows, the columns that column's
// table offers, read once Lookup is chosen, and the one shown, until one is chosen the first offered.
// A page that saves at once offers only live columns, as nothing there waits for a draft.
export function useLookupPicks({
  field,
  recordColumns,
  lists,
  access,
  liveOnly,
  chosen,
}: {
  field: Field | undefined;
  recordColumns: readonly Field[];
  lists: readonly List[];
  access: ClassAccess;
  liveOnly: boolean;
  chosen: boolean;
}) {
  const [picks, setPicks] = useState<LookupPicks>({
    via: field?.lookupVia ?? recordColumns[0]?.id ?? null,
    shows: field?.lookupShows ?? null,
  });
  const viaOf = (id: string | null) =>
    recordColumns.find((column) => column.id === id);
  const linkedFields = useLinkedFields(
    chosen ? (viaOf(picks.via)?.linkedTable ?? undefined) : undefined,
  );
  const pickedOf = ({ via: viaId, shows }: LookupPicks) => {
    const via = viaOf(viaId);
    const offered =
      via?.linkedTable == null
        ? []
        : showableOf(
            via.linkedTable,
            liveOnly
              ? liveFields(linkedFields(via.linkedTable))
              : linkedFields(via.linkedTable),
            lists,
            access,
          );
    return {
      via,
      showable: offered,
      // A lookup being edited keeps its column while the columns it may show are read.
      shown:
        shows === null
          ? offered[0]
          : offered.find(({ value }) => value === shows),
    };
  };
  return {
    picks,
    setPicks,
    ...pickedOf(picks),
    // The class a lookup with these picks takes at least.
    raisedFor: (own: Tier, next: LookupPicks = picks) => {
      const picked = pickedOf(next);
      return classWithLookup(own, picked.via, picked.shown);
    },
  };
}

export function LookupFields({
  recordColumns,
  shown,
  picks,
  onPicks,
}: {
  recordColumns: readonly Field[];
  shown: readonly ShownChoice[];
  picks: LookupPicks;
  onPicks: (picks: LookupPicks) => void;
}) {
  return (
    <>
      <Select
        {...wholeList}
        label="Record column"
        data={recordColumns.map(({ id, name }) => ({ value: id, label: name }))}
        value={picks.via}
        allowDeselect={false}
        onChange={(via) => {
          onPicks({ via, shows: null });
        }}
      />
      <Select
        {...wholeList}
        label="Shows"
        data={shown.map(({ value, label }) => ({ value, label }))}
        value={picks.shows}
        allowDeselect={false}
        onChange={(shows) => {
          onPicks({ ...picks, shows });
        }}
      />
    </>
  );
}
