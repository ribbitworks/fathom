---
title: "Mine: Private Pages"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/mine-section.tsx", "apps/web/src/new-page-dialog.tsx", "apps/web/src/private-page.tsx", "apps/web/src/private-table.ts", "apps/web/src/private-row-panel.tsx", "apps/web/src/private-row-actions.ts", "apps/web/src/private-columns.ts", "apps/web/src/private-pages.ts"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/design/domain-model.md", "docs/help/private-pages.md"]
last_updated: "2026-12-19"
---

# Fathom: Mine and Private Pages

Mine holds a person's own pages, each a table of free rows typed in like a spreadsheet, which nobody else reads. It is the sidebar's section after People, shown to a role with Make private pages.

[Private pages help](../../help/private-pages.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares, and [Domain Model](../domain-model.md#private-pages) what a page, its rows and their keys are.

## The Sidebar

- **Mine:** after People and before Administration, or where they would be for a role that sees neither, listing the maker's pages in their order, then New page. It folds as every section does. Its pages are read from the server, so it is the one section not in `sections` in `apps/web/src/navigation.ts`; `MineSection` in `apps/web/src/mine-section.tsx` draws it with `SidebarGroup` in `apps/web/src/sidebar-group.tsx`, as every section is drawn. Every page reads them through `usePrivatePages` in `apps/web/src/private-pages.ts`, which asks only for a role that makes private pages, since the server refuses any other.
- **Each page:** its name after the private ring, as [The private ring](../../standards/ui-conventions/drafts-and-values.md#access) sets out, cut short with an ellipsis where long. In the collapsed rail, its first character after the ring, with its name in the rail's tip, as other items show their icons.
- **The first 8:** with more than 8 pages, the first 8 show, then Show all (n), counting every page, which unfolds the rest in place and then reads Show less. A page past the first 8 shows alone after them while it is open. In the collapsed rail, while Mine is open, the first 8, then a ⋯ named Show all (n). As [A long section](../../standards/ui-conventions/pages-and-panels.md#the-sidebar) sets out.
- **Moving pages:** as [Moving items](../../standards/ui-conventions/entering-and-saving.md#entering-data) sets out, three ways:
  - **The grip:** shown on hover or focus on a screen with a pointer, it drags a page. Never on a touch screen, where the page's ⋯ moves it.
  - **The keys:** Alt (Option on a Mac) with the up or down arrow moves the page whose link has focus.
  - **The page's ⋯:** Move to top, Move up, Move down and Move to bottom, with no keys beside them, since the keys move a page only from its link. The ⋯ moves the page even while Mine is folded or the menu is collapsed.
  - **Only while open:** the grip and the keys work only while Mine is open, never in the collapsed menu.
  - **Past the first 8:** a page moved past the first 8 by its grip or keys while Show all is closed opens Show all, so it stays in sight, its link keeping focus.
  - **Saving:** each move is saved at once, with no notification, since it is seen in place. Cmd+Z or Ctrl+Z undoes it, focus going back to where the move was made.
  - **Drawn by:** `MovableEntries` in `apps/web/src/sidebar-group.tsx` draws the grips and keys, given `SidebarMoving` by `MineSection`, and `MoveItems` in `apps/web/src/move-items.tsx` the menu's moves.
- **New page:** last, hidden while Mine is folded, with a + icon, opening the New page dialog. It has no "…", as every button starting with New.
  - **At 50 pages:** turned off, with "Each person can have at most 50 private pages." under it; in the collapsed rail, that is its tip. The server refuses a page past it too, named at the dialog's foot.
- **The top bar:** Mine / the page's name, cut short where long, with its whole name in a tip, so the account's menu stays in reach.

## New Page

One dialog, titled New page, in two steps: the name, then the columns.

- **Name:** refused under the field as "Name needed", "Name is too long.", "Plain text needed, without hidden characters" or "Another page has that name.", among the maker's own pages, ignoring letter case. The server refuses a name taken since in the same words, and the dialog returns to this step with focus on it.
- **Columns:** one row each, with Name, Type and, for Choice from a list, List, or, for Record, Table and Several records, typed in as a table is: Tab moves across, and Enter goes to the next row's name. The empty last row is where a new column is typed; typing in it adds another empty row under it. Each row but the first and the empty one has a × at its end.
  - **The first row:** Name, Text, naming each row of the page. Its name and type can change, but it stays first and has no ×. Its types are only those that can name a row: Text, Number and Date.
  - **Types:** every column type, in the order the column dialog offers them, but Duration, whose unit this dialog has no field for, and the calculated types, which use a table's other columns. An Effort column needs no setting, so it is offered, after Date.
  - **Lists:** Choice from a list offers the lists on Lists as they are live, with their drafts undone, leaving out a retired list and one only drafted to be added, since a page saves at once and its own lists wait for #215.
  - **Record:** offered to a role that sees any table a Record column may link to, and Table offers each one it sees.
  - **Class:** every column made here is General.
  - **Refusals:** under its field, with focus on the first: Name needed; Another column has that name, for the later of two and for one called Key or Actions, the names of the column of row keys and of the hidden column of row menus; Plain text needed, without hidden characters; and List needed.
- **Back:** returns to the name, keeping the columns.
- **Add page:** makes the page and its columns at once, with no draft, opens it, and puts it last under Mine.
- **Leaving:** Cancel, ×, or Esc with anything typed asks Discard the new page?, with Keep adding; with nothing typed it closes at once.

## The Page

- **Address:** `/mine/<page>`, keeping the table's view, and the row whose details are open, as every table's address does. An address naming no page the reader may read shows There is no page at this address, as a key's link to it reads Nothing found.
- **Heading:** the private ring, then the page's name, Table | Timeline while the page has a column marking a timeline, such as a date ([A table's timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines)), with the Export icon, New column and the page's ⋯ at the right. The ring's tip is read aloud before the name.
- **The page's ⋯:** Actions for and the page's name, holding Rename page…, Copy link and Copy key, a line, Move to top, Move up, Move down and Move to bottom, a line, then Remove page… in red, as [A page's ⋯](../../standards/ui-conventions/pages-and-panels.md#the-page-heading) sets out.
  - **Moves:** each turned off where the page can't go, as [Moving pages](#the-sidebar) sets out.
  - **Rename page…:** a dialog with the page's Name, refused as New page refuses one, and Rename. It saves at once; Cmd+Z or Ctrl+Z undoes it.
  - **Copy link and Copy key:** the page's key, such as #PAGE-4X9T, and its link, which opens the page for its maker alone. The key never shows on the page itself, even when a view shows the Key column, which is about its rows.
  - **Remove page…:** asks Remove the Follow-ups page?, with Cancel and Remove. It then opens the next page under Mine, or the one before, or the Overview if Mine is empty, saying Removed the Follow-ups page. with Undo, which puts the page back and opens it.
- **The table:** the shared table without drafts, so no Draft menu, dots, tints or Live rows. Its bar has Search, Group by, by each Choice from a list column, Views and Metrics, with filters and sorts in each column's menu.
  - **Saving:** each value saves at once, as the row's change; Cmd+Z or Ctrl+Z undoes the latest.
  - **New rows:** typed in the empty row, as on every table; a row needs its first column's value. With no drafts, a row typed in is added on Enter, on Tab from the last cell it can change, or when focus leaves the row, so nothing typed is lost. Until then its slot shows the hollow violet dot, saying New, not saved yet.
  - **An empty page:** the table's header and its empty row alone, with no space under them. Rows pasted together are saved one after another, each as its own change, so Undo takes back the last. They are kept all or none: if one is refused, those already saved are removed again.
  - **At 5,000 rows:** new rows typed or pasted past it are refused together under the first, naming how many fit, such as "A page holds at most 5,000 rows, so 2 more fit.", and none is sent. The refusal goes once anything changes, and is worked out again on the next try.
  - **Removing a row:** Remove row in the row's menu acts at once, with a notification saying Removed and the row's name, with Undo.
  - **Removing a column:** Remove column… in a column's menu, for any column but the first, asks Remove the Due column?, then removes it with its values, saying so with Undo. While a calculated column or lookup uses it, the item is turned off, with a line naming the left-most such column, such as Chase by uses Raised.
  - **Keys:** each row has a random key, such as #ROW-4X9T, in a Key column hidden at first; its menu offers Copy link, whose link opens the page with the row's details, for its maker alone.
  - **A row's details:** open beside the table, as on every table, from a click on its first cell, Show details in the row's menu, or its name on the timeline. Every column is under Details, in the page's order, changed in place and saved at once. `privateRowPanel` in `apps/web/src/private-row-panel.tsx` draws them, on `ColumnDetails` in `apps/web/src/column-details.tsx`, which the plan's records share.
  - **Saved views:** each page has its own, personal only, so the Save view dialog offers no sharing. The page opens from Mine on its last view, as [every page with saved views](../../standards/ui-conventions/tables.md#tables) does.
  - **Export:** what the table shows, with no Draft or Change columns and no drafts in the file's name, as every table without drafts exports. One holding Personal or Confidential data asks first and is recorded as "A private page", with each class and how many columns hold it, since the access history's readers may not see the page.
- **New column and Edit column…:** the shared column dialog, saving at once with no draft; Cmd+Z or Ctrl+Z undoes it.
  - **At 100 columns:** New column is turned off, with "A page holds at most 100 columns." in the line above the table. It counts the columns the maker's role sees; the server counts every column, and its refusal shows at the dialog's foot.
  - **Types:** every type. A calculated column uses the page's own columns, a fixed day, length or team, or today, by the shared rule; the server refuses another page's columns. A team size or end date is offered once the page has an Effort column, to roles that see the planning settings, as on the plan's tables. A column's type never changes.
  - **Lists:** those already on Lists, with no New list, since a list is shared.
  - **Required:** not offered, since only the first column is required, and always.
  - **Class:** offered to a role with Classify data, with each class it can't see turned off; anyone else's columns are General. Change class… in a column's menu, for the same roles, can be undone.
  - **Remove column…:** in Edit column, for any column but the first, asking as the column's menu does, and turned off as it is, with the same line under it.

## Decisions

- **Caps of 50 pages, 100 columns and 5,000 rows,** generous for one person's own work, so no one person's pages grow without end. The server checks each after the change's records are in, under the page's lock, and only the caps the change adds to, so one already past holds up nothing else.
- **No drafts anywhere on a page,** since its data is one person's own and reaches nobody else.
- **Removing a page or a column asks first, and offers Undo after,** since with no drafts nothing else stands between a slip and many values gone; a row, one record, is removed at once.
- **The ring by the page's name only,** never on each value, since everything on the page is private.
- **A new row saved on leaving it,** since a page has no drafts to keep it in, and asking would interrupt typing.
- **Built on `RecordGrid`** with `liveTableParts` from `apps/web/src/live-table.ts`, which Accounts shares, rather than a table of its own.
