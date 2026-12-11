// SPDX-License-Identifier: Apache-2.0

// The read of the user's private changes, apart from the menu acting on them, so saving, which reads
// it again, doesn't load every read that acting on them reads again.

import { unpublishedSchema } from "@fathom/shared";
import { queryOptions } from "@tanstack/react-query";
import { getJson } from "./api.ts";

export const unpublishedQuery = queryOptions({
  queryKey: ["unpublished"],
  queryFn: () => getJson("/api/unpublished", unpublishedSchema),
});
