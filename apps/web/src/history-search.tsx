// SPDX-License-Identifier: Apache-2.0

// The search field above a history page.

import { Group, Loader } from "@mantine/core";
import { TableSearch } from "./table-search.tsx";

export function HistorySearch({
  label,
  search,
  onSearch,
  busy = false,
}: {
  label: string;
  search: string;
  onSearch: (search: string, replace: boolean) => void;
  // While a search is being read, a small spinner beside the field says so.
  busy?: boolean;
}) {
  return (
    <Group>
      <TableSearch label={label} value={search} onChange={onSearch} />
      {busy && <Loader size="xs" role="status" aria-label="Searching" />}
    </Group>
  );
}
