// SPDX-License-Identifier: Apache-2.0

// The Mentions page: every mention of the account in a message, on the shared table, each opening
// its record's page with the discussion open at the message.

import type { Mention } from "@fathom/shared";
import { Loader, Stack } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { formatMoment } from "./day-formats.ts";
import { ownValueColumn, wordsColumn } from "./grid-columns.tsx";
import { liveTableParts } from "./live-table.ts";
import { LiveRecordGrid } from "./live-record-grid.tsx";
import { discussionLink } from "./record-links.ts";
import { LoadProblem } from "./load-problem.tsx";
import { mentionsQuery } from "./mentions.ts";
import { MentionStart } from "./mention-start.tsx";
import { NewWords } from "./new-words.tsx";
import { PageHeader } from "./page-header.tsx";
import { tablePageClasses } from "./page-styles.ts";
import {
  type Column,
  type GridRecord,
  readOnlyTableParts,
  type RecordTable,
} from "./record-table.ts";
import type { View } from "./table-view.ts";

interface MentionRow extends GridRecord {
  draft?: undefined;
  // Who on where, naming the mention.
  name: string;
  where: string;
  who: string;
  message: string;
  // The moment, which sorts in the order of time.
  when: string;
  mention: Mention;
}

const rowOf = (mention: Mention): MentionRow => ({
  id: mention.messageId,
  name: `${mention.authorName} on ${mention.recordName}`,
  where: mention.recordName,
  who: mention.authorName,
  message: mention.start ?? "",
  when: mention.mentionedAt,
  mention,
});

const columnOrder = ["where", "who", "message", "when"];

// The widest day and time of day in the reader's language, such as Dec 30, 2026, 11:44 PM.
const momentChars = formatMoment(
  new Date(2026, 11, 30, 23, 44).toISOString(),
).length;

function columnsOf(rows: readonly MentionRow[]): Column<MentionRow, never>[] {
  return [
    {
      ...ownValueColumn<MentionRow, never>("where", "Where", "text", {
        required: true,
      }),
      content: ({ where, mention }) => (
        <NewWords isNew={mention.isNew} heard=", new">
          {where}
        </NewWords>
      ),
    },
    wordsColumn<MentionRow, never>("who", "Who", rows, { required: true }),
    {
      ...ownValueColumn<MentionRow, never>("message", "Message", "text"),
      content: ({ mention }) => <MentionStart start={mention.start} />,
    },
    {
      ...ownValueColumn<MentionRow, never>("when", "When", "date", {
        required: true,
      }),
      content: ({ when }) => formatMoment(when),
      cellChars: momentChars,
    },
  ];
}

const mentionsTable = (
  onOpen: (mention: Mention) => void,
): RecordTable<MentionRow, never, undefined> => ({
  ...readOnlyTableParts,
  ...liveTableParts,
  label: "Mentions",
  one: "mention",
  noun: "mentions",
  nameOf: (row) => row.name,
  nameColumn: "where",
  columnsFor: (_fields, _lists, _order, records) => columnsOf(records),
  showsAs: "Show message",
  showDetails: (row) => {
    onOpen(row.mention);
  },
});

export function MentionsPage({
  view,
  onView,
}: {
  view: View;
  onView: (view: View, replace?: boolean) => void;
}) {
  const navigate = useNavigate();
  const openAt = ({ kind, keyNumber, recordId, messageId }: Mention) => {
    void navigate(
      discussionLink({ kind, keyNumber }, { kind, id: recordId }, messageId),
    );
  };
  const mentions = useQuery(mentionsQuery);
  const rows = (mentions.data ?? []).map(rowOf);
  return (
    <Stack gap="md" className={tablePageClasses.tablePage}>
      <PageHeader title="Mentions" />
      {mentions.isPending ? (
        <Loader role="status" aria-label="Loading" />
      ) : mentions.isError ? (
        <LoadProblem
          what="the mentions"
          onRetry={() => void mentions.refetch()}
        />
      ) : (
        <LiveRecordGrid
          records={rows}
          table={mentionsTable(openAt)}
          order={columnOrder}
          view={view}
          onView={onView}
          saved={undefined}
        />
      )}
    </Stack>
  );
}
