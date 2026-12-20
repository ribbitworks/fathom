---
title: "History Pages"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md"]
last_updated: "2026-12-20"
---

# Fathom: History Pages

Change history and Access history list what was done in Fathom, newest first. They sit after Drafts in the sidebar's History section. Mentions, which lists the messages that mention the account, sits in its Plan section, right after Overview.

[Change history help](../../help/change-history.md), [Access history help](../../help/access-history.md) and [Mentions help](../../help/mentions.md) describe them for the people who use them, and [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Parts:** A search field, then one row per entry, written as [History](../../standards/ui-conventions/pages-and-panels.md#history) sets out, with Show more at the end of Change history.
- **Change history search:** Runs on the server, in who made each change and the names and values involved, a message's words among them, and finds only entries the reader is shown.
- **A message's entry:** Posting, editing or deleting a message is an entry naming the record its discussion is on, with the message's words under the line, folded after two lines. It is shown to whoever reads that discussion now, at its class now, or, for a record not live, such as one removed or discarded, to whoever is still shown the record's own entries, as [Roles § Discussions](../../product/roles.md#discussions) sets out.
- **Names in Change history:** A record is named by its latest name the reader may see. An approved entry uses the latest approved name, so a new name still waiting for approval shows only in its draft's entry. A record never approved under any name keeps its latest name.
- **Access history search:** Covers only the entries shown.
- **Someone yet to start or gone:** Readers who don't see the start and end date classes see no change naming someone who hasn't started or has left, such as a hire's manager, nor who fills a hire, nor a rejection whose draft adds, removes, replaces or dates them, as [Roles § Who Sees Which People](../../product/roles.md#who-sees-which-people) sets out.
- **An owner who has left:** still named, to every reader of the change.
- **A rejection's class:** A rejection is hidden from readers who don't see the class of any value its draft held, at that class when rejected or now, since a reason often repeats them.

## Mentions

- **Who sees it:** Every role, each account seeing its own mentions, only those in discussions its role acted as reads now.
- **Parts:** The shared table, as [Tables](../../standards/ui-conventions/tables.md) sets out, of Where, Who, Message and When, newest first, with no saved views, no last view kept, and no Export, as [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out.
- **Where:** The record whose discussion holds the message; a new mention's is semibold in the link colour, read aloud as new.
- **Message:** The message's first words without their formatting, or Message deleted, dimmed.
- **When:** The day and time of day, a date column holding the moment: it sorts by the time, Oldest first or Newest first, is searched as shown, and filters by the day where the reader is.
- **Opening a mention:** Selecting its Where, or Show message in its row's menu, opens the record's page, with its details and discussion open, the list moved to the message.
  - **Straight away:** It goes to the page at once, since the reader reads the discussion, and reads the discussion beside the page's own reads.
  - **People:** It opens a person or planned hire by their record, then shows the Employee ID once it has read the people.
  - **Earlier messages:** They are read until the message is shown; one deleted for good leaves the list at the newest.
- **Every mention:** The page reads each page of 200 the server sends until none are older, so its search and sort cover them all.
- **Access history:** Showing a mention on a person's or planned hire's discussion counts as reading it, recorded once a day, as [Access history help](../../help/access-history.md) sets out.
