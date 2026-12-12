---
title: "UI Conventions: Drafts, Values and Access"
category: "Standards"
audience: "Contributors"
applies_to: ["apps/web/**", "docs/testing/**"]
dependencies: ["docs/standards/ui-conventions.md", "docs/design/visual-design.md"]
last_updated: "2026-12-12"
---

# Drafts, Values and Access

Part of [UI Conventions](../ui-conventions.md): how drafts, values and data classes are marked, and what a role without access sees. Examples come from the [fictional data](../../design/development-setup.md#fictional-data).

## Drafts

- **A draft's dot:** A draft is marked by its dot alone, always before the record, value or part it marks. No words such as Draft or Draft: added sit beside it.
  - **Its states:** The dot is yellow while waiting for approval, a hollow violet dot while it holds the user's own private change, and red in a ring once rejected. Violet means private, as a private page's ring does, and being hollow, the dot is told apart from the yellow and red ones by shape as well as colour. Docs, tests and help call it the hollow violet dot, never a ring or a hollow dot alone. A change rejected back to its maker has the red dot in a ring before its hollow violet dot, such as a reordering of Sites under Private on the Drafts page.
  - **Its tip:** Its tip, also read aloud, says what the draft does, such as Draft: added. Where known, it also says what a value was, such as Draft: changed from “Level”, Draft, emptied, was “Mar 3, 2027” where the draft empties it, or Draft: filled in where it was empty, then when the draft takes effect and who made it. A rejection's reason comes last, such as Rejected, added: and the reason.
  - **In a record's menu:** Only in a record's menu do words follow the draft's dot, as the heading of the draft's details: Draft and what it does, such as Draft: changed, while only the user sees it; Waiting for approval once submitted; or the rejection's words, such as Rejected, added. The lines under it say what the draft does.
  - **Drawn by:** `DraftedItem` in `apps/web/src/status-mark.tsx`, with the words from `draftWords` and `draftTip` in `apps/web/src/draft-marks.ts`, and the menu's heading from `draftHeading` there, shown by `MenuDraftLines` in `apps/web/src/draft-details.tsx`.
  - **Example:** Vianney Rousseau, drafted to be added, and Ophélie Roussel, whose addition was rejected, on People.
- **What a dot can't say:** On a draft still waiting, Moved, Reordered, Retired and Restored are a small yellow box after the item. A dot always means a draft's state, never a fact.
  - **Facts:** A fact about an item is also a box after it: grey for Built in, for Planned, expected and its month, for Expected after a planned hire's Start, and for a schedule's Ended; red for a warning, such as Left. A warning with no value before it, such as No feature team, is red words with no box, as [Warnings on a value](#values) sets out.
  - **Their order:** Facts come before the draft's box: a fact says what the item is, the draft's box what is about to happen to it.
  - **Drawn by:** `DraftedItem`, `FactBox` and `MarkedItem` in `apps/web/src/status-mark.tsx`; a schedule's Ended by `EndedBox` there too.
  - **Example:** Languages on the Lists page, then its Retired box; Viktoria Holmberg's Left on People.
- **A summary row:** A table of records with few columns, such as the Lists page's lists, names each record's parts, such as a list's choices, in one cell: how many, then their names, after the mark of their drafts, and the same as they are live in the record's Live row.
  - **Drawn by:** `Parts` and `LiveParts` in `apps/web/src/summary-row.tsx`, as a column's `content` on the shared table, which then marks each part itself.
  - **Example:** Sites on the Lists page.
- **A row's slot:** Each row of a table, the Lists page, a list's panel, Releases and the Drafts page starts with a slot of two places, kept even when empty.
  - **The record's own mark:** It comes first. It shows only where its draft changes something the row doesn't show, such as adding, removing, retiring or moving it.
  - **The first value's dot:** Next, where a draft changes the row's first value, that value's dot hangs back into the slot, so every first value starts at the same place and a changed name never looks set in under the row above.
  - **An empty slot:** A draft that changes only values the row shows leaves the slot empty, since those values have their own dots; two dots never sit side by side.
  - **A class's symbol:** A class's symbol, where a record has one, follows the slot and comes before the first value, as [A class's mark](#access) sets out.
  - **Drawn by:** `RowMarks` and `DraftedItem`'s `slot` in `apps/web/src/status-mark.tsx`, with `recordMark` in `apps/web/src/draft-marks.ts`; the sizes are the theme's `--fathom-dot-size`, `--fathom-mark-gap` and `--fathom-ring-room` in `apps/web/src/theme.ts`.
  - **Example:** On Projects' Milestones tab, Second crane live, drafted to be added, beside Final handover, drafted to be renamed.
- **A changed value:** Each value a draft changes has the draft's dot before it, and is semibold while drafts show beside live.
  - **Emptied or filled:** Where a draft empties a value, or fills an empty one, the empty side is the dot alone, the draft's or Live's, with no words for none, in tables and panels alike. A checkbox a draft unticks is its unticked box after its dot. A panel's empty Live line, and an empty value shown under Live only, is read aloud as empty. Where a warning stands in that side's place, it shows instead, as [A draft emptying or filling the value](#values) sets out.
  - **None:** A panel's None, dimmed, is only for an empty value no draft marks. Words for none stay where they are sentences or headings, not a draft's mark: a Group by heading, a dot's tip, a person's timeline and the Drafts page's What changes.
  - **Another record's draft:** A value another record's draft changes, such as a cycle's Release that its release's draft renames, or a lookup whose linked record's draft changes the value it shows, has that draft's dot, in that draft's state, whatever its row's draft is. A record or release is named as the Draft view shows it, so Live only never names one by a draft.
  - **A renamed choice:** In a table or a record's details, a value holding a choice a draft renames has the rename's dot, its tip naming the choice's live name, and is semibold beside live, though its record has no draft. A rename alone gives the row no tint or Live row; in a row tinted for a draft of its own, the value is tinted as a value another draft changes. Where its record's draft changes the value and the Draft view shows that draft, that draft's dot marks it instead.
  - **Drawn by:** `DraftedValue` and `LiveValue` in `apps/web/src/drafted-value.tsx`, `EmptyLive` in `apps/web/src/status-mark.tsx`, with `changedValue` and `draftTip`'s `emptied` in `apps/web/src/draft-marks.ts`; the table's rows in `apps/web/src/grid-row.tsx` in a table, with a row's `cellDrafts` in `apps/web/src/record-table.ts` for values another record's draft changes, `choiceRenamings`, `renamedValue` and `renamedWas` in `apps/web/src/grid-drafts.ts` for a renamed choice, `changedElsewhere` from `lookupColumn` in `apps/web/src/lookup-cells.ts`, with `oneMarkOf` in `grid-drafts.ts`, for a lookup's linked records' drafts, and `Row` in `apps/web/src/record-details.tsx` in a panel, given the renamings by `ChoiceRenamings` there, which `useGridPanels` in `apps/web/src/grid-panels.tsx` and the Person panel provide.
  - **Example:** 西尾 亮's End and Grade on People; Northmere Labs in People's Site column and in a person's details.
- **Files changed:** A change is worded Attachments added: test-plan.docx; Attachments removed: old-flow.pdf, naming only the files added and removed, told apart by ID, in the change history and the Drafts page's What changes alike. Listing every file before and after would hide the one that changed.
  - **Drawn by:** `describeField` in `apps/web/src/changes.ts`, given the `files` mark that `filesChanged` in `packages/shared/src/files.ts` works out, through `filesMark` in `apps/server/src/data/history-names.ts` for the history and the files kind's `changed` in `apps/web/src/cell-kinds.tsx` for a draft.
  - **Example:** On Features, add a Files column named Attachments, add a file to a feature's Attachments in its details, approve it, then replace the file and open the row's Show details.
- **A removal:** A record a draft removes is struck through after its dot. It can't be changed until the draft is discarded or decided.
  - **Drawn by:** `draftRowClass` in `apps/web/src/list-drafts.tsx`, with the row of the table or panel that holds it.
  - **Example:** Salvador Quiñones Méndez on People.
- **A part a draft adds or removes:** A part of a record, such as a feature team's member, a manager's direct report or a team in a month's cell, has the draft's dot before it, and is struck through when the draft takes it away.
  - **A list of records:** A record listing others, such as a project's customers, marks only those its draft adds or takes away, each with its own dot, in its cell and its details alike. The rest have no mark, but for one a draft renames, which has that draft's dot, and its details have no Live line for the list.
  - **Read aloud:** Screen readers read added, removed or changed after it, since the dot and line are only seen.
  - **A record's parts:** A record whose parts have drafts, such as a list and its choices, has one dot before its parts. That dot is rejected, with its hollow violet dot, where a rejection gave any part back to the user, since only they can act on it. Otherwise it is waiting while any part's draft waits, the hollow violet dot where those are all the user's own private changes, and rejected only once every one was.
  - **As it is live:** As it is live, in a Live row or live only, a part a draft takes away or changes has Live's green dot before it, its tip, live only, naming the change waiting, such as Live. Its removal is waiting for approval.
  - **Drawn by:** `DraftedPartItem` in `apps/web/src/status-mark.tsx` and `partsMark` in `apps/web/src/draft-marks.ts`, used by `TeamLabels` in `apps/web/src/team-labels.tsx`, `AllocationLines` in `apps/web/src/allocation-months.tsx`, `Parts` in `apps/web/src/summary-row.tsx`, `NamersCell` and `NamerName` in `apps/web/src/plan-table.tsx` for a feature's Projects and Proposals and, through `listedColumn`, a record's own Customers, Proposals and Features, in its cells and its details, the Person and feature team panels, and `TimelineDayRow` in `apps/web/src/record-timeline.tsx` for a change a draft adds to a person's timeline or takes away.
  - **Example:** Mobile apps on the Org chart's feature teams: Atmananda Ganaka added, Priscille Adam taken away. On a person's timeline, Bhargava Pandey's waiting move to Silje Holm-Schrøder.
- **A move:** A moved item has its dot and the Moved box, and a dimmed copy stays in its old place after a green dot. On the org chart, a person drafted to another manager is drawn under that manager, with a Live copy under the manager they report to now.
  - **Drawn by:** `ChoiceCells` in `apps/web/src/choice-row.tsx` and `LiveChoiceRow` in `apps/web/src/live-choice-row.tsx` for a list's choices, and `chartPeople` in `apps/web/src/org-chart.ts`.
  - **Example:** Co-op in the panel of Levels on the Lists page; Simone Jean on the Org chart.
- **Retiring:** A list, choice or schedule drafted to be retired or restored stays where it is until approved, with its dot and a Retired or Restored box. Retired records show only when asked for. Drafting a retirement or restore shows no notification, since the change is seen in place; Cmd+Z or Ctrl+Z undoes it.
  - **Drawn by:** `DraftedItem`, with `retiring` set on the draft.
  - **Example:** Patches on the Releases page.
- **Live:** Beside live, a record or value as it is now is drawn under its draft, after a green dot whose tip is Live. It is a light green Live row under a table's row, a Live line under a panel's value or a column's name, and a Live card on the org chart.
  - **A Live row:** A Live row is read only and skipped when moving between cells. It marks each live value under a changed one, rejected drafts' included.
  - **Over a published draft:** A private change to a record whose published draft is waiting or rejected has three rows beside live: the private row, then the published draft's row as everyone else sees it, tinted, with its dots on the values it changes, then the Live row. The private row marks only the values the private change makes; a value the published draft gives keeps that draft's dot and tip. The published draft's row is read only and not heard; Drafts applied shows the private row alone, and Live only the live one. On the month grids, where a change to a team can leave one of its members' months as the published draft has them, that member has only the published draft's row and the Live row, as any draft would.
    - **A discard:** The private row's menu offers Discard draft…, which asks first, since discarding it takes the published draft away for everyone at once too, so the row shows as it is live, or goes where the draft adds the record. Nothing waits as a private discard.
    - **Drawn by:** `sharedRow` in `apps/web/src/grid-live-rows.tsx`, from `sharedById` in `apps/web/src/grid-model.tsx`, or a table's own `sharedRecords` in `apps/web/src/record-table.ts` where its rows hold their live versions, such as the month grids', built with `asPublishedDraft` in `apps/web/src/published-drafts.ts`, and the published draft's row alone where the private change leaves it as that draft has it, from `withAllocations` in `apps/web/src/allocation-rows.ts` and `teamMonthRecords` in `apps/web/src/team-months.tsx`, with `fromShared`, `sharedChanges` and `liveRowDraft` in `apps/web/src/grid-drafts.ts`; before the server answers a discard, `discardedRecord` in `apps/web/src/live-records.ts` draws the record as it is live, and `discardsPrivately` in `apps/web/src/draft-marks.ts` names the item and decides whether to ask.
  - **Its facts:** A Live row or line shows the live value's facts, such as Expected after a planned hire's Start, as its draft does.
  - **Drawn by:** `LiveRowMarks` and `LiveLine` in `apps/web/src/status-mark.tsx`, `LiveValue` in `apps/web/src/drafted-value.tsx`, the table's rows in `apps/web/src/grid-row.tsx`, and `Row`'s `liveFacts` in `apps/web/src/record-details.tsx`, each from the column's `facts` of the live record, and in a panel its `detailFacts` too, through `factsInDetails` there.
  - **Example:** The Live row under 西尾 亮 on People.
- **A column's draft:** A column a draft adds, removes or changes has its dot before its name. A draft that changes only its heading, such as its name, keeps one column, with the live name on a Live line under the drafted one. A draft that changes what its cells show puts the live column beside it.
  - **Drawn by:** `columnHeaders` in `apps/web/src/column-header.tsx`, with the live column beside it from `useGridModel` in `apps/web/src/grid-model.tsx`.
  - **Example:** Grade on People, with Level under it.
- **Tints:** Only beside live, a row, column or org chart card with a draft is faint yellow, or faint red once rejected, and a Live row is light green. Each is darker in the dark scheme, so its text stays readable.
  - **No tint for private:** A private change, rejected back to its maker or not, tints no row, column or card: each has its marks alone, as a new row being filled in has the hollow violet dot. A value it changes is only semibold, or faint red where a rejection gave it back. In its row, a value another draft changes is only semibold too, whatever that draft's state.
  - **Drawn by:** `tintsBeside` in `apps/web/src/draft-marks.ts`, for rows in `apps/web/src/grid-row.tsx`, columns in `apps/web/src/grid-model.tsx`, a list's rows and the Board's cards in `apps/web/src/list-drafts.tsx`, and the org chart's cards in `apps/web/src/org-chart-cards.tsx`.
  - **One tint to a row:** A tinted row has its own tint in every cell, where it crosses a tinted column too.
  - **A row's state:** A row whose values other drafts mark, such as a list's choices, is yellow while any of its drafts waits, and red only once every one was rejected, as [A record's parts](#drafts) marks them; one with a part given back to the user is untinted, as a private change is. The Draft menu's Waiting and Rejected filter by the same state.
  - **Drawn by:** `draftRowClass` in `apps/web/src/list-drafts.tsx`, `RecordGrid` with `rowState` in `apps/web/src/grid-drafts.ts`, and the org chart's cards, with the colours from `apps/web/src/theme.ts`.
  - **Example:** Vianney Rousseau's row on People; Positions on the Lists page, yellow for its choices' waiting drafts, with its rejected description in red.
- **A table of drafts:** On the Drafts page, where every row is a draft, the dot in a row's slot is the row's only mark: no tints, semibold, strike-through or Live rows. The row isn't read aloud as a draft, since every row is one. This is a recorded exception to Tints and A removal.
  - **Drawn by:** A table's `slotMarksOnly` in `apps/web/src/record-table.ts`.
  - **Example:** Salvador Quiñones Méndez's removal on the Drafts page's All drafts tab, its name not struck through.
- **The three Draft views:** The Draft menu's choice decides every mark on the page, in one place. Warnings show in every view. Each mark is given its item's own draft, whatever the view.
  - **Drafts & Live:** Shows everything above.
  - **Drafts applied:** Shows the dots and strike-throughs, with no tints, semibold or Live rows. It leaves out rejected drafts, showing them taken back.
  - **Live only:** Shows no draft dots or tints. Instead, each record, value or part a waiting draft would change has a green dot, its tip naming the change, such as "Live. A change is waiting for approval." A rejected draft gets none.
  - **Drawn by:** `DraftView`, `DraftedItem` and `viewedDraft` in `apps/web/src/status-mark.tsx`, with `liveWaitingWords` in `apps/web/src/draft-marks.ts`; each page sets its view once.
  - **Example:** On People, choose Live only in the Draft menu: the Level column's name has a green dot.
- **A selected row:** A selected row, such as the record whose details are open beside its table, has the hover grey with a thin accent bar at its left edge. It never has the accent's fill, since a row's fill says its draft's state.
  - **Drawn by:** `selectedRow` in `apps/web/src/lists.module.css`, given on the shared table by `RecordGrid`'s `selected` in `apps/web/src/record-table.ts`, which every page passes the record whose details are open: People, Features, Projects' Projects, Proposals and Customers tabs, Releases' Releases, Cycles and Schedules tabs, Lists, Accounts, Roles, Data classes and Drafts.
  - **Example:** On People, select the details button of any row.
  - **The sidebar's current page:** It takes the same mark, on the sidebar's colours, as [The Sidebar](pages-and-panels.md#the-sidebar) sets out.
- **Centring:** Every mark (dot or box), and a colour's swatch beside text, is centred on the centreline of its text's capitals. A line holding them lines them up on its text's baseline, and the marks' own spacing is the only spacing. A swatch alone, such as a menu item's icon, is centred in its place instead.
  - **Drawn by:** `dotPlace`, `kind` and `swatchPlace` in `apps/web/src/status-mark.module.css`, `MarkRow` in `apps/web/src/status-mark.tsx`, and `Swatch` in `apps/web/src/colour-swatch.tsx`.
  - **Example:** Any dot before a name on People.
- **A draft from another day:** Where a draft takes effect from a day other than the one shown, the item is followed in grey by from and the day, such as from Dec 1, 2026.
  - **On an org chart card:** An org chart card has too little room, so its From and the day sit on their own line under the name, a recorded exception.
  - **Drawn by:** The `from` of `DraftedItem`, and the card in `apps/web/src/org-chart-cards.tsx`.
  - **Example:** On the Org chart, move to next month and add someone to a feature team.
- **A value planned for a later day:** A value planned to take effect after the day shown, such as a coming Position, manager or value in a column that changes over time, shows only in the record's details, in grey after today's value, such as Test Engineer from Mar 1, 2027, or None from that day for a value emptied then. A timeline and the Drafts page word its change with the value before and after, as any other change reads. A table's cells show today's value alone, so a glance at a table never shows a plan. A draft changing only the planned value still marks the cell with its dot, its tip naming both. On People, for readers sent Next change, it marks Next change instead, since today's value doesn't change.
  - **Drawn by:** A column's `detailFacts` in `apps/web/src/record-table.ts`, drawn only by `factsInDetails` in `apps/web/src/record-details.tsx`.
  - **Example:** On People, as the Engineering Operations Manager, open Bhargava Pandey's details: Reports to.
- **Approving several:** Approving several drafts at once, all those waiting from the Draft menu or those ticked on the Drafts page, approves those the user may approve and leaves the rest waiting: drafts the user changed and may not approve, drafts of an area the role doesn't approve, and drafts that use either.
  - **The dialog:** The dialog asking first names the drafts it approves, up to five, then how many others, such as and 2 others, and names those left under This needs another approver and stays waiting, or These need another approver and stay waiting.
  - **The notification:** The notification after it adds how many, such as Approved 4 drafts. 2 need another approver.
  - **Every draft left:** Only when every draft is left does the dialog approve none, titled Another approver needed, naming them.
  - **A single draft:** A single draft, from its menu or details, has no others to approve, so the dialog names why it can't be approved.
  - **Drawn by:** `decisionFor` in `apps/web/src/draft-decisions.ts`, which leaves out the drafts `othersToApprove` finds, from the flag the server sets with `draftsChangedBy` in `packages/shared/src/drafts.ts`, the same rule that refuses an approval; the dialog is `DecisionModal` in `apps/web/src/decision-dialog.tsx`, with its list of five, then how many others, from `CountedList` in `apps/web/src/counted-list.tsx`.
  - **Example:** On Features, as the Project Manager, rename a feature, submit it, then choose Approve n drafts… in the Draft menu.

## Values

- **Live values:** Live means approved. Beside its draft, a live value is dimmed, after a green dot, and opens nothing, as [Drafts](#drafts) sets out.
  - **Drawn by:** `LiveLine` in `apps/web/src/status-mark.tsx` and `LiveValue` in `apps/web/src/drafted-value.tsx`.
  - **Example:** The light green Live row under a seeded person's drafted change on People.
- **Read-only values:** A value that follows from another is read only, shows no pencil, and ignores what is pasted into it. Those who may not change a record see its values with no pencils and no empty row.
  - **Tick boxes:** A read-only tick box, such as a role's grants in its details or the password settings to a role that can't change them, keeps the arrow over it and its label, never a hand or a no-entry sign. A box in a read-only group of tick boxes is read only itself too, since the group doesn't make it so.
  - **Drawn by:** A column's `readOnly` in `apps/web/src/record-table.ts`, and `Row` without `editing` in `apps/web/src/record-details.tsx`; a read-only tick box's arrow by the theme, through `Checkbox.extend` in `apps/web/src/theme.ts`, with `apps/web/src/checkbox.module.css`.
  - **Example:** Release on Features, which follows from Target cycle.
- **Empty values:** An empty cell is blank, unless a warning stands in its place, as [Warnings on a value](#values) sets out. A side a draft empties or fills shows as [A changed value](#drafts) sets out.
  - **In a details panel:** An empty value or list, such as a project with no milestones, reads None, dimmed, or the column's own word for empty.
  - **Drawn by:** `Row` in `apps/web/src/record-details.tsx`, with the column's `emptyLabel`.
  - **Example:** Voice Notes' Target cycle reads Later in its details.
- **Values Fathom fills in:** An empty cell Fathom fills in from other values shows that text in grey italics, in the cell and in its record's details, and editing it starts empty. A choice filled in with another of its choices, such as a feature's Start cycle with its Target cycle, sorts, filters and is found by that choice, since a reader can't tell it from one that is set.
  - **Drawn by:** `FilledIn` in `apps/web/src/status-mark.tsx`, which the table's rows in `apps/web/src/grid-row.tsx`, a details row given a column's `standIn` or `filledIn` in `apps/web/src/column-details.tsx`, the org chart's cards, a feature team's panel, a picker's choices given a column's `choiceFilledIn`, and an emptied value's words use.
  - **Example:** A seeded planned hire with no name, named by its position and ID on People, and Mobile Approvals' empty Start cycle on Features, showing its Target cycle.
- **Warnings on a value:** A warning about a value is a red box after it, in words, such as Left, read aloud with why, in its cell and in its record's details alike. A manager's End date reads, for example, 3 reports while people would still report to them after it, read aloud with who and what to do.
  - **No value before it:** A warning with no value before it, in an empty cell or on a line of its own, is its words in red in the value's place, with no box, read aloud the same way. Examples are No feature team in a Feature team cell and Not staffed on a card.
  - **A draft emptying or filling the value:** Where a draft empties or fills a value whose words for none are the warning's own, the warning stands alone in the empty side's place, after the draft's dot or in the Live row, so the same words never show twice.
  - **The red:** Box and words use a red dark enough to read on a draft's tinted row.
  - **A status isn't a warning:** A status a value is in, such as Over and Under on Capacity's Allocations, or Short and Over against a work's Team size in its Allocated to heading, isn't a warning, and isn't read aloud with why.
    - **How it shows:** In words, in red with no box, with how far it is from what is expected beside it, such as Over +25% or Short −0.4, and its figures, such as Total 125% or Team size 2.9, 2.5 allocated, in a tooltip.
  - **Drawn by:** `MarkedItem` with the `warning` tone, in `apps/web/src/status-mark.tsx`, with `empty` for a warning in an empty value's place.
  - **Example:** No feature team, in Scheduler API's Feature team cell.
- **Values in units:** An amount shows its unit's code in a table, such as 2.5 PD, and spells the unit out in a panel, such as 2.5 person-days (20 hours). Totals of one unit, such as the capacity totals on Capacity's Allocations, name it once in their heading, spelled out, such as Total, person-months, while their cells keep the numbers alone.
  - **Drawn by:** `EffortCell` in `apps/web/src/effort-cell.tsx`, given by `effortColumn` in `apps/web/src/effort-column.tsx` to Effort and every added Effort column, and `inUnitsWords` in `apps/web/src/record-details.tsx`; the capacity totals by `CapacityTotal` in `apps/web/src/allocation-months.tsx`, with the units' words from `unitWords` in `apps/web/src/effort.ts`.
  - **Example:** Audit Export's Effort.
- **Entering an amount with a unit:** A table's cell is typed, such as 3 mo, and a number typed alone takes the column's unit. A dialog or panel has a field for the number and a menu of units beside it. A length's unit can also be typed in the field, and the menu follows it. The menu's units start with a capital, such as Person-days. A filter's At least and At most are typed as a cell is.
  - **Drawn by:** `UnitField` in `apps/web/src/unit-field.tsx`.
  - **Example:** Audit Export's Effort in its details, and a Calculated date's fixed Duration in New column.
- **A size:** A feature's [Size](../../design/domain-model.md#built-in-lists) is the word Size and a block for each S it weighs. It is never a bar on a track, which reads as progress, nor green to red, which borrows red's meaning of a problem.
  - **The blocks:** The blocks are blue-grey, from faint to strong against the page by position: light to dark on a light page, dark to light on a dark one. Four blocks fill the space given, such as a card's width or a row's label.
  - **Where it shows:** The same mark shows on cards, in the panel, in a timeline's row labels and in group headings.
  - **Its value:** Its value, such as M, 2 × S, shows on hover, is read aloud, and shows in the panel.
  - **Drawn by:** `SizeMark` in `apps/web/src/planning-marks.tsx`, with its blue-greys from the theme's `--fathom-size-1` to `--fathom-size-4` in `apps/web/src/theme.ts`.
  - **Example:** Offline Sync's card on the Features Board.
- **A risk:** A feature's [Risk](../../design/domain-model.md#built-in-lists) is the word Risk and a segment for each step of its list, green to red by the list's order. The segments fill the space given, lined up under the Size mark. Its value shows on hover, is read aloud, and shows in the panel.
  - **Drawn by:** `RiskMark` in `apps/web/src/planning-marks.tsx`.
  - **Example:** Offline Sync's card on the Features Board.
- **A coloured name:** A team, release, feature or activity named with its colour is the draft's dot, if any, then its colour's square, then its name, wherever it is shown: in tables, details panels, the Features Board's headings, the month grids, menus, pills and timeline labels. No name is ever shown in a box tinted with its colour.
  - **What stays:** Colour as drawing stays: a timeline's spans and diamonds, and a card's top edge. A fact's grey and red boxes, such as Not staffed, aren't coloured names, and stay.
  - **Empty values:** An empty value shows no square.
  - **Names that line up:** In a column where most records have a colour, such as Features' Name, a record with none keeps the square's place empty, so the names start at one point: the column's `keepsColourPlace`, in `apps/web/src/record-table.ts`.
  - **Drawn by:** `ColouredName`, and `ColouredNames` for several in one line, in `apps/web/src/colour-swatch.tsx`.
    - **A choice's colour:** a choice column's `choiceColour`, in `apps/web/src/table-view.ts`, which its cells, panels, pickers, group headings, the Board's lanes and the filter's list draw from.
    - **A record's colour:** a column's `colour`, for one that comes from the record, such as a manager's team, or a feature's own, else its feature team's, from `plannedColour` in `apps/web/src/planning-columns.tsx`; `colourOf` in `apps/web/src/record-table.ts` picks between the two.
    - **A details panel's title:** `RecordPanel`'s `colour`, in `apps/web/src/record-details.tsx`.
    - **A filter's pill:** `FilterWords` in `apps/web/src/filter-words.tsx`.
  - **Example:** Mobile apps in the Org chart's list of feature teams, a manager's Team name in their details on People, or Features grouped by Feature team.

## Access

- **A page without its data:** A page or view whose data a role can't see or read is never shown cut down, blurred, rounded or replaced.
  - **A page:** One that would show nothing isn't in the menu, and its address says there's no such page.
  - **A tab:** One the role can't see isn't among the page's tabs.
  - **A view or grouping:** One the role can't see is left out with nothing said, as a column is.
  - **Following the classes:** What a page needs follows its data's classes, so moving a detail's class opens or closes pages with no code change. The Roles page keeps its lines saying what each view needs.
  - **Drawn by:** Each page's needs in `pageNeeds`, and Capacity's tabs' in `capacityModeNeeds`, with `opensWith` and `reaches`, in `packages/shared/src/page-access.ts`. The sidebar's items in `apps/web/src/layout.tsx`, the routes in `apps/web/src/router.tsx`, `apps/web/src/signed-in-route.tsx` and `apps/web/src/plan-routes.tsx`, and `capacityModes` in `apps/web/src/capacity.ts` all read it. The Roles page's lines come from `viewsOfRole` in `packages/shared/src/data-classes.ts`.
  - **Example:** The Team Member, whose menu has no Capacity, and the Product Manager, whose menu has Planning settings but no Capacity.
- **Columns a role can't see:** A column a role can't see isn't shown, and nothing says it's missing.
  - **Drawn by:** A column's `dataClass` in `apps/web/src/table-view.ts`, read by `useGridModel` in `apps/web/src/grid-model.tsx`.
  - **Example:** The Feature Lead's People has no Start or End.
- **A class's mark:** A column or list whose values belong to a class beyond General has its class's symbol in grey before its name, after a draft's dot if there is one. A General item has no symbol.
  - **The symbols:** Personal is an eye with a line through it. Confidential is a lock with a keyhole.
  - **Its tip:** Its tip is the class's name, read aloud after the item's name.
  - **A class named in words:** Where a class is named in words, such as in the Data classes page's Class column or a line of a role's summary, the symbol comes before the name, and General's is an open eye. Only class names Fathom writes are marked, never words someone typed, such as a role's description.
  - **Drawn by:** `ClassMark` and `ClassName` in `apps/web/src/status-mark.tsx`, placed by `DraftedItem`'s `dataClass`, with the symbols from `apps/web/src/icons.tsx`.
  - **Example:** Start, End and Work pattern on People, with Compensation band and Performance rating marked Confidential; Work patterns and Compensation bands on the Lists page.
- **The private ring:** A page only its maker reads has a violet ring before its name, in the sidebar and its heading only, never on each value, since everything on it is private.
  - **Its tip:** Private. Nobody else sees this page. In the heading, it is also read aloud before the name; in the sidebar, the Mine section says it.
  - **Drawn by:** `PrivateRing` in `apps/web/src/status-mark.tsx`, a dot of its own tone, `private`, in the theme's `--fathom-private` from `apps/web/src/theme.ts`.
  - **Example:** Sign in as the Feature Lead, select New page under Mine, and make a page: it shows under Mine, and in its heading, after the ring.
- **Changing a class:** Wherever it starts, Change class… opens one dialog, as [Data Classes](../../design/pages/administration.md#data-classes) sets out.
  - **Takes effect at once:** Never as a draft, and is changed back rather than undone. A move is recorded in the access history and marked worth checking. A list's or column's move is recorded in the change history too.
  - **A list or column only drafted to be added:** The same dialog changes its draft instead, which can be undone. Drafts and the change history name a class beyond General with the addition, such as Class Confidential. Once approved, it is recorded as a move, naming the Approver.
  - **A private page's column:** The same dialog changes its class, which can be undone, since only the page's maker sees it.
  - **Turned off:** The dialog turns off each class the data can't go to, and says why. Change class… itself is turned off, with why, for a role that can't see the data's current class.
  - **Drawn by:** `MoveClassModal`, `ClassChoice` and `showMoved` in `apps/web/src/move-class-dialog.tsx`.
  - **Example:** Change class… in the panel of Sites on the Lists page, as the Engineering Director.
