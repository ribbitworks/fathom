// SPDX-License-Identifier: Apache-2.0

// The changes a page saves to the data it shows, and waiting for them, so what is read from the
// server next matches what the page shows, such as a row Undo shows again at once, before the server
// has put it back. Only the page's own changes count, so one saving elsewhere never holds it up.

import {
  type QueryClient,
  type QueryKey,
  useIsMutating,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, useContext, useState } from "react";

// The key a page's changes save under, from the key of the data they change.
export const changesOf = (queryKey: QueryKey): QueryKey => [
  ...queryKey,
  "change",
];

// The key of the changes the page around saves, if it saves any.
export const PageChanges = createContext<QueryKey | undefined>(undefined);

// Changes under the key given, or none where there is no key.
const filterFor = (changes: QueryKey | undefined) =>
  changes === undefined ? { predicate: () => false } : { mutationKey: changes };

export function savesSettled(
  client: QueryClient,
  changes: QueryKey | undefined,
): Promise<void> {
  const settled = () => client.isMutating(filterFor(changes)) === 0;
  if (settled()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = client.getMutationCache().subscribe(() => {
      if (!settled()) return;
      stop();
      resolve();
    });
  });
}

// Whether the page around has a change saving, and a wait for its changes to settle.
export function usePageSaves() {
  const client = useQueryClient();
  const changes = useContext(PageChanges);
  const saving = useIsMutating(filterFor(changes)) > 0;
  return { saving, settled: () => savesSettled(client, changes) };
}

// Whether the page's changes have all saved since the caller was first drawn, staying so after, so
// a file is read only once a record Undo has just shown again is back on the server.
export function usePageSettled(): boolean {
  const { saving } = usePageSaves();
  const [settled, setSettled] = useState(!saving);
  if (!settled && !saving) setSettled(true);
  return settled;
}
