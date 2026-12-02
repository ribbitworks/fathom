// SPDX-License-Identifier: Apache-2.0

// A link to the page a record is shown on, opening it with the record's details, for a role that
// opens that page.

import { type ClassAccess, opensWith } from "@fathom/shared";
import { Anchor } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { type DraftPlace, shownPlace } from "./draft-places.ts";

export function ShowOnLink({
  place,
  access,
}: {
  place: DraftPlace;
  access: ClassAccess;
}) {
  const { pageName, needs, address } = shownPlace(place);
  return (
    opensWith(needs, access) && (
      <Anchor
        size="sm"
        renderRoot={(props) => <Link {...props} {...address} />}
      >
        Show on {pageName}
      </Anchor>
    )
  );
}
