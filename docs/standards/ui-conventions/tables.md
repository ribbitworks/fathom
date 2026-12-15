---
title: "UI Conventions: Tables, Addresses and Search"
category: "Standards"
audience: "Contributors"
applies_to: ["apps/web/**", "docs/testing/**"]
dependencies: ["docs/standards/ui-conventions.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Tables, Addresses and Search

Part of [UI Conventions](../ui-conventions.md): tables, their views and groupings, what the address keeps, exporting, and search. Examples use the [fictional data](../../design/development-setup.md#fictional-data).

## Tables

- **Scroll bars:** Every table, timeline, board and strip uses one style of scroll bar: slim and in the page's greys. It shows whenever there is more to scroll, so a wide view is seen to have more. Each scrolling frame with the style contains the visually hidden text of what it scrolls, so it never stretches the page.
  - **Drawn by:** `scrollBars` in `apps/web/src/table-pages.module.css`. Its size and colour come from the theme's `--fathom-scrollbar-size` and `--fathom-scrollbar-thumb` in `apps/web/src/theme.ts`.
  - **Words only screen readers hear:** The theme pins every `VisuallyHidden` to the top left of the item holding it, a table's cell or a details panel's value, so a value cut short or far down a long panel never stretches a frame or the page, and a screen reader's cursor stays at the item. Drawn by `VisuallyHidden.extend` in `apps/web/src/theme.ts`, with `apps/web/src/visually-hidden.module.css`, and held where they belong by the `position: relative` of `recordCell` in `apps/web/src/record-tables.module.css` and of `value` in `apps/web/src/record-details.module.css`.
  - **Example:** On Features, narrow the window until the table scrolls sideways.
- **Drawn:** Every table draws only the rows in view, with a few either side, so a table of hundreds of rows opens quickly; the keyboard still reaches every row, and printing draws them all. The browser's own find doesn't reach rows not drawn, so Cmd+F or Ctrl+F goes to the table's [search](#search), which finds them.
  - **Drawn by:** `RowsInView` in `apps/web/src/rows-in-view.tsx`, with `apps/web/src/drawn-range.ts`.
  - **Example:** On People, scroll down the table.
- **An empty table:** A table with no rows to show keeps its heading, the bar above it with its count, such as 0 releases, and its column headings.
- **Rows a role can't see:** Where a role can't see some of a table's rows, the server sends how many, never the rows, and the count above the table says so after the rows it counts, such as 135 people (5 hidden), with the tip 5 rows are hidden. A filter's count reads 3 of 146 (5 hidden), or, on People, 3 of 140 people (5 hidden) and 1 of 6 planned hires, its "of" counting only the rows the role sees, and Clear all brings back no hidden row. Metrics and the Export menu say they leave them out. The words never say why a row is hidden, and nothing is said when none is. Capacity counts none: a count over its months would tell when someone starts or leaves as the months change.
  - **The line:** Across the table, dimmed, above the empty row where there is one, it reads No and the table's noun, then yet, with no period, such as No releases yet. Drafts, which come and go, read No drafts.
  - **A private page:** Typed in like a spreadsheet, it shows its empty row alone, with no line, so it reads as a blank sheet. A search finding nothing still says No matching rows. Drawn by `RecordGrid` in `apps/web/src/record-grid.tsx`, given `emptyRowAlone` by `apps/web/src/private-table.ts`.
  - **None matching:** While the view leaves records out, by a search, a filter or a choice such as Show shipped, it reads No matching and the noun, such as No matching releases.
  - **Under it:** A table may put a link under No releases yet to where the first record is made, such as Make a schedule first on Releases.
  - **In view:** The line stays centred in the part of the table in view, however far a wide table is scrolled sideways.
  - **Export:** Turned off while the table shows no rows, as [Exporting](#exporting) sets out.
  - **Drawn by:** `EmptyTableRow`, with its words from `emptyTableWords` and `leavesOutRecords`, in `apps/web/src/empty-table.tsx`, which `RecordGrid` uses; a table's own words are its `none` in `apps/web/src/record-table.ts`, and the link its grid's `noneBelow`.
  - **Example:** On Features, type a word no feature holds in the search box.
- **Drafts in a table changed elsewhere:** A table whose records are changed outside it, such as in their details panel (every tab on Releases), still offers Submit for approval…, Discard private change or Discard draft…, and Resubmit in a row's menu, as [The menu](#tables) sets out, for a draft the user may change.
  - **A row for its parts too:** A row that stands for its parts' drafts as well as its own submits, discards or resubmits the record's own draft.
  - **Drawn by:** `RecordGrid`'s `canEditDrafts`, one answer for the table or one for each row, such as a cycle's row carrying its release's draft on Releases' Cycles tab, with a table's `ownDraft`, in `apps/web/src/record-table.ts`, and the actions' `publishes` naming the draft publishing it sends.
  - **Example:** On Releases' Schedules tab, a schedule drafted to be retired.
- **A row's controls:** While a row is pointed at, or its Name cell has focus, two buttons show at the right of the Name cell.
  - **The details button:** On a table whose records have details, a box with its right side marked, since the details open beside the table. Selecting it while the row's details are open closes them; a screen reader hears it as expanded while they are.
  - **The ⋯ button:** A ⋯ opens the row's menu, so it's in reach without scrolling to the row's end.
  - **One row at a time:** One row shows them at a time: the row whose menu is open, from its ⋯ or a right-click; else the row pointed at; else the row whose Name cell has focus.
  - **The ⋯ at the row's end:** Always shown.
  - **Right-click and keyboard:** A right-click anywhere on the row opens the same menu beside the pointer, except in a cell being typed in, which keeps the browser's own. Shift+F10 and the menu key open it from the keyboard.
  - **The menu:** A record's menu holds, in this order:
    - **Links:** Open and the column's name, such as Open Spec, for each Web link column holding a link. A column Fathom names keeps the menu's sentence case, such as Open link; a name someone typed stays as typed.
    - **The record:** Show details, where it has details, and Copy link, where it has a key.
    - **The table's own:** items such as Add note….
    - **Deciding:** Approve draft… and Reject draft…, to a role that decides its draft now.
    - **Submit for approval…:** For the user's own private change. It submits it with the changes it must go with, as [Submitting](entering-and-saving.md#submitting) sets out.
    - **Resubmit:** For a draft rejected with no maker to give it back to. A change rejected back to its maker offers Submit for approval… instead.
    - **Discard private change or Discard draft…:** Discard private change for the user's own private change with no submitted draft under it; Discard draft… for one over a submitted draft, which goes too, and for a submitted or rejected draft the user may change and may discard, as the server marks it: one they changed since it was last approved or discarded. Others who disagree with it reject it. A draft of a schedule's cycles, and the drafts bound to it, are the exception: any role that changes cycles discards them, as [Roles](../../product/roles.md#approving) sets out.
    - **Remove:** Such as Remove person, for a record the user may change that its draft neither adds nor removes. A record that can never be removed, such as a list Fathom builds in, offers none.
  - **Focus after an item:** Once Submit for approval…, either Discard or Remove acts, or the question Submit for approval… asks closes, focus goes back to the row's cell. It goes back there too when a dialog opened by one of the table's own items closes, such as Edit… on Roles or Change class… on Data classes.
  - **In its details:** The same menu, less Show details, opens from the ⋯ at the top of the record's details panel, as [A panel's menu](pages-and-panels.md#details-panels) sets out.
  - **No row header:** There is no row header at the left: the slot before the first value keeps the draft's dot.
  - **Drawn by:** `RowControls` and `MoreButton` in `apps/web/src/row-controls.tsx`, placed by `nameCellControls` in `apps/web/src/row-menus.tsx` in the column its table names as `nameColumn`, the menu's items by `recordActionItems` there, from the rule `recordMenuOffer` in `apps/web/src/menu-offer.ts`, with the draft's `discardable` mark. The record's details come from the table's `showDetails`, and its own items from its `menuItems`, given where focus goes after them as `focusBack` (the row's cell, or the panel's ⋯) and where the menu is, which a dialog's `useDialogState` in `apps/web/src/dialog-actions.tsx` takes when it opens. `MenuAtPoint` in `apps/web/src/app-menu.tsx` draws the menu beside the pointer, and a card's `CardMenu` uses it too.
  - **Example:** On People, point at any row, or right-click its Start cell.
- **Column widths:** Each column starts as wide as what it holds, among every record the table holds when it opens, or when the column is added, whatever its search or filters show, up to about 30 characters. It never follows typing.
  - **Measured:** Values and their marks, such as a draft's dot and a colour's square, are measured as drawn. A header, and a list column's longest choice, whether in use or not, are counted by their characters.
  - **The name column:** The column naming each record, such as Role on Roles, starts as wide as its longest name, from 12 to 24 characters, or up to 34 with that name's own marks, such as a lock, a Built in box or a planned hire's Fill button. On a phone, both stop at 24. Beside them it has the row's slot, and room for the controls its rows show: the details button and the ⋯, or the ⋯ alone. A name column set in characters, such as a month grid's Person, keeps them.
  - **Room to spare:** Goes to the one column cut the most, after every column whose width a person set. A column is cut only where a value, as drawn, is wider than the column or its header starts, judged by what its cells show, such as all of a list column's choices. With none cut, it goes to the ⋯ column, or, in a table without one, to an empty column after the last, which each row's lines and colours run through to the table's edge. Never to the name column, or to a column whose width a person set.
  - **Set widths:** A width a person sets wins and is kept in the view. A dragged edge stays under the pointer, and stays where it was let go: a column before it that took the room to spare keeps the width it had.
    - **The kept width:** Belongs to that drag, not to the view, so it is never saved or shared, and doesn't make the view look changed. Reset width on the dragged column releases it, and so does hiding that column, moving it before the one kept, going Back to before the drag, or opening the table again.
    - **Where the room goes:** Once the column cut the most is set, the room goes to the next one cut after it, else to the ⋯ column, though a column before it is cut. Reset width brings back the start.
  - **Drawn by:** `columnWidth`, `longestTexts` and `tableWidths` in `apps/web/src/table-widths.ts`, measuring with `textChars` in `apps/web/src/text-width.ts`, with each name column's marks as its `trailingChars`, counted by `factBoxes` in `apps/web/src/status-mark.tsx`, and set widths in `useColumnWidths` in `apps/web/src/column-widths.ts`.
  - **Example:** On Roles, the Role column ends just after Workforce Administrator, and Description takes the rest. On Accounts, Roles takes the rest, and Email address, cut less, keeps its start. Drag the Roles edge left and the rest goes to the ⋯ column; drag the Status edge and Roles keeps its width.
- **Moving columns:** Anyone who sees a table can move any of its columns, built-in or added. A new table is drawn by the shared table, so its columns move too.
  - **Part of the view:** Column order, hiding, freezing and widths are part of the view, never a draft. So each user has their own, and nothing needs approval.
  - **Kept and cleared:** They are kept in the address, saved views and [the last view](#tables), and cleared by Clear all and Clear view. Every view starts from the table's own order.
  - **Drawn by:** `columnHeaders` in `apps/web/src/column-header.tsx`.
  - **Example:** On Features, select Move left in the Priority column's menu.
- **Hiding columns:** Anyone who sees a table can hide any column, required ones included, except the column naming each record. A new table is drawn by the shared table, so its columns hide too.
  - **The menus:** Hide column is in the column's menu, with Freeze to here, the width items, and Move left and Move right. The table's Views menu shows the column again; a board's leaves out what only changes the table, as [Menus above a board](dates-timelines-and-boards.md#boards) sets out.
  - **What stays:** A hidden column keeps its filter, its place in the sort and its place in the order. Its filter's pill stays, so nothing narrows the rows unseen.
  - **Frozen columns:** Hiding a frozen column leaves one fewer frozen.
  - **What leaves it out:** An export, and so the question before exporting Personal or Confidential data, and Metrics, whose breakdown or Measure on it drops, as one on a column the role can't see does. The empty row skips it, but still names a required one it needs, such as Site needed. A new record's form shows every column.
  - **Shared views:** Hidden columns reveal no value, so they don't decide who sees a shared view.
  - **Drawn by:** The column menu in `apps/web/src/column-header.tsx`, with the view's hidden columns kept by `withHidden` in `apps/web/src/table-view.ts` and listed by `ViewsMenu` in `apps/web/src/views-menu.tsx`.
  - **Example:** On People, select Hide column in the Site column's menu, then Site under Hidden in the Views menu.
- **Columns hidden at first:** A table may start a column hidden, such as the Key column. Showing one is kept in the view and saved with it, as hiding a column is.
  - **Drawn by:** A column's `hiddenAtFirst`. `apps/web/src/table-view.ts` keeps the view's shown columns, and the server sends and keeps them as `shown` in `packages/shared/src/views.ts`.
  - **Example:** On People, Key under Hidden in the Views menu.
- **Ticking rows:** A table that acts on several rows at once has a tick box before each row's slot. Actions on the ticked rows show in the page's heading (see [Actions on ticked rows](pages-and-panels.md#the-page-heading)).
  - **Ticking every row:** A box in the first header cell ticks every shown row that can be ticked, and says aloud how many are ticked.
  - **Keyboard:** Space on a row's first cell ticks it.
  - **Rows that can't be ticked:** A row that can't be ticked has its box greyed out.
  - **Rows no longer shown:** A row the view stops showing, by a search, a filter or a tab, is unticked.
  - **Linked rows:** Rows that act only together are ticked and unticked together. Each one's tip names the others, three then a count of the rest, such as Linked to the change to Laptop in Equipment. A row linked to one the view hides can't be ticked, and its tip ends not shown in the table.
  - **Drawn by:** `RowTick`, `AllTick`, `tickedOf` and `withTicks` in `apps/web/src/row-ticks.tsx`, given to `RecordGrid` as `ticks` in `apps/web/src/record-table.ts`.
  - **Example:** On the Drafts page's Private tab, as the Engineering Operations Manager, point at the tick box of Equipment.
- **The Key column:** Every shared table whose records have keys has a Key column. It shows each record's whole key and is as wide as the longest.
  - **Its place:** It is hidden at first and placed after the column naming each record.
  - **Sorting and filtering:** It sorts and filters by the key's number.
  - **New rows:** A new row, not yet saved, shows no key.
  - **Drawn by:** `keyColumn` in `apps/web/src/grid-columns.tsx`, placed by `RecordGrid` from the table's `keyOf`.
  - **Example:** On People, choose Key under Hidden in the Views menu.
- **Filtering a column:** A column's filter that offers its empty values, such as Empty, No date or No number, also offers every value that isn't empty, under it and in the same style: Not empty, or Any date and Any number to match No date and No number.
  - **On a choice column:** Not empty comes after Empty, under the choices in use.
  - **One or the other:** Ticking one unticks the other, since both would show every row.
  - **The pill:** Every filter's pill names its column, a colon, then what it filters by, in the filter's own words for empty values, such as Onboarding: contains “plan” or Empty, and Start: from Mar 1, 2024 or No date.
  - **Not empty's pill:** Not empty shows every row with a value, whatever else the filter holds, so its pill names it alone, such as Onboarding: Not empty.
  - **Checkbox columns:** A checkbox column is never empty, so it offers none.
  - **Drawn by:** `FilterForm` in `apps/web/src/table-filters.tsx` and `describeFilter` in `apps/web/src/filter-words.tsx`, with the match in `apps/web/src/table-rows.ts` and the filter's `notEmpty` in `packages/shared/src/views.ts`.
  - **Example:** On People, tick Not empty in the Onboarding column's filter.
- **Filtering across a table:** A filter that is no one column's, such as a feature in any month of a grid of months, has a button of its own after the search field, named for what it filters by, such as Allocations on Capacity's People.
  - **Opening:** it opens the same filter as a column's, beside the button, and focus goes back to the button when it closes.
  - **While it filters:** the button is marked with a dot after its words, as the Draft menu and Views are, the size of a draft's dot and centred on the capitals as every mark is, and its pill names it as a column's does, such as Allocated to: Offline Sync. The dot is drawn by `ChangedWords` in `apps/web/src/status-mark.tsx`.
  - **Kept:** the view, the address and saved views keep it as they keep a column's filter.
  - **Drawn by:** a table's `barFilters` in `apps/web/src/record-table.ts`, each a `BarFilter`, drawn by `BarFilterButton` in `apps/web/src/table-filters.tsx` with `FilterPopover`, and filtering the rows with the draft filter through `filtersBesideColumns` in `apps/web/src/table-view.ts`.
  - **Example:** on Capacity's People, select Allocations, then Offline Sync.
- **A page's own filter:** A filter no one column can say, since column filters are joined by and, is the page's own, such as Features' filter to one customer's features. It is kept in the view, and in the address under its own name, as a page's choices are. Its pill names what it keeps, such as For Bluefin Harbour Authority, before the column filters' pills, which narrow it further. Its × takes it away, and so does Clear all. The count above the table reads as shown of all, as for any filter, or, on a month grid, as that month's shown of all, and Save view names it under Filter.
  - **When to use one:** A page filter reads several columns at once, joined by or, and has its own name in the address and its own words on its pill. A filter of one value no column shows, such as the Draft menu's filter on drafts, is a filter-only column instead, kept with the column filters and pilled as one, its column's name, a colon, then its choices.
  - **Drawn by:** A `PageFilter`, pilled by `FilterPill`, both in `apps/web/src/filter-pills.tsx`, given to `RecordGrid` as `pageFilter` in `apps/web/src/record-table.ts`, with its pill drawn by `ViewBar` in `apps/web/src/table-controls.tsx` and its Save view part by `viewParts` in `apps/web/src/views-menu.tsx`; Features' is `customerFilter` in `apps/web/src/customer-filter.ts`.
  - **Example:** On Projects' Customers tab, choose Show all features in Bluefin Harbour Authority's menu.
- **What the Views menu holds:** Besides the sort, saved views and Clear view, the Views menu may hold choices of which records the table shows beyond its filters, and, while a [table's timeline](dates-timelines-and-boards.md#timelines) shows, Add all. A page's modes and switches stay where they are.
  - **The choice:** It is a ticked item, last in the menu, after a divider, kept in the address and saved with the view, and is offered while it would change the rows or while it is on.
  - **Adding records:** A choice that shows records otherwise left out, such as Show retired, says how many it adds, such as Show retired (1). Save view's Includes names it Show.
  - **Keeping only some:** A choice that keeps only the records matching it, such as Over, says how many it keeps, such as Over (4). With two on, the table keeps the records matching either. Save view's Includes names it Only.
  - **Drawn by:** `hiddenUnlessShown` and `keptByChoices` in `apps/web/src/view-choices.ts`, each giving a `ViewChoice` from `apps/web/src/views-menu.tsx` as `RecordGrid`'s `viewChoices` in `apps/web/src/record-table.ts`, shown by `ViewsMenu` as a `MenuToggle` from `apps/web/src/app-menu.tsx`, and named in Save view's Includes by `viewParts`.
  - **Example:** Show retired (1) in the Views menu on Releases, once Patches' retirement is approved; Over and Under on Capacity's People.
- **Saved views on every page:** Every page with saved views gets them from one hook, so no page has its own. The hook reads the table's views; saves, renames, updates, shares and deletes them; and draws the Save view and Rename view dialogs.
  - **What a view keeps:** The search, filters, sort, groupings, metrics and column choices.
  - **A view's day:** On a page showing a day or month, People, the Org chart and Capacity's grids, Save view offers Keep this day, or Keep this month, to a role offered other days, even with nothing else set. It starts ticked only when the view sets nothing else, and while ticked, Includes names the day. A view kept on a day opens on it, and its line in the Views menu names it, dimmed at the row's end; one keeping none opens on today. Update view keeps the day shown, and none on today. Saving refuses a day the role doesn't see, and a reader whose role doesn't see a shared view's day is sent the view without it, so it opens on today, saying nothing of the plan.
    - **Drawn by:** `keptDaySent` in `packages/shared/src/view-days.ts`, which the server sends each reader through; the page's `ShownTime`, given to `useSavedViews`; and `ApplyView` in `apps/web/src/table-view.ts`, which puts the day in the address.
    - **Example:** As Engineering Director on People, open the Views menu: Next reorganization names its day, dimmed, at the end of its line. As Feature Lead, the same view names no day and opens on today.
  - **Its name:** Unique, ignoring letter case, among each user's personal views on the table, and among the table's shared views the saver sees, so a view kept from them never blocks its name. A reader who sees both may see two shared views of one name.
  - **Personal:** Only its maker sees and changes it, and only they see its changes in the change history. A view the maker's role can no longer use is sent by name and what it's missing, never its filters. It shows dimmed under My views, with a line saying so, and offers only Rename… and Delete…, neither undone.
  - **Shared:** Sharing shows others only the changes made after it. Stopping sharing hides them all again; only the maker may stop sharing, and only while they may still share.
    - **Changing it:** Only the maker, or someone who may share views on the table, updates, renames or deletes one.
    - **Kept from a reader:** A shared view is kept from a reader when it filters, sorts, breaks down, adds up or groups by a column they can't see, at either level, or groups by data they can't see.
  - **Pages not opened:** A role that doesn't open a table's page is sent none of its views. The views are kept, and come back with the page.
  - **The menu:** While a view is applied, Save as new view… sits beside Update view, and Stop sharing makes a shared view personal again. The menu names the view the address started from, marked once the view has changed. With none applied, it is marked once the view differs from the table's default. On a page whose views may keep the day or month shown, that is part of the view: moving off the applied view's day, or with none applied off today, marks it, Update view keeps the day shown, and Today is a change like any other.
  - **One view, two forms:** Features' table and Board share one view, which keeps the Board's columns and card parts, but not which form shows. A table and its timeline share one view the same way, which keeps the rows on the timeline.
    - **The Board's Views menu:** it leaves out what only changes the table (its sort, units, and hidden, frozen, moved and widened columns), which stays in the view and shows again on the table.
    - **Other pages:** each of Projects' tabs has views of its own, while a view on Drafts keeps its tab.
  - **The last view:** A page opened from the menu shows its last view (see [Kept in the address](#the-address)), even when it is the page already open. The server keeps it for each account and page, so it follows the account to another browser.
    - **What it holds:** The tab, the view, the saved view it started from, whether the page shows its table, its timeline or Features' Board, and on a page whose views may keep it, the day or month shown: People's and the Org chart's date, or the month a month grid counts. It never holds the record shown, an open form, a note's panel, or another time shown, such as the Board's first cycle.
    - **Addresses:** An address naming a view, as a link does, wins and becomes the last view. An address naming a tab other than the page's first shows the last view only if it was on that tab. On a page whose tabs are tables of their own, an address naming a record, a column or a note opens its tab, whichever was last shown.
    - **Clear view and history:** Clear view makes the default the last view, on today. A last view isn't a draft and has no history.
    - **Not kept:** Mentions keeps no last view and no saved views: it lists one account's own mentions, so it always opens newest first, its view kept only in the address.
    - **Keeping it:** A filter, sort, breakdown, sum or grouping on a column the table no longer has is left out of it, so the rest is still kept. A drafted column the person sees, their own or one submitted for approval, is kept.
    - **Reading it:** Reading it leaves out what the role can no longer see, as a saved view does.
  - **Drawn by:** `useSavedViews` in `apps/web/src/saved-views.tsx`, keeping the last view through `useLastView` in `apps/web/src/last-views.ts`. The views are in `ViewsMenu` in `apps/web/src/views-menu.tsx`, and the naming dialog is `ViewDialog` in `apps/web/src/view-dialog.tsx`.
    - **The address a page opens on:** `apps/web/src/last-views.ts` also gives `lastViewAddress`, the address a page opens on, given to `RecordGrid` as `saved`, or straight to `ViewsMenu` on the Org chart, which has no table, and `opensLastView`, which says when, with `menuChoice` carried by the menu's links.
  - **Example:** On Releases, type Patches in the search box and choose Save view… in the Views menu.
- **Group by starts with none:** Every table, and every view showing the same records another way, such as a board, opens with its rows in one list, unless [the last view](#tables) groups them. A board keeps a grouping chosen in its table where both offer it.
  - **The menu:** The Group by menu lists None first, then the table's groupings, such as Cycle, Release and Needed by on Features. Choosing None leaves nothing in the address.
  - **The button:** While nothing is grouped, the menu's button reads Group by alone, not Group by: None. Once a grouping is chosen, the button names it, such as Group by: Cycle.
  - **Clear grouping:** While rows are grouped, Clear grouping puts them back in one list, and clears Then by's grouping too. It is set apart at the end of the menu, as Clear view is in the Views menu.
  - **Drawn by:** The `groupings` of a table in `apps/web/src/record-table.ts`, read by `activeGrouping` in `apps/web/src/table-view.ts` and the Group by menu in `apps/web/src/table-controls.tsx`.
  - **Example:** On Features, choose Feature team in Group by, then switch to Board: the rows are feature teams.
- **The groups' order:** Groups run in their first order: earliest first, A to Z, or in their list's order. The group for none, such as No date, No manager or Later, comes last, on every table and board.
  - **Two orders:** While rows are grouped, the Group by menu offers two orders after its groupings, under a line. The second order turns the groups round, with the group for none at the top.
  - **Their names:** They are named by what the groups are: Earliest first and Latest first for times, such as cycles and months; A to Z and Z to A for names, such as managers, feature teams and projects; and List order and Reverse list order for a list's choices, such as statuses.
  - **The first grouping alone:** Then by's headings keep their order under each heading.
  - **Starting again:** Choosing another grouping, None or Clear grouping goes back to the first order.
  - **Part of the view:** Kept in the address and in saved and remembered views, and named in Save view's Includes as Group order. A view without it opens with the first order. The button names only the grouping, since the headings show the order.
  - **Drawn by:** `byGroupRank` and `rankOfNone` in `apps/web/src/row-groups.ts`, from each grouping's `holds`, with the choices drawn by `GroupOrderChoices` in `apps/web/src/table-controls.tsx`, used by every table and by `FeatureBoard` in `apps/web/src/feature-board-view.tsx`.
  - **Example:** On Features, choose Needed by in Group by, then Latest first: No date is the first heading.
- **A record under several headings:** Grouped by a column holding several values, a record has a row under each of its values. Each is its own row for focus and the keyboard. A record with no value shows under the column's words for none.
  - **Its mark:** A dimmed +1, or +2 and on, after its name. Its tip names the other headings, such as Also under P-2001 Crane Control. Grouped by two levels, the tip names each other place by the groups it differs in, giving both as the first, a colon and the second, such as Also under Priya Raman: Northmere.
  - **Counts:** Each heading counts its own records, while the table's count, Metrics and exports count each record once. The table's count and Metrics leave out a record drafted to be removed, unless the removal was rejected, while a heading counts every row it holds.
  - **One record:** A change in one row shows in all, the arrows step through every row, and a draft marks each, with its Live row under each.
  - **Focus:** Closing a record's details puts focus on its cell in the row last used, or else its first.
  - **Drawn by:** `RecordGrid` in `apps/web/src/record-grid.tsx`, with `AlsoUnder` in `apps/web/src/grid-groups.tsx` and `focusRecordCell` in `apps/web/src/grid-row.tsx`; a grouping's `of` gives a record's groups, and `byChoice` in `apps/web/src/choice-grouping.ts` a group for each choice; the Features Board's cards use the same `AlsoUnder`, and `focusCard` in `apps/web/src/feature-card.tsx`.
  - **Example:** On Features, choose Projects in Group by: a feature two projects need shows under both, each row marked +1. On People, choose Feature teams: Lorenza Thiel shows under Payments core and Search.
- **Grouping under each heading:** Once rows are grouped, Then by groups them again under each heading.
  - **The menu:** Then by has its own label, after Group by's choices in the same menu. It offers the same columns less the first, starting with None.
  - **The button:** The menu's button names both, such as Group by: Manager, then Site, so the second level takes no room of its own in the bar.
  - **Taking it away:** Choosing None, or the second level's column, in Group by takes the second level away.
  - **Its headings:** Set in under their first-level heading, smaller and lighter, each counting its own rows. A second-level group with no rows under a heading isn't shown there. Headings don't fold.
  - **Not offered:** A page that draws its rows another way, such as a board, or whose rows are made for their grouping, such as the month grids, offers no Then by.
  - **Drawn by:** `GroupingMenu` in `apps/web/src/table-controls.tsx`, the view's `thenBy` read by `activeThenBy` in `apps/web/src/table-view.ts`, and the headings by the table's rows in `apps/web/src/grid-row.tsx`, with a table's `oneLevel`, in `apps/web/src/record-table.ts`, for rows made for their grouping.
  - **Example:** On People, choose Manager in Group by, then open the menu again and choose Site under Then by.
- **A long heading:** A group's heading stays within the table's visible width, also while the table scrolls sideways. Where its facts, such as a work's Effort and Allocated, don't fit beside its name and count, they move onto a second line, breaking only between facts where that line is too narrow, with nothing cut short and no tip needed. A heading that fits stays on one line.
  - **Drawn by:** The table's rows in `apps/web/src/grid-row.tsx`, with a group's `facts`, each kept whole by `.recordGroupFact`, and `.recordGroupLabel` in `apps/web/src/record-tables.module.css`.
  - **Example:** As the Engineering Manager, on Capacity's People, choose Allocated to in Group by and narrow the window to about 760 pixels: Mobile Approvals's facts, ending Short −0.6, read whole on a line under its name.

## Staying Put

- **Nothing moves while it's being changed:** A row keeps its place and its group while it is edited, until the view next changes, so a sorted or filtered table doesn't jump. A change of the day a page shows, such as People's, lays the rows out again too, as their values that day read. No column's width follows what is typed.
  - **Records added:** Until the view next changes, records the user adds stay at the end, matching or not. Records others add appear at the end only if they match.
  - **Drawn by:** `useShownRows` in `apps/web/src/grid-groups.tsx`.
  - **Example:** On Features, change Report Builder's Target cycle: it stays under its heading until the page is reloaded.

## The Address

- **Kept in the address:** Everything a page shows is kept in its address: the tab, the mode, the view (its search, filters, sort, groupings, metrics, frozen columns, column order, hidden columns, widths and units), the record shown in a panel, an open form, such as New or Fill, a note's panel, a record's discussion, and the date shown.
  - **What that gives:** So reloading shows the same, a shared link shows it to others who may see it, and the browser's Back goes back through what was shown.
  - **A note's panel:** It is kept by its column and its record, whether opened from the record's details or from a table's cell, each kept apart so neither closes the other. It opens as any note does: who may write is decided as it opens, and anything typed but not saved is lost.
  - **A record's discussion:** It is kept by its record's kind and ID, and taken out as another record, or none, is shown. While a message is being written, it stays open whatever the address does, so Back loses no words.
  - **Not kept:** Dialogs and menus aren't kept: a link's request to open a column's menu is taken out of the address once used. A chart's zoom and pan aren't kept, and neither is a selection of rows, such as drafts chosen to approve.
  - **Opened from the menu:** A page opened from the menu, with no view in its address, opens on the tab, mode and view it last showed the account, but not on a record. It opens on the day or month it showed, or on today if it showed today's.
  - **Back's history:** Changing the date shown adds to Back's history, as moving to another page does. So does any other choice of what to show, such as a switch or Show retired. Typing in a search replaces the current entry.
  - **Drawn by:** Each page's search parameters in `apps/web/src/router.tsx` and `apps/web/src/plan-routes.tsx`, with a table's view in `apps/web/src/table-view.ts`.
    - **A note's panel:** On every page, `noteSearch` on the signed-in route in `apps/web/src/signed-in-route.tsx`, with its address from `apps/web/src/note-address.ts`. `useNoteEditing` in `apps/web/src/note-editing.tsx` keeps it, and its row, `Row` in `apps/web/src/record-details.tsx`, opens it again when `useRecordEditing` in `apps/web/src/record-editing.tsx` asks.
    - **A note opened from a table's cell:** `tableNote`, kept and opened again by `useTableNoteAddress` in `apps/web/src/grid-note-address.ts`.
    - **A record's discussion:** `discussion` on the same route, kept and opened again by `useDiscussionOpening` in `apps/web/src/discussion-opening.tsx`. A record's link, `/go/`, passes it on to the record's page, as `discussionLink` in `apps/web/src/record-links.ts` makes it.
  - **Example:** On Projects, select the Customers tab and reload.
- **A record's link:** A link to a record is its kind and number after `/go/`, such as `/go/feature/123`. Its key typed after `/go/`, such as `/go/FEATURE-123`, opens the same.
  - **Opening it:** The link replaces itself with the address of the page that shows the record, details open, so Back returns to where the reader came from. A filled planned hire's link opens the person who filled it.
  - **No record:** A link that opens no record shows "Nothing found for" its key. To those whose History shows the removal, it says the record was removed.
  - **Access history:** Following a link records nothing in the access history; the page opened records what it shows, as always.
  - **Drawn by:** `recordLinkPath` in `packages/shared/src/record-keys.ts`, `followLink` in `apps/web/src/record-links.ts`, `RecordNotShown` in `apps/web/src/go-page.tsx`, and the server's lookup in `apps/server/src/routes/go.ts`.
  - **Example:** Copy Offline Sync's link from its key on Features, then paste it into the address bar.
- **The Org chart's address:** The Org chart keeps feature teams as `teams=feature`, the levels shown as `levels` (a count from the top, or `all`), the team shown alone as `team`, by the manager's Fathom ID, people who have left as `departed=shown`, and the shown person's timeline as `timeline=true`, as People does. `view=feature-teams` opens Feature teams too, and a team named by its manager's Employee ID opens that team.
  - **Drawn by:** The Org chart's search parameters in `apps/web/src/router.tsx`, with its view in `packages/shared/src/view-tables.ts`.
  - **Example:** On the Org chart, choose Feature teams and 3 levels, and reload.
- **Back to another page:** The browser's Back is the way back. A Back to button is offered only where Fathom itself jumps to another page.
  - **Drawn by:** No page offers one.
  - **Example:** None.
- **Kept in this browser:** A person's own settings for how Fathom looks are kept in the browser, not the address: Light or Dark, the collapsed sidebar, side panel widths and shares, the timeline's zoom, and the role last acted as, which the server remembers for each browser. The sidebar's folded sections are the exception: they are kept with the account, as [The Sidebar](pages-and-panels.md#the-sidebar) sets out.
  - **Drawn by:** The piece that owns each, such as `apps/web/src/side-panel.tsx` for panel widths.
  - **Example:** On the Releases page, choose Quarter on the timeline and reload.

## Exporting

- **Exporting what a table shows:** A page whose table can be exported has an Export icon in its heading, before its main action. It opens CSV file and TSV file, and leaves the bar above the table its room for filters. A table offers it only once it says what its export holds.
  - **What it holds:** The file matches the screen: the search, filters and sort, and the columns shown, in their order and units, only those the role sees.
  - **Personal or Confidential data:** An export holding Personal or Confidential data asks first, naming each class in its colour and its columns (see [Data Classes](../../design/pages/administration.md#data-classes)). It is recorded once confirmed and a place to save it is chosen.
  - **Drafts:** As the Draft menu shows them: beside live, each drafted record's draft row, then its Live row; applied, the records as drafted; live only, the records as they are.
    - **The Draft column:** A Draft column says Yes on each row that differs from live, under every choice, and is empty on every other row, so a spreadsheet's filter can leave out either.
    - **The Change column:** A Change column says what the draft does, such as Added, Changed, private, or Added, rejected. Under live only, it says what a waiting draft would change, as its green dot's tip says.
    - **A table without drafts:** Such as Accounts or a private page, its file has no Draft or Change column, and its name says nothing of drafts.
  - **As on:** On a page with a date control, such as People, every row starts with an As on column, the day shown as 2027-03-31, so a file says when its data was true.
  - **Fixed classes:** A table whose columns' classes are fixed rather than set on Data classes, such as Accounts', gives each column its class for the file. Accounts' Name and Email address are Personal, so the file asks and is recorded, but is never refused for the class, since everyone who sees accounts sees them.
  - **The Drafts page:** Its What changes and Reason can name or repeat any detail a draft changes, so each counts as every class the role sees, Personal and Confidential to a role that sees both. An export holding either asks first and is recorded as of Drafts; one with both hidden, or by a role that sees only General data, saves at once. Made by stays General, though it names account holders, so a file without the two is General.
  - **Rows:** Always flat, whatever the grouping, since spreadsheets filter and sort only rows without headings. Total rows are left out; a record under several headings is in the file once.
  - **Values:** Numbers without their unit, which the heading names, such as Effort (PD); days as 2027-03-31; several values joined by a semicolon and a space; notes as plain text in one cell; checkboxes as Yes or No; a link as its address, or its text and its address in brackets.
    - **Values a spreadsheet would run:** A value other than a number that starts with =, +, -, @, a tab or a carriage return gets an apostrophe before it, so a spreadsheet shows it rather than running it.
  - **The file:** UTF-8 with a byte order mark, so spreadsheets read names in any script, and lines ending in a carriage return and line feed. A value holding the separator, a quote or a line break is quoted per RFC 4180, in TSV as in CSV.
  - **The name:** Lower case, its parts joined by underscores and each part's words by hyphens: fathom, the table's name, such as people or allocations-by-month, the saved view if one is applied, the exporter's account name, the Draft view as drafts-and-live or drafts on any table that has drafts, even when the file holds none, and the day shown, such as fathom_people_engineers_engineering-director_drafts-and-live_2027-03-31.csv.
  - **Month grids:** Capacity's grids have a column per month of the grid, each cell holding what it shows, such as Checkout 50%, with Not employed first in a month outside employment. Their months are made from dated details, such as start and end dates, so to a role that sees them the export names those details in its question at their classes, though the cells hold none of them, and asks when any is Personal or Confidential; a role that doesn't is shown only those current today, so its export names none; to a role that sees the hiring plan, planned hires' rows add the hiring plan, as on People. The server records the grid's details whatever the page names.
  - **No Export:** A table whose rows hold the words of messages, such as Mentions', offers none, so no file takes messages out of Fathom.
  - **Rows a role can't see:** Under its choices, after a line, the Export menu reads 5 hidden rows aren't exported., or 1 hidden row isn't exported., dimmed, which each choice gives as its description for screen readers.
  - **Nothing to export:** While the table shows no rows, the Export icon is greyed out, its tip reading There's nothing to export, tied to it for screen readers.
  - **Saving:** The browser's Save dialog opens with the name filled in where the browser offers one, as Chromium browsers do; Safari and Firefox follow their download settings. Cancelling saves and records nothing.
  - **Drawn by:** `PageExportMenu` and `useOfferedExport` in `apps/web/src/page-export.tsx`, its note with `MenuNote` in `apps/web/src/draft-details.tsx`, offered for a table by `useTableExport` in `apps/web/src/table-export.tsx` from the table's `exported` in `apps/web/src/record-table.ts` (`generalExport` there for a table whose data is all General, `fixedClassExport` for Accounts' and Drafts' fixed classes, and `asOn` for the day shown), `ExportQuestion` in `apps/web/src/export-question.tsx`, and the file from `apps/web/src/exports.ts`, a cell's words from a column's `inFile` in `apps/web/src/table-view.ts` where they differ from what it shows, as the month grids' `monthGridTable` in `apps/web/src/team-months.tsx` gives them; the server records the month grids' details with `recordMonthGridExport` in `apps/server/src/data/exports.ts`, and fixed classes with `recordFixedExport` there, from `fixedClassesOf` in `packages/shared/src/exports.ts`.
  - **Example:** On People, as the Engineering Director, choose the Export icon, then CSV file.

## Search

- **Finding rows:** A search field above a table finds rows with every word typed anywhere in them, ignoring letter case and accents. When nothing matches, the table says so.
  - **Keyboard:** Cmd+F on a Mac, or Ctrl+F elsewhere, goes to it from anywhere but a dialog. Esc clears it, then leaves it, going back to the table where it can.
  - **The Key column:** The search leaves out the Key column, since its numbers would match inside other words; a whole key typed finds its record.
  - **The Org chart's finder:** It takes the same Cmd+F or Ctrl+F, and Esc clears it.
  - **Drop-down lists:** Typing in any drop-down list, such as the Org chart's finder, finds options the same way.
  - **Drawn by:** `TableSearch` in `apps/web/src/table-search.tsx`. In a drop-down list, it is the `byWords` filter every `Select` takes from `apps/web/src/theme.ts`; any other searchable Mantine list, such as `MultiSelect` or `Autocomplete`, needs it too.
  - **Example:** Type offline in the search field on Features.
