---
title: "UI Conventions: Entering and Saving Data"
category: "Standards"
audience: "Contributors"
applies_to: ["apps/web/**", "docs/testing/**"]
dependencies: ["docs/standards/ui-conventions.md", "docs/design/visual-design.md"]
last_updated: "2026-12-07"
---

# Entering and Saving Data

Part of [UI Conventions](../ui-conventions.md): fields, choices, entering data from the keyboard, saving and undo, refusals, and publishing. Examples come from the [fictional data](../../design/development-setup.md#fictional-data).

## Fields

- **An × to empty a field:** Every field typed into shows an × at its right while it holds text, except password fields and those on the Sign in page. The × empties the field and keeps focus in it, or puts focus there when it was elsewhere, such as on a form's title, so the emptied value is checked when the field is left.
  - **No ×:** A table's cells aren't fields and show no ×: Delete or Backspace empties one. Nor do a list panel's choices, where Delete removes a choice.
  - **Drawn by:** `ClearableInput` in `apps/web/src/clearable-input.tsx`.
  - **Example:** Name in Offline Sync's details, once its pencil opens it.

## Choices

- **A choice with a description:** In a picker, a choice's description shows dimmed under its name. Typing finds a choice by its description too, ignoring letter case and accents, as [Finding rows](tables.md#search) does. Choices whose name holds every word typed come first, so typing a manager's name and pressing Enter picks them, not someone who reports to them.
  - **Drawn by:** `ChoicePicker` and `OptionWords` in `apps/web/src/choice-picker.tsx`, with the choices found by `matchingOptions` in `apps/web/src/matching-options.ts`.
  - **Example:** On the Org chart, choose Feature teams, open Search's details and change its Lead: under each person's name are their position and the name of the team they're on, or whom they report to where it has none, such as Engineering Manager, reports to Mateo Quintero Reynoso under Max Munk.
- **Highlighting:** In every picker, nothing is highlighted while nothing is typed, including once the search is emptied, until an arrow key moves to an option or the pointer points at one, so Enter finishes and keeps the value. Once something is typed, the first match is highlighted, so Enter or Tab picks it.
  - **A refused choice:** Shown again in the box, it is highlighted itself, never another choice whose name holds its words; where it may no longer be picked, nothing is. So Enter and Tab keep it.
  - **Drawn by:** `ChoicePicker` in `apps/web/src/choice-picker.tsx`, and `MentionList` in `apps/web/src/mention-picker.tsx`.
  - **Example:** On People, open a person's Reports to cell, type `Max`, then delete it: nothing is highlighted, and Enter closes the list, keeping whom they report to.
- **Mentioning:** Typing @ in a message, or a full-width ＠, lists up to 10 accounts that read its discussion, never the writer's own, by name with the role under it, narrowed to those with a word in their name starting with what follows the @. An @ straight after a letter or digit, as in an email address, lists none. Picking one puts the mention in the message, followed by a space, and Enter or Tab pressed before the list comes picks its first account. Esc closes the list and keeps what was typed. Where no account matches, the list says No matches, and where the accounts can't be listed, Accounts couldn't be listed.
  - **Drawn by:** `mentionExtension` and `MentionList` in `apps/web/src/mention-picker.tsx`, added to the writer by `useNoteWriter` in `apps/web/src/note-writer.tsx` when given a discussion.
  - **Example:** In Offline Sync's discussion, type @ in a new message, then `Tea`: Team Member is highlighted, and Enter mentions them.
- **Choosing none:** A picker for a value that takes one choice, and need not have one, offers the column's word for an empty value, such as None, No manager or Later, as its first option, with a line under it, until something is typed. Choosing it empties the value.
  - **Highlighting:** Nothing is highlighted until something is typed, as [Highlighting](#choices) sets out for every picker. So none is always in sight, but Enter never picks it unasked.
  - **Drawn by:** `ChoicePicker` in `apps/web/src/choice-picker.tsx`, given the word through `cellKinds` in `apps/web/src/cell-kinds.tsx` from the column's `emptyLabel`.
  - **Example:** On People, open a person's Manager cell: No manager is first.
- **Adding from a picker:** A picker of the plan's linked records, in a details panel or a table's cell, offers New and the kind of record last, under a line, in the accent colour, with what was typed in quotes, such as New customer “Harbour Ferries”.
  - **Every picker that adds:** Any picker that can make what it picks offers it the same way, last, under a line, in the accent colour, such as New list in a choice column's List picker on Features and Activities, which shows the new list's fields in the dialog rather than a form; a picker that can't be typed into names no typed words, just New list.
  - **Who sees it:** It shows only to a role that may add that record, and never under Live only, in a New form, or in a table's empty row, except where the value can't change once the record is saved, such as a milestone's project. Enter picks it when nothing else matches.
  - **The form:** It keeps what was picked, then opens the record's own New form, the one its page's New opens, named by what was typed, stacked under the details, or beside the table from a cell, with Maximize. Its pickers offer no New. A record that names the other, such as a project naming its features, opens naming it already. Leaving the form while it holds anything entered, the name typed into the picker included, asks Discard the new customer? or the like; what the form fills in itself, such as the feature it names, isn't counted, as [Leaving Unsaved Work](#leaving-unsaved-work) sets out.
  - **Adding:** Add adds the record, as a draft, and links it: within that draft where the new record names the other, by filling the empty row the picker was in, or else as a draft of the record the picker was for. It then closes the form and puts focus back on the picker's row.
  - **From a button under a list:** Where a details panel's list has New as a button under it, such as New feature under a proposal's Features, the button opens the same form, and closing it puts focus back on the button.
  - **Drawn by:** `ChoicePicker`'s `adding` in `apps/web/src/choice-picker.tsx`, offered by a column's `adds` in `apps/web/src/record-table.ts`, and the form by `useAddFromPanel` in `apps/web/src/add-from-panel.tsx`, through `NewPlanRecordPanel` in `apps/web/src/new-plan-record-panel.tsx` and the shared panel stack in `apps/web/src/side-panel.tsx`.
  - **Example:** On Projects' Proposals, open Fleet Tracking Bid's details, select the pencil beside Customers and type a name no customer has.
- **Adding from a record's details:** An Add button in a record's details for another kind of record, such as Add activity, opens that kind's New form on the same page, stacked under the details as a picker's New does, with the record set; it never goes to the other kind's page.
  - **The form:** What it starts with isn't anything entered, so leaving it unchanged asks nothing.
  - **Adding:** Add adds the record, closes the form, and puts focus back on the Add button; the details then list the record.
  - **Drawn by:** `useAddFromPanel`'s `addActivity` in `apps/web/src/add-from-panel.tsx`, through `NewPlanRecordPanel` in `apps/web/src/new-plan-record-panel.tsx`, and on a page that doesn't save the plan's records itself, `useActivityAdding` in `apps/web/src/activity-adding.tsx`.
  - **Example:** On Projects, Add activity in Crane Control's details; on Releases, in Harbor 2 LTS's.
- **A list shown whole:** A drop-down list of a few fixed choices, such as New column's Type, shows every choice, never cut with its last half hidden. Where the window has too little room, it is held to the room left and scrolls inside itself, as a menu does.
  - **Drawn by:** `wholeList` in `apps/web/src/theme.ts`, spread on each such `Select`: New column's Type in `apps/web/src/column-dialog.tsx`, and a release's Colour in `apps/web/src/release-dialogs.tsx`. A list someone types into to find a choice, such as a time zone, keeps Mantine's height.
  - **Example:** On People, select New column, then open Type.
- **A list shut until it's used:** A Select's list opens once the field is clicked or typed in, or opened from the keyboard, such as with the Down arrow, never as the field takes focus, where it would cover the fields and buttons under it.
  - **Drawn by:** The theme, through `Select.extend` in `apps/web/src/theme.ts`.
  - **Example:** On Releases, open Harbor 3's details and select the pencil beside Cycles.
- **The keyboard's option in a drop-down list:** The option the keyboard is on, which Enter would pick, looks like an option pointed at: light grey in light mode, dark grey in dark mode. It is never the accent colour, which looks like a choice already made.
  - **Drawn by:** The theme, through `Combobox.extend` and `Select.extend` in `apps/web/src/theme.ts`. Both give their options the class in `apps/web/src/combobox.module.css`, so every drop-down list, Select and table cell's choices follow it. A new kind of drop-down list from Mantine, such as `MultiSelect`, needs the same class in the theme.
  - **Example:** On Features, open a Status cell's choices and press the Down arrow.
- **A choice chosen again:** Choosing a Select's chosen option again keeps it, so a value that must be filled in can't be emptied unseen. A Select that may be emptied offers its ×.
  - **Drawn by:** The theme, through `Select.extend` in `apps/web/src/theme.ts`.
  - **Example:** On Releases, select New release, choose a First cycle, then choose the same cycle as Last cycle.
- **A switch's chosen side:** A switch between a page's views, such as the Org chart's Reporting teams and Feature teams, fills its chosen side with the accent colour, as any choice made is, never white on grey, which reads as turned off.
  - **Drawn by:** The theme, through `SegmentedControl.extend` in `apps/web/src/theme.ts`, so every switch follows it, `ModeSwitch` in `apps/web/src/page-header.tsx` included.
  - **Example:** The Org chart's switch.
- **The chosen one ticked:** A group of choices in a menu ticks the chosen one, read aloud as chosen, as in the Views menu's applied view.
  - **In a picker:** A picker ticks each choice chosen in its list, as a Select does, and shows the value chosen in the text's colour until something is typed.
  - **Drawn by:** `MenuChoices` in `apps/web/src/app-menu.tsx`, and `ChoicePicker` in `apps/web/src/choice-picker.tsx`.
  - **Example:** Hours ticked under Show in, in Effort's column menu.

## Entering Data

- **From the keyboard:** Wherever items are added or changed, everything works from the keyboard. Tab moves between fields, Enter saves and starts the next item, Esc cancels, and arrow keys move between items.
  - **Clicking away and pasting:** Clicking or tabbing away saves an item too, and pasting several lines adds one item per line, except within a quoted cell, as spreadsheets copy a cell of several lines, which stays one item.
  - **Composing a word:** While a word is composed with an input method, as in Japanese or Chinese, Enter, Esc and Tab belong to the word: Enter accepts it, and neither the field nor the panel or menu holding it acts on them. `composingWord` in `apps/web/src/composing.ts` tells them apart, in each field's own key handler and in the Esc of a side panel and of a number with its units; a link form leaves Esc to its own handler, not to its popover.
  - **A record's parts:** A record's parts, such as a project's milestones, are added from the record's details, or from their own table's New form, which asks which record they belong to.
  - **Drawn by:** `apps/web/src/grid-editing.tsx` and `apps/web/src/grid-saving.ts` for tables, and `useChoiceEditing` in `apps/web/src/choice-editing.ts` and `useChoiceEntry` in `apps/web/src/choice-entry.ts` for a list's choices.
  - **Example:** On the Lists page, select the details button of Sites and type a new choice in its empty row.
- **A page's New form:** Add closes the form and shows the record's details at once, from its draft row, read only and with no key or Discussion until it is saved, with focus on its name as details have when they open; once saved, they are the saved record's, and focus stays where it is.
  - **Refused:** If the server refuses it while those details still show, the form opens again with everything entered, a value's refusal under its field with focus in it. Once another record, tab or day is shown, New is chosen again, or the page is left, the refusal is named in a notification instead.
  - **Drawn by:** `useNewForm` in `apps/web/src/new-form.ts`, on People and on the plan's pages (Projects' tabs, Features and Activities), with `NewRecordPanel`'s `refusedAtOpen` and `onRefusedClosed` in `apps/web/src/new-record-panel.tsx`.
  - **Example:** On Projects, select New project, type a name and select Add: its details show at once, with a draft dot in the table.
- **Like a spreadsheet:** Tables where many records are entered work like a spreadsheet. Pasting rows copied from a spreadsheet into an empty row adds one record per row.
  - **Saved together:** Pasted records of one kind are saved together, all or none, as one change.
  - **Moving:** Arrow keys, Home, End and Tab move between cells, and Ctrl+Home and Ctrl+End go to the first and last. The cell moved to, or opened for typing, is scrolled just far enough to show it whole, clear of the header, the frozen columns and the fade at the table's edge: `focusInViewSoon` and `wholeInView` in `apps/web/src/focus.ts`.
  - **Editing:** Enter, F2 or typing edits a cell. Enter saves and moves down, Tab saves and moves across, Esc cancels, and Delete clears.
  - **A cell that opens a form:** where a cell's value is added in a form beside the table rather than typed, such as New allocation from a month on Capacity's Allocations, a pencil shows at the cell's right while it is pointed at or has focus, named for what it opens, and Enter or F2 opens the form; typing does nothing. Focus goes back to the cell once the form closes. Drawn by `CellOpenButton` in `apps/web/src/row-controls.tsx`, from a column's `opens`. A Files cell opens its record's details at its files the same way, and takes a pasted screenshot, as [Files](pages-and-panels.md#links-to-records) sets out.
  - **A link cell:** editing opens a small form beside the cell, with the address, checked once it is left, and the text to show, which may be left empty to show the address. Tab goes from the address to the text, and from the text saves and moves on, as Shift+Tab from the address saves and moves back; clicking away saves what will do. Drawn by `LinkEditor` in `apps/web/src/link-field.tsx`.
  - **Drawn by:** `gridEditing` in `apps/web/src/grid-editing.tsx`, with pasting in `apps/web/src/grid-saving.ts`.
  - **Example:** People, Features, and each table on Projects.
- **The empty row:** Empty rows at the end take new records, their cells blank until something is typed in one, so they aren't taken for records.
  - **While it's filled in:** A row being filled in is tinted as the draft it will be, with a hollow dot in its slot. The dot's tip and spoken words say New, not saved yet, and what is wrong so far or which required columns are still empty; what is wrong also shows in red after the first value.
  - **Tab:** Tab and Shift+Tab go on to the next cell the role can give a value to, skipping cells it can't change, worked-out ones, such as Release on Features or Team on People, and cells that open a form beside the table. A cell typed in opens for typing; a checkbox or a note takes focus without opening, so Tab never leaves the row for a side panel. On a table with drafts, Tab past the last such cell stays on it, and Enter adds the row.
  - **Enter:** Opens the cell, as in any row, and Enter in the cell's editor adds the row. In a cell with nothing to open, such as a checkbox, Enter adds the row.
  - **On a table without drafts:** No tint, and the dot is in the private violet. The row is added on Enter, on Tab from the last cell Tab goes to, or when focus leaves the row, since there is no draft to keep it in.
  - **Clear row:** The row's menu, also opened with Shift+F10, offers Clear row, which takes the row and what it holds away.
  - **Drawn by:** `gridSaving` in `apps/web/src/grid-saving.ts`, Tab's next cell by `tabStop` in `apps/web/src/grid-editing.tsx`, with its mark in `apps/web/src/grid-row.tsx` and Clear row in `apps/web/src/row-menus.tsx`.
  - **Example:** Type a name in the empty row at the end of Features.
- **Moving items:** Where people set an order, items have a grip for dragging, shown on hover or focus on a screen with a pointer, and never on a touch screen, where the item's menu moves it. Alt (Option on a Mac) with the arrow keys moves the selected item. Its menu offers the same moves, with their keys where the keys move the item from there.
  - **Drawn by:** the shared moves, keys, drop and grip: `MoveItems` and `Grip` in `apps/web/src/move-items.tsx`, the grip's look in `apps/web/src/move-items.module.css`, and `stepOf`, `droppedPlaces` and `liftedWhileDragging` in `apps/web/src/moving.ts`. They are used by `ChoiceRow` in `apps/web/src/choice-row.tsx`, `ChoiceMenu` in `apps/web/src/choice-menu.tsx` and `useChoiceEditing` in `apps/web/src/choice-editing.ts` for a list's choices, by `MovableEntries` in `apps/web/src/sidebar-group.tsx` and the page's ⋯ in `apps/web/src/page-menu.tsx` for pages under Mine, and the column menu in `apps/web/src/column-header.tsx` for moving a column.
  - **Example:** The choices of Sites on the Lists page, or the pages under Mine.

## Saving and Undo

- **Saved at once:** Changes save at once, without asking, but for those [Asking first](#saving-and-undo) lists.
  - **Undo:** Cmd+Z or Ctrl+Z undoes the latest change. In a field with something typed in it, the note editor included, the keys undo only the typing, and in a dialog over the page, such as New page, they undo nothing behind it. Undo covers People, private pages and every other kind of record but the plan's records and allocations, which can't be undone yet ([issue #16](https://github.com/ribbitworks/fathom/issues/16), [issue #827](https://github.com/ribbitworks/fathom/issues/827)). It is checked by the same rules as approving, and undoes everything saved with the change at once, all or none.
  - **No notification in place:** A change seen in place shows none.
  - **A notification with Undo:** Shown at the top right, closing after a few seconds or at a newer change, for a change that takes something out of view, such as discarding the draft of a record only drafted to be added, deleting a saved view, or a team label that a draft removes while Drafts applied is shown.
    - **Sharing:** Sharing a view, or stopping sharing it, shows one too, since nothing changes in view and it affects others.
  - **Application settings:** They change Fathom for everyone, so they keep a Save button. A saved change shows in place with no notification, and Cmd+Z or Ctrl+Z undoes it. Leaving with a change unsaved asks first.
  - **Saved from a pencil:** The planning settings each save at once from their pencil, as a draft, as a details panel's values do. An account's name and email address do too, with no notification, and Cmd+Z or Ctrl+Z undoes them.
  - **Drawn by:** `useSaving` and `isUndo` in `apps/web/src/saving.ts`, and `notifyUndoable` in `apps/web/src/notices.tsx`.
  - **Example:** On People, save a view, then delete it.
- **Asking first:** Of changes to data, only these ask first: those that can't be undone, which are approving drafts, rejecting them, Discard all…, discarding chosen changes on the Drafts page (such as Discard 2 changes…), publishing a draft from its menu when other changes go with it, publishing when someone else changed a value since, deleting a saved view its maker can no longer use, and removing a file; and, on a table without drafts, a removal that takes many values away, as follows.
  - **A removal on a table without drafts:** On a private page, where nothing waits as a draft, a removal that takes many values away asks first, then still offers Undo: Remove page… and Remove column…, in a column's menu or its dialog, ask, such as Remove the Follow-ups page?, with Cancel and Remove in red, and Cancel focused. A notification then says so, such as Removed the Follow-ups page., with Undo, and Cmd+Z or Ctrl+Z undoes it too. A row is removed at once, with Undo. On shared tables a removal is a draft, and approving it asks.
  - **Removing a file:** Remove file…, in a file's ⋯ in a Files column's details, asks, such as Remove site-survey.pdf?, saying it can't be brought back, once approved where the table has drafts. Its change offers no Undo, since the file is let go once the change is approved, or at once on a private page, and cleared away later. In a New form the file isn't saved yet, so it is taken out without asking.
    - **Drawn by:** `FilesField` in `apps/web/src/files-field.tsx`, on `useRemovalQuestion`, and `undoOffered` in `apps/web/src/saving.ts`.
  - **Leaving the question:** Cancel, Esc and the × put focus back where the question came from, such as the column's heading or the page's ⋯.
  - **Drawn by:** `useRemovalQuestion` in `apps/web/src/removal-question.tsx`, on `DialogActions` in `apps/web/src/dialog-actions.tsx`, which also asks before deleting an unusable saved view, and before discarding, under `useDiscardQuestion`.
  - **Example:** On a private page, open a column's menu and select Remove column….
  - **A saved view its maker can't use:** Deleting it can't be undone because its change history holds what the maker's role can't see.
  - **Also asking:** Leaving unsaved work asks too ([Leaving Unsaved Work](#leaving-unsaved-work)), and so does exporting Personal or Confidential data ([Exporting](tables.md#exporting)).
  - **Confirming:** Each confirms what was done in a notification without Undo, such as Approved 3 drafts, since it takes drafts out of view.
  - **Who may sign in, and what they may do:** Changes to these also ask first and confirm in a notification without Undo:
    - Saving a change to a role that alters what its accounts may do, whose question lists what each account gains and loses.
    - Changing an account's roles.
    - Resetting a password.
    - Deactivating or reactivating an account.
  - **Drawn by:** `DecisionModal` in `apps/web/src/decision-dialog.tsx`, `DiscardChangesModal` in `apps/web/src/unpublished.tsx` for Discard all… and discarding chosen changes, and `PublishDraftProvider` in `apps/web/src/publish-draft.tsx` for publishing a draft from its menu. Their own dialogs draw the role's confirmation, in `apps/web/src/roles-page.tsx` with its accounts' changes in `apps/web/src/roles-consequences.tsx`, the account's, in `apps/web/src/accounts-page.tsx`, and deleting a saved view, in `apps/web/src/saved-views.tsx`.
  - **Example:** Approve draft… in a seeded person's draft menu on People.
- **Failures:** A change that fails says so in plain words, never as a raw error, and says what to do next. Its notification stays until closed, and the record goes back to how it was.
  - **Drawn by:** `notifyFailure` in `apps/web/src/notices.tsx`, with the words from `describeProblem` in `apps/web/src/api.ts`.
  - **Example:** None in the seed data; a lost connection while saving shows one.
- **A page that can't load:** A page, or part of one, whose data can't be loaded says so in plain words in its place, with Try again.
  - **Drawn by:** `LoadProblem` in `apps/web/src/load-problem.tsx`.
  - **Example:** None in the seed data; stopping the server while a page loads shows one.

## Leaving Unsaved Work

- **Asking before discarding:** Leaving a form, a note, a message being written or an Application settings panel with anything changed asks first, whether by Cancel, the close button, another tab or another record. A dialog with anything typed in it counts as a form.
  - **The question:** The question always starts with Discard and names what is lost, such as Discard the new customer? with Keep adding and Discard, Discard changes to the note? with Keep writing and Discard, Discard the message? with Keep writing and Discard, Discard changes to the column? with Keep editing and Discard, or Discard the fill of TBD-3?
  - **A generated password:** Its dialog asks until the password is copied: Discard the generated password? with Keep open and Discard. Done closes it without asking.
  - **While saving:** A form stacked under a record's details can't be left while its record is being added, and a dialog can't be closed while a change is being saved. A page's New form closes as soon as Add is chosen, as [A page's New form](#entering-data) sets out.
  - **A dialog:** Esc, the ×, Cancel and a click outside each ask, and Esc in an open drop-down list closes only the list, as the column dialog and New page do.
  - **Drawn by:** `useDiscardQuestion`, on the removal question's dialog, `newRecordQuestion`, `changesQuestion`, the note's `noteQuestion`, a message's `messageQuestion` and a dialog's Esc, `useEscapeLeaves`, in `apps/web/src/discard-question.tsx`.
  - **Example:** On Projects' Customers tab, select New customer, type a name, then Cancel.

## Refusals

- **A value refused:** When the page or the server refuses a value on save, its editor stays open with what was typed, outlined in red, with the reason in red under it, so nothing is lost, in tables, panels and dialogs alike. Esc leaves the value as it was.
  - **Where the reason shows:** In a table, the reason is under the row, in its first cell, starting where the row's first value does, after any colour square's place, with the buttons over the Name cell staying level with the name. It wraps within that cell, so no column line or focused cell crosses its words, and a long one makes the row taller while it shows. In a details panel, a value the server refuses after its editor closed opens that editor again on what was chosen, with the reason under its row; the server names the field, or else the change names the row it was made in. A refusal of a field the panel no longer shows, as once it's closed, is named in a notification. In a dialog, it is under the field it's about, or at the foot when it's about no one field. In a New form, the server's refusal of a value, such as a name another record has, is under that value's field, with focus in it, never in a notification, the form opening again for it as [A page's New form](#entering-data) sets out; a refusal about no field the form shows, or a failure, is named in a notification, as [Failures](#saving-and-undo) sets out.
  - **Focus in a dialog:** A dialog's refused Save puts focus in the first field refused, so it can be put right at once. A reason at the foot leaves focus where it was.
  - **Its red:** The theme's `--mantine-color-error` in `apps/web/src/theme.ts`, the shade of [red words](../../design/visual-design.md#type-and-colour). A refusal takes it, or Mantine's `c="red"`, never a red of its own.
  - **Drawn by:** `useRecordEditing` in `apps/web/src/record-editing.tsx` for a panel, and `apps/web/src/grid-editing.tsx` for a table; a dialog's focus by `focusRefusedSoon` in `apps/web/src/focus.ts`, or by react-hook-form in the account, role, name and password dialogs, which focuses the first refused field given its `ref`. A New form's refusal from the server, which names its field, comes from `useSaving`'s `onRefused` in `apps/web/src/saving.ts`, with `refusalOf` in `apps/web/src/api.ts`, through `NewRecordPanel` in `apps/web/src/new-record-panel.tsx`; a details panel's, from a change's `about` in `apps/web/src/saving.ts`, through `useRecordEditing`'s `refuseSaved`, as a feature team's panel does in `apps/web/src/feature-team-panel.tsx`.
  - **Example:** Type 203013 in a Needed by cell on Features: Type a month for Needed by, such as 2027-03.
- **A refusal's words:** A value's form or range is refused in one of two patterns, each short and never in the second person.
  - **A record's column or a planning setting:** Wherever a record's column is edited, under a table's row, in a details panel or in a New form, and for a planning setting, the refusal asks for what is needed, in the imperative, with the column or setting named after "for": Type a date for Start, such as 2026-10-31; Type a month for Needed by, such as 2027-03; Type a number for Score, such as 1234.5; Choose Yes or No for Has reports; Use at most 15 digits for Score, 6 after the point; Use 0.5 to 24 for Hours a day.
  - **A field that is no record's column:** Under its own field, such as a filter's bounds, a dialog's own field such as a cycle's length, or a field on Application settings, the refusal names no label. An empty value, or one of the wrong kind, says what is needed: Number needed, such as 1234.5; Date needed, such as 2026-10-31; Length needed. A value of the right kind out of its range says what to type, still with no label: Type a number from 8 to 128; Type a number from 1 to 104 weeks; Type 5 or more; Type a whole number. A limit on how it's written stays a limit: At most 2 digits after the point.
  - **Drawn by:** Each once, at its shared source: `calendarKind` and the number and check box kinds in `apps/web/src/cell-kinds.tsx` for a table's cells; `numberProblemFor`, `numberProblemWords` and `outOfRange` in `packages/shared/src/numbers.ts` for numbers and settings; `typeFor` in `packages/shared/src/refusal-words.ts` for a column's day, month or number, in a cell or a form, and `dayProblem` in `apps/web/src/day-input.tsx` for any other day's field.
- **Names a role can't read:** A refusal naming the record that blocks a change, the user's list of unpublished changes, the change history, and a list naming the work an allocation is on, name a record only to a role that reads its kind: holds a permission it is read with and sees every class of data its view needs, as Allocations needs Personal. Any other role is told only its kind, such as a feature or a planned hire, as "A feature" where it stands as a name.
  - **A record's name:** A record's name may include the record it belongs to, such as an allocation's feature, named the same way.
  - **In a note or message:** A key names its record only to a reader shown it, as [A key in text](pages-and-panels.md#links-to-records) sets out.
  - **In a filter:** Every record named by its kind alone is one choice, since the role can't tell them apart, such as "A feature" in Capacity's Allocations filter, keeping everyone on any of them.
  - **Drawn by:** The server, with `subjectOf` and each kind's `unseen` words in `apps/server/src/data/unpublished.ts`, each plan kind's `unseenSubject` in `apps/server/src/data/release-kinds.ts` and `apps/server/src/data/allocation-kinds.ts`, `featureNaming` in `apps/server/src/data/release-kinds.ts` for an allocation's feature, and `nameByParts` in `apps/server/src/data/history-names.ts` for the change history. In a filter, `monthGridTable`'s `choiceOf` in `apps/web/src/team-months.tsx`, given by `allocationMonthsTable` in `apps/web/src/allocation-months.tsx`.
  - **Example:** With an account holding two roles, change a person on People, then switch to a role that doesn't see People: the Publish menu names the change to a person.
- **Controls turned off:** A control for a change the server would refuse is turned off, with a line saying why wherever the reason isn't plain to see.
  - **Turned off, not hidden:** One the reader might expect is turned off with its reason, not hidden; a control is hidden only when the role can never use it, or, as New is under Live only, where nothing it made would show.
  - **The line:** Short and dimmed, under the control, and tied to it with `aria-describedby`, so a screen reader hears the reason with the control.
  - **In a page's heading:** A button there keeps the heading one line, so its line sits above the table instead, such as New release's No schedule takes new releases now on Releases.
  - **An icon:** An icon button's reason is its tip, such as the Export icon's There's nothing to export, with the line kept for screen readers alone.
  - **A tick box:** Its reason takes the place of its description, which Mantine already ties to the box, so it reads as why the box is greyed, such as the Administrator role in the account dialog for the only account that can manage accounts.
  - **Drawn by:** Each page decides which controls are turned off, and why.
    - **The control:** `useTurnedOff` in `apps/web/src/turned-off.tsx` turns it off and draws its line; its `disabled` replaces the control's own. `WithReason` there sets the control over its line, `ReasonedButton` there is a button with both, and `TableReasonLine` draws the line above a table. A dialog's main button takes its reason through `DialogActions`' `turnedOff` in `apps/web/src/dialog-actions.tsx`, with its line under all the dialog's buttons. A line for screen readers alone, as the Export icon's and the collapsed rail's New page's, whose tips say why, is `HiddenReasonLine` there; New page's line under it in the sidebar is `SidebarReasonLine` in `apps/web/src/mine-section.tsx`.
    - **A table row's Remove:** turned off by its table's `removeTurnedOff` in `apps/web/src/record-table.ts`. For a record others name, `removeTurnedOffBy` in `apps/web/src/plan-table.tsx` words it from what keeps it, as `customerKeptBy`, `proposalKeptBy`, `featureKeptBy`, `projectKeptBy` and `releaseKeptBy` in `packages/shared/src/projects.ts` give it.
    - **A menu's item:** `ReasonedItem` in `apps/web/src/draft-details.tsx`, which passes `MenuNote` as the hook's second argument, or takes `describedBy` for a line the menu shows elsewhere, such as why a choice is kept. It marks the item `aria-disabled` rather than disabled, since the menu's arrow keys skip a disabled item, and a screen reader would never hear why.
    - **A tick box:** passes the reason as its description instead.
    - **A picker's choice:** a column's `choiceTurnedOff` in `apps/web/src/record-table.ts`, drawn by `ChoicePicker` in `apps/web/src/choice-picker.tsx`, greyed with the reason in place of the choice's description. Like a menu's item, it is `aria-disabled` rather than disabled, so the arrow keys reach it and a screen reader hears why; it can't be picked. As on a feature team's Members and Feature lead.
    - **A table's cell:** a column's `readOnlyIn` in `apps/web/src/record-table.ts` gives why one record's cell can't change, shown as the cell's tip on pointing or focus, as on Capacity's shaded months.
  - **Example:** In a list with meanings, such as Statuses, Retire and Remove are greyed out on the only choice that means Possible, with a line saying why. On Accounts, with Superuser deactivated, the Fathom Administrator's Deactivate… has one. On Projects' Customers tab, Remove customer is greyed out in Bluefin Harbour Authority's menu, with P-2001 Crane Control and 2 others name this customer.
- **A record the role can't change:** Where a role may change records of a kind but not one record, such as a list of a class it can't see, the record's panel is read only, with one dimmed line saying why, rather than each control turned off.
  - **Drawn by:** `ListPanel`'s `unchangeable` in `apps/web/src/list-panel.tsx`, from `unchangeableLists` in `apps/web/src/lists.ts`.
  - **Example:** None in the seed data; a role with Edit Configuration but not Personal data, opening Work patterns on the Lists page.
- **Menu buttons:** A menu of actions on one thing opens from a ⋯ named "Actions for" the thing, such as Actions for Fictional Major. A ⋯ that opens something else is named for what it opens, such as Unpublished changes.
  - **On the Features Board:** A card's ⋯ shows only while the card is pointed at or has focus. It isn't a Tab stop, since Shift+F10 on the card opens the same menu.
  - **The Org chart's cards:** The Org chart's cards have none: their menu opens from a right-click, Shift+F10 or the menu key.
  - **Drawn by:** `MoreButton`, named through `actionsFor`, in `apps/web/src/row-controls.tsx`, and a card's through `CardMenu` in `apps/web/src/card-menu.tsx`.
  - **Example:** On Lists, the ⋯ beside each list.

## Publishing

- **Private until published:** A person's changes are theirs alone until they publish them. Others may change the same record meanwhile, and publishing asks which value to keep where two changed the same one.
  - **The top bar:** While they have any, the top bar shows Publish with how many, such as Publish 3 changes, beside a menu listing them. The menu offers Discard all…, which asks first.
  - **Publish:** Publish publishes them all and confirms it in a notification without Undo, such as Published 3 changes.
    - **At once:** Its button goes as soon as it is selected. It comes back if publishing fails or asks which value to keep, or, showing that it is busy, once publishing has taken a second.
  - **Changes needing another role:** Changes made under another of the user's roles that the role in use can't make stay unpublished, with those that go with them.
    - **The notification:** The notification says how many, such as Published 3 changes. 1 needs another role., or, when none was published, Nothing was published. 2 changes need another role., which stays until closed.
  - **On the Drafts page:** From the Drafts page's Not published tab, some changes can be published or discarded on their own, with the changes they must go with ticked alongside ([ADR 0008](../../adr/0008-unpublished-drafts.md)). Publishing there confirms it in a notification without Undo, and discarding asks first.
  - **From a record's menu:** Publish draft…, in the menu of a record's row on a shared table or in its details, publishes the user's own draft of it with the changes it must go with, those it uses or was saved with.
    - **Asking first:** When other changes go with it, it asks first, such as Publish 3 changes?, naming the draft's own change, then those going with it, up to five, then how many others. A draft that goes alone is published at once.
    - **Confirming:** Either way it confirms in a notification without Undo, as Publish does, such as Published 3 changes.
  - **Someone else changed it since:** Wherever it starts, publishing asks first, as Publish 3 changes?, when someone else published a change to the same value, or removed the record, after the user's change began. It says who, such as Ana Brandt changed 1 of these values since, and shows each value as the record and its field, with what it was, then two sides to choose between: the user's value, marked Unpublished, and the other, with who made it and where it is, such as Ana Brandt, waiting. A record removed is a choice between Removed and Changed.
    - **Publish turned off:** Until a side is chosen for each, with why under it, such as Choose which Site to keep first.
    - **The rest:** The changes going along with them are named under Also published, and go through without asking. A change to a value the role in use can't see, or in a column removed since, is given up, with a line saying so, here and in the notification after publishing.
    - **Asked again:** Publishing again asks once more about a value changed again meanwhile, keeping the sides chosen for the rest.
  - **Drawn by:** `UnpublishedControl`, with `useUnpublishedActions` for every place, in `apps/web/src/unpublished.tsx`; a record's menu's by `PublishDraftProvider` in `apps/web/src/publish-draft.tsx`, with the changes going along from `publishedAlong` in `apps/web/src/unpublished-links.ts`; the question by `PublishConflictsModal` in `apps/web/src/publish-conflicts-dialog.tsx`, with its words and the sides sent from `apps/web/src/publish-conflicts.ts`.
  - **Example:** Change any value on Features: Publish 1 change shows in the top bar.
