---
title: "UI Conventions: Pages and Panels"
category: "Standards"
audience: "Contributors"
applies_to: ["apps/web/**", "docs/testing/**"]
dependencies: ["docs/standards/ui-conventions.md", "docs/design/visual-design.md"]
last_updated: "2026-12-06"
---

# Pages and Panels

Part of [UI Conventions](../ui-conventions.md): the top bar, the sidebar, the page heading, links to records, history, details panels, focus, and Help pages. Each entry gives the rule, the shared piece that draws it, and an example from the [fictional data](../../design/development-setup.md#fictional-data).

## The Top Bar

- **Where the user is:** The top bar names the sidebar's section and page. On an address below a sidebar item, such as a Help page, the item's name links back to its page, then comes what the address shows, such as the Help page's title.
  - **Drawn by:** The sidebar's items in `apps/web/src/layout.tsx`, where an item's `detailOf` names what an address below it shows, and, on a page under Mine, `useMinePlace` in `apps/web/src/mine-section.tsx`, naming Mine and the page.
  - **Example:** Select Help pages, then Lists: the top bar reads Help / Help pages / Lists. On a private page named Follow-ups, it reads Mine / Follow-ups.
- **One line:** The top bar stays one line at any width. Where its parts don't fit, the development label, then a private page's name, then the account's name, are cut short with an ellipsis, each with its whole text in a tip while cut, the account's name's on keyboard focus too. A private page's name has its tip on pointing only. On a phone, where the account's name and the label are hidden, the place is cut short too, its section then its page; the account's avatar is never cut, so its menu stays in reach.
  - **Drawn by:** The top bar in `apps/web/src/layout.tsx`, with its parts' room in `apps/web/src/layout.module.css`, the development label by `DevBadge` in `apps/web/src/dev-label.tsx`, and each tip by `useCutTip` in `apps/web/src/cut-tip.ts`.
  - **Example:** As the Engineering Operations Manager, narrow the window to about 680 pixels: the label shows little more than its clone, the name ends in an ellipsis, and pointing at it shows the whole name. At 390 pixels, with Publish showing, the place reads P… / P… and the avatar is whole.

## The Sidebar

- **Folding a section:** Every section's heading is a button with a chevron that folds and opens the pages under it. Every section starts open. The chevron shows while the sidebar is pointed at, on focus, while the section is folded, and always on a touch screen.
  - **Kept for the account:** The folds, and the last page opened in each section, are kept on the server for each account, so they follow the person to any browser. They are read with the session, so the sidebar opens folded as kept, with nothing moving. Each change sends only the section it folds or opens, or its last page, so a change in one browser never undoes another's. When the last of the changes sent is refused, the folds go back to what the server last kept, with a notification saying so; a refused last page goes back quietly, since nobody asked for it and the next page opened sends it again. Until the folds are read, a heading doesn't fold, and a notification says they couldn't be read.
  - **The last page opened:** Under a folded heading, the current page still shows, alone, so the sidebar always says where the user is. Once a page in another section is opened, it stays there, unmarked, until another of its section's pages is opened, so a folded section keeps the page the user goes back to.
  - **What's after the pages:** A section's own controls after its pages, such as Mine's New page, hide while it is folded.
  - **The collapsed rail:** It follows the folds, by the same rule, so it lists what the open sidebar does: a folded section is its heading's thin line alone, but for its last page opened. Its headings can't fold, so a section is folded or opened from the open sidebar. An open long section shows its first 8, as below.
  - **Drawn by:** `SidebarGroup` in `apps/web/src/sidebar-group.tsx`, given each page as an entry with its `key` and whether it is `current`, and its controls as `after`. The folds come from `useFolds` in `apps/web/src/account-settings.ts`, kept under each section's `key` in `apps/web/src/navigation.ts`, and Mine's in `apps/web/src/mine-section.tsx`, each one of `sidebarSections` in `packages/shared/src/account-settings.ts`, by `GET` and `PATCH /api/account-settings`. Which page is current is `currentWhen` in `sidebar-group.tsx`, shared with each link's marking, and which page a folded section shows is `foldedShown` in `apps/web/src/folds.ts`.
  - **Example:** Select the Plan heading and reload: Plan stays folded. Open Projects: it shows alone under Plan. Open People: Projects stays under Plan, unmarked.
- **A long section:** A section whose pages can grow, such as Mine, shows its first 8, then Show all (n), counting every page, which then reads Show less and keeps its place and focus. It unfolds in place, with no search.
  - **A page past the first 8:** While it is open, it shows alone after the first 8, keeping the fold shut so the sidebar doesn't grow as pages are opened. A details panel's long list instead opens its fold for the item it keeps shown.
  - **In the rail:** The first 8, then a ⋯ named Show all (n) in its tip.
  - **Drawn by:** `firstFewShown` and `showAllWords` in `apps/web/src/folds.ts`, which `FoldedList` shares, and `ShowAllControl` in `apps/web/src/mine-section.tsx`.
  - **Example:** As a person with 10 private pages, Mine shows 8 of them, then Show all (10), then New page.
- **The current page:** It takes [a selected row's](drafts-and-values.md#drafts) mark, the same thin bar at its left edge and square shape, on the sidebar's colours: the sidebar's hover fill and the bar a selection has on a dark surface, since the sidebar is dark in light and dark alike. Its square shape beside the rounded hover fill of the other pages is a deliberate exception, keeping the mark the same as a selected row's.
  - **Drawn by:** `current` in `apps/web/src/layout.module.css`, composed from `selectedRow` in `apps/web/src/lists.module.css`, given to each link by `sidebarLinkProps` in `apps/web/src/sidebar-group.tsx`.
  - **Example:** Open Projects: it is marked in the sidebar as the record whose details are open is in its table.

## The Page Heading

- **The row under the heading stays put:** Every page's heading is one line: the title; where the page shows its records more than one way, the switch between them, centred on the title's line; and the page's actions at the right. A page's tabs, such as Projects', also sit there, after the title.
  - **Tabs that don't fit:** Whenever the heading can't hold the whole title, the tabs and the actions on one line, at any window width, the tabs take one line of their own under the title and the actions, on every page with tabs. The title and the actions keep one line, the title cut short where it must be. The tabs take the same line on every tab of a page: the line needed by the tab with the widest actions on any view, so switching tabs or views never moves the heading. Once wider actions have shown, such as for ticked rows, the tabs keep that line until the page is left. The tabs go back beside the title only once the heading has room to spare, so they don't jump between the two.
  - **A long title:** It is cut short with an ellipsis, with its whole text in a tip on pointing, or when focus lands on it from the keyboard. The heading's title can take focus but has no stop for Tab, so a page landed on, such as after removing the open one, can put focus there.
  - **No added rows:** Nothing adds a row between the heading and the search row, so the search row never shifts between pages.
  - **Height and gap:** On every page the heading is a button's height; with the tabs on their own line, each of its lines is. The gap under it is the theme's medium spacing.
  - **Drawn by:** `PageHeader` in `apps/web/src/page-header.tsx`. Its `beside` holds the switch, `ModeSwitch`, and its `tabs` the tabs, `HeadingTabs` with each tab's content in `HeadingTabPanel`, all in that file. Whether the tabs fit is measured by `useTabsOnOwnLine` in `apps/web/src/heading-fit.ts`, with each tab's actions given to `PageHeader` as `tabActions`, and their own line is in `apps/web/src/page-header.module.css`.
    - **The theme's height:** The heading's height is the theme's `--fathom-heading-height` in `apps/web/src/theme.ts`. Each page puts the gap after it.
  - **Example:** Table and Board beside the Features heading.
- **A page's ⋯:** A page with actions of its own, such as a private page's Rename page… and Remove page…, has a ⋯ last at the heading's right, read as Actions for and the page's name, drawn as a side panel's ⋯ is.
  - **Removing the open page:** It opens the next page in the sidebar's section, or the one before if it was last, or the Overview if none is left, with focus on that page's heading. Undo puts the page back in its place and opens it again.
  - **Drawn by:** `PageMenu` in `apps/web/src/page-menu.tsx`, on `PanelMoreMenu` in `apps/web/src/panel-menu.tsx`, given to `PageHeader`'s `action`, with renaming and removing in `apps/web/src/mine-changes.tsx`.
  - **Example:** On a private page, select the ⋯ at the right of its heading.
- **Actions on ticked rows:** While a table's rows are ticked, the actions on them join the page's actions at the right of its heading. Each names how many it acts on, such as Approve 3 drafts… or Publish 2 changes. Nothing is added between the heading and the table.
  - **Drawn by:** The page's `PageHeader` `action`, as in `apps/web/src/drafts-page.tsx`, with the ticks from `apps/web/src/row-ticks.tsx`.
  - **Example:** On the Drafts page's To decide tab, as the Engineering Director, tick any row: Reject… and Approve 1 draft… show at the right of the heading.

## Links to Records

- **A record with an ID:** Wherever a project or proposal is named, in a cell, a link, a picker or a filter, its ID comes before its name, so similar names are told apart. The ID is dimmed in cells and links. Its details panel's title does the same; notifications name it alone.
  - **Drawn by:** `RecordName` in `apps/web/src/record-details.tsx`.
  - **Example:** P-2001 Crane Control.
- **A record's key:** A record's key, such as #FEATURE-123, shows small and dimmed under its details' title and under a card's name. [Record key](../../design/domain-model.md#change-and-history-entities) sets out which records have keys.
  - **Copying:** The key under a title is a button whose menu offers Copy link and Copy key. The menus of a row, a card, an Org chart card's right-click and an added column offer Copy link. A private page's columns have no key, so their menus don't. A page with a key, such as a private page, offers Copy link and Copy key in its ⋯ instead, and its key never shows on the page itself, even when a view shows the Key column, which is about its rows. Copying changes nothing in view, so a notification says it was done.
  - **Not yet saved:** A record not yet saved shows no key and offers neither.
  - **Drawn by:** `RecordKey` and `CopyLinkItem` in `apps/web/src/record-key.tsx`, with a panel's key in `RecordPanel`'s `subtitle` in `apps/web/src/record-details.tsx`, and a table's `keyOf` in `apps/web/src/record-table.ts` for its row menus, Key column and search by key.
  - **On the Drafts page:** A draft's row and details carry its record's key. Each draft named under Approved with it, Waiting on it and Linked to comes after its record's key, small and dimmed, as a project's ID comes before its name. A draft of the planning settings has none.
    - **Drawn by:** The table's `keyOf` from `placeKey` in `apps/web/src/draft-places.ts`, and `KeyedName` in `apps/web/src/record-key.tsx`.
  - **Example:** The key under Offline Sync's title in its details beside Features.
- **A key in text:** A key in a note's or message's words, such as #FEATURE-123, or a link to a record whose words are its address, shows as the key, dimmed, then the record's name, linked to the record's details on its own page in the same tab. A reader not shown the record sees its kind alone, dimmed and not a link, such as a planned hire, the same for a removed record and a key naming nothing. Until the name comes, and if it can't, the key shows as typed.
  - **Its own words:** A link to a record with words of its own keeps them, and opens the record in the same tab.
  - **Left as typed:** A key in code or in a link's words, in a Notes cell's first words, and every key on a Help page.
  - **In a Web link cell:** A cell whose address is a link to a record shows it the same way, unless the link has text of its own.
  - **Together:** Every key on a page or panel is named at once, 200 to a request.
  - **Drawn by:** `RecordKeyName` in `apps/web/src/record-key-name.tsx`, for keys `rehypeRecordKeys` in `apps/web/src/note-keys.ts` finds for `NoteView`, and for `LinkCell` in `apps/web/src/link-field.tsx`; names from `useRecordName` in `apps/web/src/record-names.ts`, given by the server's `nameRecords` in `apps/server/src/data/record-names.ts`.
  - **Example:** Cedar Valley Clinics' note on Projects' Customers tab.
- **Following a link:** A record named in a details panel links to its details, on its own page or tab, and the browser's back button goes back.
  - **Another page:** A link to a record on another page, such as Show in People on the Org chart, opens that page with the record's details open, not just a search for it. A project or proposal named in a feature's details on Features opens on Projects the same way, and Back returns to Features as it was.
  - **On Releases:** Each link opens on its own tab: a release's details link its schedule and cycles; a cycle's, its release and schedule; a schedule's, its current cycle and next release. A schedule's details also offer Show its releases and Show its cycles, opening those tabs filtered to it.
  - **On the Drafts page:** A draft's details offer Show on and its record's page, such as Show on People, only for a role that opens that page. The link opens the record, with its details open where that page has them. Under Linked to, each change links to its own details beside the table.
    - **Named in words:** The drafts under Approved with it or Waiting on it are named in words, not as links, as a decision's dialog names them: a recorded exception.
  - **On the Data classes page:** A column's or list's details end in Show on People or Show on Lists, in the same way.
  - **Drawn by:** `RecordLink` in `apps/web/src/record-details.tsx`; the server's lookup by `goRoutes` in `apps/server/src/routes/go.ts`; Show on by `ShowOnLink` in `apps/web/src/show-on-link.tsx`, given to the Drafts page as the route's `recordLink` in `apps/web/src/router.tsx`, and to a data class's details with `classPlaceOf` in `apps/web/src/data-classes-table.tsx`.
  - **Example:** A customer in Offline Sync's details opens Projects' Customers tab with that customer's details.
- **Opening from a table:** On every table, a row opens its own record's details from the details button over its Name cell, or Show details in its menu, as [A row's controls](tables.md#tables) sets out.
  - **Other records in a cell:** Another record named in a cell, such as a project's features, is a link to its details on its own page, as in Following a link.
  - **Drawn by:** `RowControls` in `apps/web/src/row-controls.tsx`, through the table's `showDetails` in `apps/web/src/record-table.ts`.
  - **Example:** Point at any row on People.
- **Several records in a cell:** A cell naming several records lists them on one line, cut short where they don't fit, with every name in its tooltip, one to a line.
  - **In a details panel:** A details panel lists them one to a line, each linked to its record.
  - **A short list:** A list of records in a panel, such as a release's, cycle's or schedule's Features or a project's or release's Activities, folds past its first five as [A long list](#details-panels) sets out, and reads None when empty. Under it, buttons act on them: Show on Features and Show on the Board for features, and Add activity, for those who may, for activities.
  - **Show on its page:** For activities, the row's name is a link whenever there is one, showing them on their own page filtered to the record, read by its name and the page, such as "Activities, show on Activities". The record's ⋯ menu offers the same whenever the link shows, such as Show on Activities, and no button under the list does.
    - **Example:** Crane Control's Activities row and its ⋯ menu.
  - **Drawn by:** The cell's kind in `apps/web/src/cell-kinds.tsx`, its column from `recordsColumn` in `apps/web/src/plan-table.tsx`, and its tip from `TableTips` in `apps/web/src/table-tips.tsx`. In a panel, `RecordLinkList` in `apps/web/src/record-details.tsx`, with `ShortList` in `apps/web/src/short-list.tsx` for a short list, used by `FeatureList` in `apps/web/src/release-features.tsx` for a record's features. A row's name as a link, from its column's `showOn`, drawn by `Row` in `apps/web/src/record-details.tsx`, with `ShowOnItem` there for the menu, and for activities `activitiesShowOn` and `listingActivities` in `apps/web/src/activity-list.tsx`.
  - **Example:** Crane Control's Features cell.
- **Files:** A Files cell names its files on one line, as Several records in a cell does, and is read only: files are added and removed only in the record's details, its New form, or a dialog that changes it, such as Edit milestone.
  - **Opening from the cell:** For those who may change the record, the cell opens as [A cell that opens a form](entering-and-saving.md#entering-data) does, from Enter, F2, a double click or its pencil, named Change and the column, such as Change Attachments: it opens the record's details, or the dialog that changes it where it has no details, with focus on Add files. Details already open take focus there too.
  - **Pasting:** With the cell selected, or focus in the files' row in the details, Cmd+V or Ctrl+V adds the files the clipboard holds, as Add files does, with the same checks, saving and Undo. A screenshot, which the browser names `image.png`, is named by when it was pasted, by the computer's clock, such as Screenshot 2026-12-03 at 14.05.32.png, so a day's screenshots differ; an image copied from a file keeps its name. A refusal from the cell shows under the table's row, in the details' words. Pasted text is left as it was, and nothing is pasted for a role that may not change the record.
  - **In a details panel:** Its row lists the files one to a line, newest first, or None, dimmed. An image's name (PNG, JPEG, GIF or WebP, by the file's stored type) opens its preview; any other name downloads the file. Its ⋯ offers Download and, for those who may change it, Remove file…, in red, which asks first, as [Removing a file](entering-and-saving.md#saving-and-undo) sets out. Add files, under the list, opens the browser's chooser; every file chosen is checked before any is sent, so one refused adds none, and the row says why.
  - **A preview:** It opens stacked under the details, as a note does, and is kept in the address as a note is, so a reload opens it again; an address naming a file the record doesn't hold, another record's, or one that isn't an image, opens nothing and says nothing. Once the record no longer holds the file shown, as after Remove file…, Undo or another editor's removal, its preview closes, as soon as the change is saved, so an Undo the server refuses leaves it open. Its title is the file's name, with Maximize and Close preview, and Esc closes it, putting focus back on the name. As it opens, the details above keep that name in view. The whole picture shows, keeping its shape, as wide as the panel unless that would make it taller than the panel's body, so a short panel shows it smaller; it is read by the file's name, drawn by the browser from the file's download address; if it can't be loaded, the panel says so, with Try again. Download sits at its foot, outlined. On a narrow screen it covers the screen, as any stacked panel does.
  - **In a dialog changing a saved record:** As in its details, and saved with the dialog. An image's name downloads it there too, with no preview, as in Edit milestone, since milestones have no details yet. A Save that removes a file offers no Undo.
  - **In a New form:** The record isn't saved yet, so names are plain text, the ⋯ offers Remove file alone, and it takes the file out without asking.
  - **Drawn by:** `FilesCell` in `apps/web/src/files-field.tsx`, the cell's kind's `Cell` in `apps/web/src/cell-kinds.tsx`, and `FilesField` there, which `editingOf` in `apps/web/src/record-editing.tsx` draws for a Files column, given the record's `FilesPlace`; `readOnlyInCell` in `apps/web/src/grid-columns.tsx` keeps its cells read only. `filesOpening` in `apps/web/src/files-opening.ts` gives a Files column its `opens`, from the table's `showDetails`, or its `showFiles`, such as Milestones', with focus put on Add files by `focusOnOpening` and `useDetailsFocus` in `apps/web/src/details-focus.ts`. An image's preview is opened, and closed as its file is removed, by `filePreviews` in `apps/web/src/file-preview.tsx`, through the `preview`, `previewing`, `discard` and `saving` of `useNoteEditing` in `apps/web/src/note-editing.tsx`, which draws `FilePreview` there in a note's place, kept in the address by `openFileValue` and `besideSearch` in `apps/web/src/note-address.ts`; which types are images is `imageTypes` in `packages/shared/src/files.ts`. Files chosen or pasted are added by `addFiles` in `apps/web/src/file-adding.ts`, with pasted screenshots named by `pastedFiles` there and `pastedFileName` in `packages/shared/src/files.ts`; a cell's paste is in `useFilePasting` in `apps/web/src/grid-file-pasting.ts`. `takesFiles` in `apps/web/src/grid-columns.tsx` says whether a Files cell may be changed, which both its opening and its pasting ask.
  - **Example:** Crane Control's Papers cell on Projects.

## History

- **An entry:** Each entry is a sentence naming who did what, with details dimmed after a colon. Entries run newest first, each with its day, year and time. An entry worth a second look ends in a grey Worth checking box, as a fact does, since a dot always means a draft.
  - **Drawn by:** `EntryList`, `EntryRow`, `EntryDetails` and `WorthChecking` in `apps/web/src/history-entries.tsx`.
  - **Example:** The seeded rejections on the Change history page.
- **A change in words:** Wherever a change is described (a record's menu, a draft's details on the Drafts page, the change history), the field is semibold and each value sits on a light ground, like a value in code.
  - **Punctuation and short values:** A comma or semicolon straight after a value sits against it, and a short field's name or value, such as Week starts on or Mon, Tue, Wed, Thu, Fri, is never split over two lines.
  - **In a table's cell:** In a table's cell, such as the Drafts table's What changes, it is lighter: the field in medium weight and each value on a fainter ground, so a column of changes doesn't outweigh the rows' names.
  - **Drawn by:** `PhraseText` and `PhraseList` in `apps/web/src/phrase.tsx`, with `PhraseList`'s `light` for the lighter form.
  - **Example:** The seeded draft of the Level column, Name from Level to Grade, in the Drafts table's What changes and in its details.
- **A message's words:** An entry for a message has the message's words as plain text under its line, dimmed and folded after two lines, with Show more to unfold them in place.
  - **Drawn by:** `FoldedWords` in `apps/web/src/folded-note.tsx`, inside `Line` in `apps/web/src/change-history-page.tsx`.
  - **Example:** A message posted on a person, then edited, on the Change history page.
- **A record's own history:** A history in a record's details has a row per change, newest first, with a draft's row first, after its dot. Each row is dated the day it was drafted and keeps that date once approved. A row is never removed or struck through, since history is not undone.
  - **Drawn by:** `ScopeHistory` in `apps/web/src/scope-history.tsx`.
  - **Example:** Fleet Tracking Bid's scope history, where Report Builder was removed with a reason.

## Details Panels

- **One frame:** Every details panel is drawn in the one side panel frame. One shared piece spaces its sections; no panel spaces its own.
  - **Drawn by:** `SidePanelFrame` in `apps/web/src/side-panel.tsx`, through `RecordPanel` in `apps/web/src/record-details.tsx`, whose `subtitle` holds a record's key under its name, with `DetailSections` there spacing the sections.
  - **Example:** Any seeded person's details beside People.
- **A panel's menu:** A record's details panel has a ⋯ at its top, before its close ×, named Actions for the record.
  - **The same menu:** it opens the menu of the record's row on its table, less Show details: the same items, words and order, such as Copy link, Approve draft…, Reject draft…, Publish draft…, Resubmit and Discard draft.
  - **Acting:** each item does what it does from the row, and focus stays in the panel: once a dialog one of the table's own items opened closes, such as Edit… or Change class…, it goes back to the ⋯.
  - **A record that goes:** Discarding the draft that added the record takes it away, so focus goes to the table. On the Drafts page, discarding any draft takes its row away, so focus goes to the table too, as it does after Remove row on a private page.
  - **Esc:** Esc closes the menu alone, keeping the panel open, as it does any dropdown open in a panel, such as a select's choices; the next Esc closes the panel. `SidePanelFrame` in `apps/web/src/side-panel.tsx` leaves an Esc that closes a dropdown to it.
  - **Nothing to offer:** A panel whose record's row would offer only Show details has no ⋯.
  - **Buttons at its foot:** A panel's main actions also show as buttons at its foot, after its sections, in the same words as in its ⋯, for those who may use them, such as Edit… under a role's Grants. They open what the same items in the ⋯ open, and focus goes back to the button once what it opens closes. A button whose ⋯ item is turned off is turned off too, with its reason under it, such as Change class… on a data class the role can't see.
    - **Drawn by:** `PanelButtons` in `apps/web/src/record-details.tsx`, used by a role's, an account's, a draft's and a data class's details, with `ReasonedButton` in `apps/web/src/turned-off.tsx` for one turned off with its reason under it.
    - **Example:** On Roles, as the Administrator, open Engineering Director's details: Edit… is under Grants.
  - **Panels with their own:** A list's panel on the Lists page keeps its own menu of the list's drafts, and a feature team's panel on the Org chart its buttons at its foot, since neither is a shared table's record. A person's details beside the Org chart, which has no table, have none.
  - **Drawn by:** `usePanelMenu` in `apps/web/src/panel-menu.tsx`, its ⋯ named by `panelMenuId` there for focus to go back to, on `PanelMoreMenu` there, which draws every ⋯ menu in a panel, placed by `RecordPanel` in `apps/web/src/record-details.tsx` and `DraftPanel` in `apps/web/src/drafts-panel.tsx`, with the items from the table beside it, `RecordGrid`, by `panelMenuItems` in `apps/web/src/row-menus.tsx`, the one piece the row's menu draws.
  - **Example:** On People, as the Engineering Operations Manager, open Mariana Metz's details and select its ⋯.
- **Follow the Person panel:** Every record's details follow Person details: the record's name and draft mark at the top, then headed sections of its own rows, then the columns an organization added, under Columns, then any sections about the records it links to, such as a person's Reporting and Feature teams. A private page's row has only its maker's columns, so they are all under Details. A panel never mixes in another layout, such as labels over form fields.
  - **Labels:** A label sits beside its value while the panel is wide and over it once narrow. The labels form a column as wide as the section's longest, up to half the panel, so none wraps.
  - **Pencils:** Each value that can be changed has a pencil at its right, named Change and the label. One pencil shows in a panel at a time: the pointed row's while the pointer was used last and is over the panel, or else the focused row's, so the keyboard still shows where it is. It always shows on a screen that can't be pointed at, as a table's cells do.
  - **Clicking the row:** Clicking anywhere on the row, label included, does the same as its pencil, and the row turns the hover grey while pointed at.
  - **Drawn by:** `RecordSection`, `Row`, `changeButton` and `RecordLink` in `apps/web/src/record-details.tsx`, with `useRecordEditing` in `apps/web/src/record-editing.tsx` for the pencils, which follow the input used last through `followLastInput` in `apps/web/src/last-input.ts`. Rows outside a side panel or dialog, as on Planning settings, sit in an element given `pencilsArea` from `apps/web/src/side-panel.tsx`, so one pencil shows there too; and `ValueField` there for a value typed in place, which a scope history's reason for a removal also uses.
  - **Example:** Any seeded person's details beside People.
- **A draft's details:** A draft's details, beside the Drafts table, follow Person details. They show, in order:
  1. **The top:** The draft's record after its dot, with any fact boxes, and its record's key under it, with the ⋯ of [A panel's menu](#details-panels) before the close ×.
  1. **Under Details:** The table's columns, with What changes in its full form.
  1. **Under Approved with it, or Waiting on it once rejected:** The other drafts that deciding it takes along.
  1. **On Not published, under Linked to:** The user's own changes it is published and discarded with.
  1. **Then Approve draft… and Reject draft…:** While the role may decide it now, or else a dimmed line saying why not, such as Back with its maker to change and resubmit.
  1. **Last:** A link to its record on its own page.
  - **Drawn by:** `DraftPanel` in `apps/web/src/drafts-panel.tsx`, on `RecordSection`, `Row` and `RecordLinkList` in `apps/web/src/record-details.tsx`. The reasons' words come from `apps/web/src/draft-details.tsx`, which the row's menu shares.
  - **Example:** On the Drafts page's To decide tab, the details of Silje Holm-Schrøder's draft, approved with the new list, column and choice it uses.
- **A long note:** A note in a record's details folds to about its first dozen lines, ending in a short fade; a note that fits shows in full.
  - **Show more:** Show more under it opens the note in its own panel, as it reads, read only for those who may not change it.
  - **The row's button:** In place of a pencil, the note's row has the button for opening beside: a box with its right side marked, shown as a pencil is.
  - **No note panel to open:** A panel with no note panel to open, such as a person's details shown for another day, unfolds the note in place with Show more and folds it again with Show less.
  - **Drawn by:** `FoldedNote` in `apps/web/src/folded-note.tsx`, on Mantine's `Spoiler`, its fade's height from the theme's `--fathom-note-fade` in `apps/web/src/theme.ts`; the button by `OpenBesideButton` in `apps/web/src/row-controls.tsx`, which tables' details buttons share.
  - **Example:** Jarrod Mante's Onboarding note on People.
- **A record's discussion:** The last row under a record's Details is Discussion, for roles that read the record's discussion. Its value is how many messages it holds, such as 8 messages, semibold in the link colour while any are new, read aloud as 8 messages, 2 new; None when it holds none. A person's and a planned hire's carry the Personal class's mark before Discussion, as the panel's title does.
  - **Opening:** Clicking anywhere on the row, or its button for opening beside, opens the discussion in its own panel stacked under the details, titled Discussion, with Maximize, as a note's panel is. Focus goes to its title, and closing it puts focus back on the row's button. Showing another record closes it.
  - **The messages:** Oldest first, opening scrolled to the newest, each with its author, semibold, its time dimmed and "edited" after a changed one, and its words as a note reads; a deleted message reads Message deleted, dimmed and in italics, in its place. Show earlier messages at the top reads the hundred before.
  - **Writing:** Add message, outlined at the left of the panel's foot, opens the message editor in its place, with Cancel and Post under it; Post, or Cmd or Ctrl+Enter, posts. The editor then closes, with focus back on Add message. While a message posts, Cancel is turned off and the panel stays open.
    - **The editor's height:** The messages and the editor share the panel's height, the editor taking 60% at first, and scrolling in its share. The edge between them, described under Resizing a writer, gives either more.
  - **Refusals:** A refusal is in red under the editor, which is outlined in red. Message needed goes once words are typed.
  - **Esc:** With the editor closed, Esc closes the panel. In the editor with nothing typed, Esc closes the editor; with words typed, it does nothing.
  - **Read:** Opening the discussion marks it read up to the newest message shown, so the row's count turns plain at once.
  - **Drawn by:** `DiscussionRow` in `apps/web/src/discussion-row.tsx`, on the details' `Row`, and `useDiscussionOpening` in `apps/web/src/discussion-opening.tsx`, the row given by `ColumnDetails` in `apps/web/src/column-details.tsx` for the plan's records, by `PersonPanel`, and by a release's and a schedule's details; the panel by `DiscussionPanel` in `apps/web/src/discussion-panel.tsx`, its editor by `useNoteWriter` with `messageWriting` in `apps/web/src/note-writer.tsx`.
  - **Example:** Offline Sync's details on Features, as the Engineering Director.
- **A long list:** A list in a record's details, such as a schedule's cycles, folds as a long note does.
  - **From its start:** From where it starts, such as the current cycle, it shows its first few, with Show all (n) under them, which then reads Show less.
  - **Earlier items:** Items before the start fold above it, behind Earlier cycles (n), which then reads Hide earlier cycles. While they do, the control under the list reads Later cycles (n), then Hide later cycles.
  - **The controls:** Each control keeps its place and focus, so nothing moves under it. Every fold's control, a long note's Show more included, is a plain link in one small style.
  - **Drawn by:** `FoldedList` in `apps/web/src/folded-list.tsx`, its words from `showAllWords` in `apps/web/src/folds.ts`, which the sidebar shares, with the controls' style `foldControl` from `apps/web/src/folded-note.tsx`.
  - **Example:** A schedule's Cycles in its details on Releases.
- **Columns follow the panel's order:** A table's default column order and its details panel's sections and rows follow one shared definition.
  - **Drawn by:** `inGroupOrder` in `apps/web/src/record-table.ts`, from `featureColumnGroups` in `apps/web/src/feature-table.tsx`, `activityColumnGroups` in `apps/web/src/activity-table.tsx`, whose shared columns come from `planningColumns` in `apps/web/src/planning-columns.tsx`, and `projectColumnGroups`, `customerColumnGroups` and `proposalColumnGroups` in `apps/web/src/project-grids.tsx`; on People, `columnsFor` in `apps/web/src/people-grid.tsx`, whose order Person details' Details section keeps.
  - **Example:** Features, whose columns start Name, Status, Description, Notes, as its details' Details section does; Projects' Customers tab, whose columns run Name, Description, Notes, Projects, Proposals, Features.
- **Actions on a list in a panel:** Actions on a list inside a details panel sit under the list, at its left, as outlined buttons without an icon, the main one first. They sit where the next item would go, and the list's heading stays plain, like every other section's.
  - **Pickers:** A picker that adds to the list, such as a feature team's Add member, is such an action: an outlined button under the list that opens the picker.
  - **Drawn by:** Each panel draws its own; a record's details draw a list's from its column's `chooseWords` and `adds`, in `DetailRow` in `apps/web/src/column-details.tsx`.
  - **Example:** Add member under a feature team's members, in its panel on the Org chart's Feature teams, or Choose features and New feature under a proposal's Features, in its details on Projects.

## Panels and Focus

- **Opening and closing:** Choosing a record opens its details in a side panel, at its own address. Esc, the close button, the record's row's details button, or a click on the page outside the panel, the rows and the controls closes it.
  - **Narrow screens:** On a narrow screen, the panel covers the screen and keeps focus until closed. Of panels stacked, the one opened last shows, such as a New form opened from a picker in a record's details, and closing it shows the one in front before it again. Of panels opened together, as on opening an address, the top one shows.
  - **Panels listing records:** A panel listing records, such as the Org chart's Teams, is also a side panel at its own address, never a drawer.
  - **Drawn by:** `WithSidePanel` and `SidePanelFrame` in `apps/web/src/side-panel.tsx`.
  - **Example:** Offline Sync's details on Features.
- **Resizing a stack:** Panels stacked in the side column, such as a record's details over its note, its timeline or Metrics, share the column's height, with an edge between each two that drags their shares, as the side column's own edge drags its width. Each keeps at least a fifth of the height it shares with the panel beside it, and the shares are kept in the browser, as widths are. No stack opts out, since one that did couldn't be resized.
  - **A New form:** The one exception: a New form stacked under a record's details is as tall as what it holds, since it is filled in and closed.
  - **Drawn by:** `PanelStack` in `apps/web/src/side-panel.tsx`, its shares kept by `useStackHeights` there, with the least and the step in `stackShares` in `apps/web/src/height-share-edge.tsx`, and the edge by `HeightShareEdge` in `apps/web/src/height-share-edge.tsx`, from `ResizeEdge` in `apps/web/src/resize-edge.tsx`; a New form's height by its panel's `fits`, set by `apps/web/src/add-from-panel.tsx`.
  - **Example:** On People, open Jarrod Mante's details, then Show timeline, and drag the edge between them.
- **Resizing a writer:** While a discussion's message is written, an edge between the messages and the editor shares the panel's height, dragged or moved by the arrow keys as a stack's edge is, each press 5% of the height. The messages start with 40%. Each keeps at least a fifth, and the editor at least its controls and three lines, so in a short panel the messages give way first and the edge stops where the editor does. The share is kept in the browser, as a stack's are.
  - **Drawn by:** `PartsShareEdge` in `apps/web/src/height-share-edge.tsx`, placed above a panel's foot by `SidePanelFrame`'s `footEdge` in `apps/web/src/side-panel.tsx`, the share kept by `useKeptShare`.
  - **Example:** On Features, open Offline Sync's details, then Discussion, select Add message, and drag the edge above the editor.
- **Maximizing:** A panel stacked under another, such as a note or an image's preview under a record's details, or Metrics, has a Maximize button before its close button, showing four corners pointing out. It gives the panel the side column's whole height, folding away the panels above it, which keep what they hold.
  - **Restoring:** The button then shows the corners pointing in, named Restore, and brings them back as they were. Opening or closing any panel restores the stack too, so a panel opened shows.
  - **Not kept:** Maximizing is layout, as the panels' heights are, so the address doesn't keep it, and neither does the browser.
  - **No Maximize:** The top panel has no Maximize, and nor does a narrow screen, where only one panel shows.
  - **Drawn by:** `SidePanelFrame` in `apps/web/src/side-panel.tsx`, given its place in the stack by `PanelStack` there, with `maximizable` and `maximizedPanel` deciding which panel may be maximized and which is.
  - **Example:** On People, open Jarrod Mante's details, then his Onboarding note, and select Maximize on the note.
- **Focus goes where expected:** Opening a panel or dialog puts focus on its first thing to read or change, such as the record's name. Closing it puts focus back where it was opened from, such as the record's Name cell. If the table doesn't show the record, focus goes to its name on the table's timeline, or else to the table's active cell, or to the page's heading if there is no cell.
  - **A New form:** Opening a New form, on its own page or stacked under a record's details, puts the cursor in its first field typed into, such as Name, ready to type into, never on its title, which can't be changed. Esc in that field, with nothing typed to undo, closes the form, asking first when anything was entered. Enter in a field typed into adds the record, as Add does, refusing what Add would refuse; in a planned hire's Fill form, it fills the hire, as Fill does.
  - **Fields:** Choosing the × in a field keeps focus in the field. A value opened for changing in a details panel has its text selected, so typing replaces it.
  - **Drawn by:** `focusSoon` and `selectSoon` in `apps/web/src/focus.ts`, with `SidePanelFrame` in `apps/web/src/side-panel.tsx`; a New form's first field by `NewRecordPanel` in `apps/web/src/new-record-panel.tsx`, through `firstTypedInto` and `useFocusOnOpen` in `apps/web/src/record-editing.tsx`, which the Fill form shares; Enter by `NewFormEnter` and `useAfterUpdate` in `apps/web/src/new-form-enter.ts`.
  - **Example:** Close Offline Sync's details: focus is back on its Name cell. On Projects, select New project: the cursor is in Name.

## Help

- **A Help page:** A Help page is drawn as [Visual Design](../../design/visual-design.md#layout) sets out, its text through the one rendering every note uses, never its own renderer, and its diagrams as [Help Page Standards](../help-pages.md#rules) sets out. Help is reached only from the sidebar's Help section, with no button on each page. The Overview is the one exception: each job and task on it links to its section of a starting role's Help page.
  - **Links:** A link to a Help page, in a Help page or any note, stays in Fathom. A link whose text only repeats its address reads the page's title.
  - **Drawn by:** `HelpPageView` in `apps/web/src/help-page.tsx`, its text through `NoteView` in `apps/web/src/note-view.tsx` with `anchors`, its links by `NoteLink` there, its diagrams coloured by `apps/web/src/help-page.module.css`, and the pages from `apps/web/src/help-pages.ts`.
  - **Example:** Select Help pages, then Pages, then the link to Lists.
