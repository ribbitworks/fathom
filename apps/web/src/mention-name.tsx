// SPDX-License-Identifier: Apache-2.0

// A mention in a message, as the account it names: its current name on the accent's tint while it
// reads the discussion, and plain once it doesn't. Never the link's own words, so a mention typed in
// the Markdown can't show a false name.

import classes from "./mention-name.module.css";
import type { Subject } from "./discussions.ts";
import { useMentionedAccount } from "./mention-names.ts";

export function MentionName({
  subject,
  account,
}: {
  subject: Subject;
  account: string;
}) {
  const { data, isError } = useMentionedAccount(subject, account);
  if (isError || data?.name === null)
    return <span className={classes.unknown}>an account</span>;
  if (data === undefined) return <span className={classes.mention}>@</span>;
  return (
    <span className={data.reads ? classes.mention : undefined}>
      @{data.name}
    </span>
  );
}
