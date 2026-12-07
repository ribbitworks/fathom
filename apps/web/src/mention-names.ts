// SPDX-License-Identifier: Apache-2.0

// The names of the accounts a discussion's messages mention, as the reader is shown them now: every
// mention a discussion draws is asked for in one request, and each name kept as any other read is.

import {
  type DiscussedKind,
  mentionLimits,
  type NamedAccounts,
  namedAccountsSchema,
} from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { sendJsonFor } from "./api.ts";
import { afterDrawing, createBatcher } from "./batcher.ts";

// The record a discussion is about.
export interface Subject {
  kind: DiscussedKind;
  id: string;
}

// An account as a mention shows it, named null where the server doesn't name it.
type MentionedAccount =
  NamedAccounts["accounts"][number] | { id: string; name: null; reads: false };

const batchers = new Map<
  string,
  (account: string) => Promise<MentionedAccount>
>();

// The discussions whose batchers are kept, the oldest let go first, as one page shows few at once.
const batchersKept = 20;

const subjectKey = ({ kind, id }: Subject) => `${kind}:${id}`;

// Each discussion's mentions are named apart, since whether an account reads it is its own.
function nameIn(
  subject: Subject,
): (account: string) => Promise<MentionedAccount> {
  const found = batchers.get(subjectKey(subject));
  if (found !== undefined) return found;
  const made = createBatcher<MentionedAccount>(
    async (accounts) =>
      (
        await sendJsonFor(
          "POST",
          "/api/accounts/named",
          { ...subject, accounts },
          namedAccountsSchema,
        )
      ).accounts,
    afterDrawing,
    (named) => named.id,
    mentionLimits.named,
    (id) => ({ id, name: null, reads: false }),
  );
  batchers.set(subjectKey(subject), made);
  if (batchers.size > batchersKept) {
    batchers.delete(batchers.keys().next().value as string);
  }
  return made;
}

// The account's current name, and whether it reads the discussion now.
export const useMentionedAccount = (subject: Subject, account: string) =>
  useQuery({
    queryKey: ["mentioned-account", subject.kind, subject.id, account],
    queryFn: () => nameIn(subject)(account),
  });
