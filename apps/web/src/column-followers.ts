// SPDX-License-Identifier: Apache-2.0

// The calculated columns and lookups that follow a table's column, which the server won't let the
// column be removed under.

import { type Field, columnsUsed } from "@fathom/shared";

type Followed = Pick<Field, "calculation" | "lookupVia" | "lookupShows">;

const followedBy = ({ calculation, lookupVia, lookupShows }: Followed) =>
  calculation != null
    ? columnsUsed(calculation)
    : [lookupVia, lookupShows].filter((id) => id != null);

// Whether a column, as it is live or as its draft makes it, follows the one given.
const follows = (field: Field, id: string) =>
  field.id !== id &&
  [field, { ...field, ...field.draft?.live }].some((version) =>
    followedBy(version).includes(id),
  );

// Why a column can't be removed, naming the left-most column by the table's order that follows it,
// as the server's refusal does, or none while nothing does.
export function removalBlockedBy(
  fields: readonly Field[],
  column: Pick<Field, "id" | "name">,
  order: readonly string[] = [],
): string | undefined {
  const placeOf = ({ id }: Field) => {
    const place = order.indexOf(id);
    return place === -1 ? order.length : place;
  };
  const [follower] = fields
    .filter((field) => follows(field, column.id))
    .toSorted((one, other) => placeOf(one) - placeOf(other));
  if (follower === undefined) return undefined;
  const verb = follower.type === "lookup" ? "follows" : "works out from";
  return `${follower.name} ${verb} ${column.name}`;
}
