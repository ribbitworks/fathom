// SPDX-License-Identifier: Apache-2.0

// The buttons in the Releases page's heading that add a column and a record on each tab.

import { editsColumnsOf, type Permission } from "@fathom/shared";
import { Button } from "@mantine/core";
import type { ReleasesTab } from "./releases-page.tsx";
import type { TurnedOffControl } from "./turned-off.tsx";

interface ButtonUse extends TurnedOffControl {
  id?: string;
  onClick: () => void;
}

// The buttons that add a column and a record on a tab, given with no ids, reasons or handlers where
// they are only measured.
export function NewButtons({
  tab,
  addsReleases,
  addsSchedules,
  permissions,
  uses,
}: {
  tab: ReleasesTab;
  addsReleases: boolean;
  addsSchedules: boolean;
  permissions: readonly Permission[];
  uses?: { release: ButtonUse; schedule: ButtonUse; column: ButtonUse };
}) {
  // Cycles come from their schedules.
  if (tab === "cycles") return null;
  const adds = { releases: addsReleases, schedules: addsSchedules };
  const record = {
    releases: <Button {...uses?.release}>New release</Button>,
    schedules: <Button {...uses?.schedule}>New schedule</Button>,
  };
  /* eslint-disable security/detect-object-injection -- the tab is one of the two above */
  return (
    <>
      {editsColumnsOf(permissions, tab) && (
        <Button variant="default" {...uses?.column}>
          New column
        </Button>
      )}
      {adds[tab] && record[tab]}
    </>
  );
  /* eslint-enable security/detect-object-injection */
}
