// SPDX-License-Identifier: Apache-2.0

// The calculated columns and lookups that follow a table's column, which the server won't let the
// column be removed under.

import {
  type Field,
  columnsFollowedBy,
  followsLine,
  leftMostOf,
} from "@fathom/shared";

// Whether a column, as it is live or as its draft makes it, follows the one given.
const follows = (field: Field, id: string) =>
  field.id !== id &&
  [field, { ...field, ...field.draft?.live }].some((version) =>
    columnsFollowedBy(version).includes(id),
  );

// Why a column can't be removed, naming the left-most column by the table's order that follows it,
// as the server's refusal does, or none while nothing does.
export function removalBlockedBy(
  fields: readonly Field[],
  column: Pick<Field, "id" | "name">,
  order: readonly string[],
): string | undefined {
  const follower = leftMostOf(
    fields.filter((field) => follows(field, column.id)),
    order,
  );
  return follower === undefined
    ? undefined
    : `${followsLine(follower, column.name)}.`;
}
