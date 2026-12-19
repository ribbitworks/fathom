// SPDX-License-Identifier: Apache-2.0

// What Edit column says of the published draft the user's private change to the column stands over:
// a line under its title, and the names that draft and live give, under the Name field.

import type { Field } from "@fathom/shared";
import { Stack, Text } from "@mantine/core";
import {
  rejectedChangeWords,
  waitingWords,
  besideLive,
} from "./draft-marks.ts";
import { overShared, sharedUnder } from "./grid-drafts.ts";
import {
  DraftedItem,
  LiveLine,
  MarkRow,
  useDraftView,
} from "./status-mark.tsx";

export function ColumnWaitingFact({ field }: { field: Field | undefined }) {
  const shared = sharedUnder(field?.draft);
  return shared === undefined ? null : (
    <Text size="sm" c="dimmed">
      {shared.state === "rejected" ? rejectedChangeWords : waitingWords(shared)}
    </Text>
  );
}

// The name the published draft gives, where the user's own differs from it, then the live name, as
// a column's header names them beside live.
export function ColumnWaitingNames({ field }: { field: Field | undefined }) {
  const shown = besideLive(useDraftView());
  const draft = field?.draft;
  const live = draft?.live.name;
  const { waiting } = overShared(draft, "name", {
    value: field?.name,
    live,
  });
  return !shown || waiting === undefined || live === undefined ? null : (
    <Stack gap={2}>
      <MarkRow>
        <DraftedItem draft={waiting.draft}>
          <Text component="span" size="xs" c="dimmed" fw={600} truncate>
            {String(waiting.value)}
          </Text>
        </DraftedItem>
      </MarkRow>
      <LiveLine>{live}</LiveLine>
    </Stack>
  );
}
