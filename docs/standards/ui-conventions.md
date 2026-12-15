---
title: "UI Conventions"
category: "Standards"
audience: "Contributors"
applies_to: ["apps/web/**", "docs/testing/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/code-review.md", "docs/standards/ui-conventions/drafts-and-values.md", "docs/standards/ui-conventions/dates-timelines-and-boards.md", "docs/standards/ui-conventions/pages-and-panels.md", "docs/standards/ui-conventions/entering-and-saving.md", "docs/standards/ui-conventions/tables.md"]
last_updated: "2026-12-12"
---

# UI Conventions

The principles and conventions every screen follows, for those who build screens. The principles and the rules for words are here; the conventions are in the [parts](#the-conventions) listed below.

Each convention gives:

- **The rule.**
- **The shared piece that draws it:** So a new screen reuses it rather than drawing its own.
- **An example:** From the [fictional data](../design/development-setup.md#fictional-data), or the steps that make one.

[Planned](#planned) lists where Fathom doesn't follow them yet. How each page is laid out is in [Visual Design](../design/visual-design.md) and the page designs in `docs/design/pages/`.

## Principles

These principles come first:

- **No instructional text:** If a screen needs explaining, the design is wrong. No hints, help lines, or placeholder sentences telling people what to do.
  - **Text always on screen:** The rule is for this text. A refusal may say what to do next, such as Choose a manager, or leave Reporting since empty.
  - **Menus and dialogs:** A menu or dialog may state, in one short line, a fact needed at that moment, such as Nobody else sees these changes until they're submitted, but never how to use the control.
  - **Labels:** One or two words. An optional field may add "(optional)" to its label.
  - **Not instruction:** Familiar patterns, such as a grip handle for dragging, speak for themselves. Saying what an action will do, as a confirmation does, is not instruction, and neither is reference material, such as what each role lets a user do.
- **No assumptions:** Screens add no purposes, defaults, restrictions, or wording the maintainer has not asked for. Where something is unclear, it is left out and the maintainer is asked.
- **Words people say:** Every label, note, and message on screen, the server's refusals included, reads as a person would say it aloud.
  - **Short, with a subject and a verb:** Such as "Hiring states needs a choice that means Proposed", never a stack of nouns, such as "the only offered choice meaning Proposed".
    - **Under its field:** A refusal shown under its own field may be the noun and "needed", such as Name needed, Date needed or Reason needed. A refusal anywhere else, such as in a notice, under a table's row or in a dialog's text, stays a full sentence.
  - **Everyday verbs:** Such as "the column that uses this list", never "the column drawing on it".
  - **Fewest words:** The fewest plain words that say it, such as "Show all features", never "Show all its features". No filler words, and no label that explains its control, such as "Save changes to this project" for "Save".
- **One fact, one wording:** Wherever two places on screen state the same fact, such as a tip and a notification, a menu and a dialog, or a panel and Help, they use the same words, the same [date forms](ui-conventions/dates-timelines-and-boards.md#dates) and number forms, and the same code to word it, such as `formatDayRange` in `apps/web/src/day-formats.ts`.
  - **Reuse first:** A new sentence starts from an existing one that says the same thing, reused word for word and through the same code. A pull request that words a fact another way says why.
  - **Over a mockup:** A later convention, or the wording already on `main`, wins over a mockup's older words. The builder uses `main`'s wording and notes the departure in the pull request.
  - **Example:** A cycle's days read "Jan 1 to Mar 31, 2027" in its Releases timeline tip and in New release's choice of cycle alike, both through `formatDayRange`.
- **Never the second person:** Nothing on screen, the server's refusals included, says "you" or "your". Say what is so, such as "This role can't choose an earlier date". Help pages are the exception, as [Help Page Standards](help-pages.md) sets out.
- **Keyboard-first data entry:** Wherever people enter or change data, everything can be done from the keyboard, and adding many items in a row never needs the mouse.
  - **Keys:** Tab moves between fields, Enter saves and starts the next item, Esc cancels, and arrow keys move between items.
  - **Many records:** Where many records are entered, such as resources, editing works like a spreadsheet, including pasting rows.
- **The bar:** Top-tier modern products, such as Linear or Notion: calm, dense, and obvious.

The rest follow from them:

- **Quiet and dense:** Fathom is a work tool used every day, so pages favour clear structure and plenty of information over decoration. As few borders, lines, labels, and columns as the task allows; metadata, such as who changed something, stays out of the way.
- **One main action per screen:** Every other action is secondary or in a menu.
- **Buttons look like buttons:** The main action is filled. Every other text button has an outline, as Cancel does.
  - **Red:** A button that deletes or deactivates is red, filled or outlined. Retiring is neither, since a retired record can be restored, so Retire stays grey.
  - **Tinted:** A toggle, such as Show retired, is tinted while on, and a button inside an alert, such as Try again, is tinted in the alert's colour.
  - **No outline:** Only icon buttons, such as ⋯ and ×, and links within a sentence, such as Show all in the change history, have no outline.
- **Controls when needed:** Controls that are not always needed, such as grip handles for dragging, a table row's buttons over its Name cell and a details panel's pencils, appear on hover or keyboard focus.
  - **A table row's controls:** Its buttons, its "⋯" menu button and its right-click menu work as [A row's controls](ui-conventions/tables.md#tables) sets out.
- **No wasted space:** Layout serves the content; nothing takes width or height it does not earn.
- **Colour means something:** Neutrals carry the page. Sea blue marks actions and the current place.
  - **Other colours:** Appear only for meaning, such as green for active, yellow for drafts waiting for approval, and red for problems.
  - **Colours people choose:** The exception to that, for releases on the [Releases timeline](../design/pages/releases.md), for teams wherever they are named, as on the [Org chart](../design/pages/org-chart.md), and for text in notes.
- **Never colour alone:** Anything shown by colour is also shown in words, visible or read aloud by screen readers.
- **Both modes:** Fathom follows the computer's setting until a person chooses Light or Dark in their account menu; System follows it again. The choice is kept in that browser alone, and applies on every page, signing in included.
- **International:** Names and text in any language and script are shown, entered, searched, and sorted as well as English is.
  - **Names and text:** No screen assumes Latin letters, a given name first, or one name per person, and text is never cut so a character breaks.
  - **Search:** Ignores letter case and accents, such as é or ё, but not marks that make another letter in other scripts, such as Japanese が, though Cyrillic letters such as й also match their plain letter.
  - **Language settings and fonts:** Sorting, dates, and counts follow each person's own language settings, and scripts the typeface lacks fall back to the system's fonts.
  - **Tried with every script:** The [seed data](../design/development-setup.md#fictional-data) includes names in other scripts, so every screen is tried with them.

## Words

- **Plain words:** Every word on screen follows the [Principles](#principles). On top of them, use the plain verb: added, removed, changed, retired, restored, never "comes off" or "taking off".
  - **Removed, not deleted:** Records and their drafts are removed, never deleted; delete is for what isn't a record, such as a saved view.
  - **Setting up fields and tables:** In everyday words, such as Required, never database terms. A column of web addresses is a Web link, so it isn't taken for a Record column, which links to records, and a column of tick boxes is a Checkbox, never Yes/No or Boolean.
    - **The Type list:** New column names only the types Fathom offers, in a fixed order, and a new column starts on the first, Text. Drawn by `typeNames` in `apps/web/src/column-dialog.tsx`.
    - **The Table list:** A Record column's Table names each table the role sees, in a fixed order: People and Features, then Projects, Proposals, Customers, Milestones, Activities, Releases, Schedules, Feature teams and Planned hires. Drawn by `tableOrder` in `apps/web/src/column-dialog.tsx`.
  - **Naming patterns:** A naming pattern is shown as typed, such as {YY}.{N}, only where it is set: the Names field of the dialog that sets a schedule's cycles, and the row in the schedule's details that names its pattern. Everywhere else, cycles show their real names, such as 27.1.
  - **Drawn by:** The words themselves, with `draftWords` in `apps/web/src/draft-marks.ts` and `DraftedWords` in `apps/web/src/status-mark.tsx` for drafts.
  - **Example:** Draft: removed.
- **Labels:** A menu item, button, tick box or tab is a verb and its object, or a noun, usually one or two words. It never names who it's for, what its menu or panel already names, or how to use it.
  - **Bad:** "Make default for everyone", "Stop sharing current view", "Freeze up to this column", "Add all to the timeline", "Filter (needs drafts shown)", "Warn once it's passed".
  - **Good:** "Make default", "Stop sharing", "Freeze to here", "Add all", "Filter", turned off with its reason line, and "Show overdue".
  - **Drawn by:** The words themselves.
  - **Example:** On People, a column's menu offers Edit column… and Remove column.
- **Under a field:** A field's own refusal is the noun and "needed", never an instruction. A line under a field states a fact, never how to fill it in.
  - **Bad:** "Enter the email address.", "Leave empty to show the address."
  - **Good:** "Email address needed", and "Text to show (optional)" as the label.
  - **Drawn by:** The words themselves.
  - **Example:** As Operations Manager, on People, choose New person, then Add with the ID empty: ID needed shows under ID.
- **Good and bad words:** Words that failed on screen, then the words that replaced them, and why. Match every new string against them, and against the examples in [Words people say](#principles).
  - **Say what is refused, with the day:** Name what can't be done and give the date, never a field's name for it.
    - **Bad:** "Their manager can change only from their Reporting since day"
    - **Good:** "Changes to manager cannot be made before May 6, 2025."
  - **Name the fields and say what happens:** Never "one of them", and never a fact without what follows from it.
    - **Bad:** "Pick a column for one of them", "The start day counts."
    - **Good:** "Start or Add needs to be a column", "The start date counts as day 1."
  - **No chatty lines:** A fact, stated, as [Never the second person](#principles) also asks.
    - **Bad:** "You can create custom roles on the Roles page.", "No role fits? Make one on the Roles page."
    - **Good:** "Custom roles are created on the Roles page."
  - **Drop what the screen already shows:** A person's details are already about someone in People, and their heading already names them.
    - **Bad:** "Nobody in People has the ID E10001.", "Max Munk isn't employed on Jan 1, 2017."
    - **Good:** "No one has ID E10001.", and "Not employed on Jan 1, 2017." under Max Munk as the panel's heading.
  - **Drawn by:** The words themselves; the person panel's are in `apps/web/src/person-panel.tsx`.
  - **Example:** As Superuser, on People, open Alene Legros's details, then choose Jan 2, 2023 as the Date: Alene Legros heads the panel, with Not employed on Jan 2, 2023. under it.
- **Checking a new string:** Every new label, refusal and empty-state line follows [Words people say](#principles) and [Never the second person](#principles), and passes each of these before it is shown:
  - **Its subject shown once:** A line under a heading that names its subject leaves the subject out, such as Not employed on Jan 2, 2023. under a person's name; every other line has one.
  - **No internal words:** No database or code words, such as record, ID field, null or kind names nobody says, unless the screen shows that word too, as People shows the ID column.
  - **Names the field or the day:** Says which field, choice or day it is about, never "it" or "one of them".
  - **Says what happens or what to do:** A refusal says what can't be done, or what would make it work; an empty state says what isn't there.
  - **Labels counted:** A label of three words or more names something its place doesn't already say.
- **Tips:** A tip of one phrase has no period, such as Also under Search; a tip of several sentences ends each with one.
  - **Drawn by:** The words themselves, shown by `TableTips` or `Tipped` in `apps/web/src/table-tips.tsx` on tables.
  - **Example:** On People, choose Feature teams in Group by, and point at the +1 after Lorenza Thiel's name.
- **A menu item's or button's "…":** A menu item that opens a dialog or a confirmation ends in "…", such as Edit column…, Approve draft… or Change password….
  - **Buttons:** A button that acts on something already there and opens a dialog ends in "…" too, such as Edit list…, Change class…, Edit…, Approve draft… or Reject draft….
  - **Asking only sometimes:** One that asks first only sometimes has one too, such as Submit for approval…, which asks only when other changes go with it.
  - **No "…":** One that acts at once, even with Undo, or opens a side panel, has none, such as Delete view, Remove column or New feature team. On a private page, Remove page… and Remove column… ask first, so they have one, as [Asking first](ui-conventions/entering-and-saving.md#saving-and-undo) sets out. The dialog's own title has none either, such as Edit column.
  - **"New":** A button or menu item starting with "New" never has one, whether it opens a dialog, a form or a panel, such as New list, New account, New column or New feature. "New" already says more is coming, and the buttons look alike side by side.
  - **Drawn by:** The words themselves:
    - **Menus:** the column menu in `apps/web/src/column-header.tsx`, `draftItemLabel` for a row's Approve draft… and Reject draft… in `apps/web/src/row-menus.tsx`, and the account menu in `apps/web/src/layout.tsx`.
    - **Buttons:** Edit list… and Change class… in `apps/web/src/list-panel-head.tsx`, Edit… in `apps/web/src/accounts-panel.tsx`, and Approve draft… and Reject draft… in `apps/web/src/drafts-panel.tsx`.
    - **New buttons:** New list in `apps/web/src/lists-page.tsx`, New account in `apps/web/src/accounts-page.tsx`, and New column and New feature in `apps/web/src/plan-page-heading.tsx`.
  - **Example:** On People, open the Site column's menu: Edit column… opens its dialog, and Remove column removes the column at once, as a draft.

## The Conventions

- [Drafts, Values and Access](ui-conventions/drafts-and-values.md): How drafts, values and data classes are marked, and what a role without access sees.
- [Dates, Timelines and Boards](ui-conventions/dates-timelines-and-boards.md): How days and months are shown and typed, the shared timeline, and boards of cards.
- [Pages and Panels](ui-conventions/pages-and-panels.md): The top bar, the page heading, links to records, history, details panels, focus, and Help pages.
- [Entering and Saving Data](ui-conventions/entering-and-saving.md): Fields, choices, entering data from the keyboard, saving and undo, refusals, and submitting.
- [Tables, Addresses and Search](ui-conventions/tables.md): Tables, their views and groupings, what the address keeps, exporting, and search.

## Planned

Where Fathom doesn't yet follow the conventions, by the section that sets each out, with the issue that records each gap where there is one:

- **[Timelines](ui-conventions/dates-timelines-and-boards.md#timelines):**
  - The Plan and the project timeline.
  - Feature rows, whose label shows the feature's ID and name on the bar's line with its Size mark under them, leaving room under the bar for day marks such as Needed by.
  - The release layer's Releases picker.
  - The cycle and release lines on the month grids, which name their months their own way.
  - The date row on People and the Org chart, `apps/web/src/date-control.tsx`, becoming the strip.
- **[Values](ui-conventions/drafts-and-values.md#values):** The Size and Risk marks in a feature's details, a timeline's row labels and group headings, as well as on the Features Board's cards.
- **[Dates](ui-conventions/dates-timelines-and-boards.md#dates):** People's date cells and Person details, which still have their own fields rather than `DayInput` ([issue #185](https://github.com/ribbitworks/fathom/issues/185)).
- **[Links to Records](ui-conventions/pages-and-panels.md#links-to-records):** Each record's [record key](../design/domain-model.md#change-and-history-entities) shown beside its name wherever a project or proposal is named with its ID, and links to records in a table's cells.
- **[Details Panels](ui-conventions/pages-and-panels.md#details-panels):** A person's details beside the Org chart, which have no ⋯ to discard or submit their draft, since the Org chart has no table to give the menu.
- **[Fields](ui-conventions/entering-and-saving.md#fields):** The fields with no × yet ([issue #182](https://github.com/ribbitworks/fathom/issues/182), [issue #195](https://github.com/ribbitworks/fathom/issues/195)).
- **[Saving and Undo](ui-conventions/entering-and-saving.md#saving-and-undo):** The Application settings page, which confirms a save in a notification with no Undo, and doesn't ask when left with a change unsaved ([issue #64](https://github.com/ribbitworks/fathom/issues/64)); accounts, edited in a dialog with Save, and changing an account's roles, which doesn't ask first ([issue #252](https://github.com/ribbitworks/fathom/issues/252)).
- **[Refusals](ui-conventions/entering-and-saving.md#refusals):** A table's empty row, which names the server's refusal of a new record in a notification, not under the row ([issue #947](https://github.com/ribbitworks/fathom/issues/947)); and the Fill form, whose Fill can miss a click when leaving a field shows or takes away the reason under it ([issue #941](https://github.com/ribbitworks/fathom/issues/941)).
- **[Leaving Unsaved Work](ui-conventions/entering-and-saving.md#leaving-unsaved-work):** Leaving a fill, which asks Stop filling this planned hire? with Keep filling ([issue #141](https://github.com/ribbitworks/fathom/issues/141)); and these, left without asking: the role and account dialogs ([issue #242](https://github.com/ribbitworks/fathom/issues/242)), the list dialog ([issue #71](https://github.com/ribbitworks/fathom/issues/71)), the view dialog ([issue #129](https://github.com/ribbitworks/fathom/issues/129)) and New feature team ([issue #150](https://github.com/ribbitworks/fathom/issues/150)).
- **[Labels](#words):** Labels the rule lists as bad, still on screen: Freeze up to this column in a column's menu, Stop sharing current view in Views, Add all to the timeline on a table's timeline and Filter (needs drafts shown) in the Draft menu.
- **[Under a field](#words):** Refusals that are instructions: Enter the email address. and Enter the password. on Sign in, Enter the current password. in Change password, and Enter a valid email address. for an account; and a web link's Text to show, whose line says Leave empty to show the address. rather than the label saying (optional).
- **[Names in sentences](ui-conventions/pages-and-panels.md#history):** The screen's own sentences naming a column, such as a table's tips and a dialog's lines, and the server's refusals other than calculated columns', lookups' and lists' in-use refusals, which don't yet mark the names they give; and a refusal under its field, which shows the names it marks in plain text.
- **[Controls turned off](ui-conventions/entering-and-saving.md#refusals):** The lines under turned-off menu items, such as Retire and Remove in a list's choices, not yet tied to their items, nor drawn by `useTurnedOff` ([issue #464](https://github.com/ribbitworks/fathom/issues/464)).
- **[The Address](ui-conventions/tables.md#the-address):** The New and Fill forms, and a note in a form, all still kept in the page alone ([issue #138](https://github.com/ribbitworks/fathom/issues/138)).
- **[Panels and Focus](ui-conventions/pages-and-panels.md#panels-and-focus):** The Org chart's Teams, still a drawer kept out of the address ([issue #146](https://github.com/ribbitworks/fathom/issues/146)).
