---
title: "Visual Design"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/standards/ui-conventions.md"]
last_updated: "2026-12-20"
---

# Fathom: Visual Design

How Fathom's screens look and behave, so every page is built the same way. The principles and conventions every screen shares, with the piece that draws each, are in [UI Conventions](../standards/ui-conventions.md).

It applies the components and typeface chosen in [ADR 0004](../adr/0004-ui-components.md). The theme in `apps/web/src/theme.ts` holds the values; this document holds the rules, and each page's own design is in its page document.

## Pages

- **[Mine](pages/mine.md):** a person's private pages, New page, and each page's table.
- **[People](pages/people.md):** the People table's date row, a person's details, and grouping.
- **[Org chart](pages/org-chart.md):** the chart of reporting and feature teams, its cards, and its team panels.
- **[Capacity](pages/capacity.md):** who is on which feature team and allocated to what, month by month.
- **[Projects](pages/projects.md):** the tabs for projects, proposals, customers, and milestones, and their details.
- **[Features](pages/features.md):** the features table and the Features Board.
- **[Activities](pages/activities.md):** the activities table, built as Features' is.
- **[Releases](pages/releases.md):** releases, cycles, and schedules, on a timeline over a table.
- **[Administration](pages/administration.md):** Accounts, Roles, Data classes, Lists, Planning settings, and Application settings.
- **[History pages](pages/history.md):** Change history, Access history and Mentions.
- **[Sign-in and problem pages](pages/sign-in.md):** signing in, the first password change, and the problem pages.

## Layout

- **Frame:** A deep-water sidebar on the left, the same in light and dark mode, groups pages into sections. It shows only the pages the user's role allows.
  - **The current page:** Marked as a selected row is, a thin bar at its left edge on the sidebar's hover fill, as [The Sidebar](../standards/ui-conventions/pages-and-panels.md#the-sidebar) sets out.
  - **Folds:** Each section's heading folds its pages, kept for the account, as [The Sidebar](../standards/ui-conventions/pages-and-panels.md#the-sidebar) sets out.
  - **First page:** Fathom opens on the Overview for every role.
  - **Overview:** A greeting by the time of day and full name, with the role acted as under it, small and dimmed. Then, in one bordered section, the role's jobs, as [Help Page Standards](../standards/help-pages.md#required-pages) sets out, under its area's name, in the sidebar's order: Plan, People, Capacity, Administration, Drafts and History, with no heading over them. Each job, small, is a row of a chevron button and its name, the page and part where it's done, the part dimmed after ›, and its Help link at the right, dimmed. On a narrow screen the page and part go under the name. A job opens to its tasks, laid out the same and indented under its name. No numbers. A role allowed none reads No jobs, dimmed. While the account has new mentions, a Mentions (n) section comes between the greeting and the jobs, its rows laid out as a job's: the writer, semibold, on the record, the message's start dimmed, and when, dimmed, with Show on Mentions under them.
  - **Something new:** A page holding new things, such as Mentions, is semibold with its count, and a folded heading counts what its hidden pages hold, as [The Sidebar](../standards/ui-conventions/pages-and-panels.md#the-sidebar) sets out.
  - **Help:** The last section, open to everyone, holding Help pages and About Fathom.
- **Top bar:** It names where the user is, as [The Top Bar](../standards/ui-conventions/pages-and-panels.md#the-top-bar) sets out, and holds the account menu.
  - **Account menu:** The email address, then the role acted as, then Change name…, Change password…, Appearance (System, Light, Dark), Messages (Oldest first, Newest first), and Sign out.
  - **Several roles:** A Role group ticks the role acted as. Choosing another switches at once, without signing in again; a page the new role doesn't allow gives way to the first one it does.
  - **Mine:** After People, for a role that makes private pages: the user's own pages, each after the private ring, the first 8 then Show all (n), then New page, as [Mine](pages/mine.md#the-sidebar) sets out.
- **Collapsed sidebar:** A rail of icons, each naming its page on hover or focus. A private page shows its first character after its ring in place of an icon. Each item keeps its height, and a section's heading becomes a thin line of the same height, so nothing moves. It follows the folds, as the open sidebar does; an open Mine shows its first 8, then a ⋯. The choice is remembered.
- **Narrow screens:** The sidebar opens from a menu button, and closes when the user moves to another page.
- **Pages:** Each starts with its heading, as [The Page Heading](../standards/ui-conventions/pages-and-panels.md#the-page-heading) sets out. The main action is at the right, after the Export icon where the table exports, as [Exporting](../standards/ui-conventions/tables.md#exporting) sets out. Content sits in bordered panels on a canvas a shade darker than them.
- **Help pages:** Help pages opens Help's index, `docs/help/index.md`. Each Help page has its own address, open to every role, as [Help](../standards/ui-conventions/pages-and-panels.md#help) sets out.
  - **Look:** Its title is the heading, and the rest is one bordered panel as wide as the page, drawn as a note reads, with its headings as anchors.
  - **Diagrams:** Drawn at their own size, so their words never shrink, and scrolled sideways with the slim scroll bar when the panel is narrower. Boxes are edged as the Org chart's cards are, on the panel's colour, and arrows and their words are in its lines' grey, light or dark.
- **About Fathom:** It opens a box in the middle of the screen, over the current page. Dialogs open near the top, but this one asks nothing of the user.
  - **Rows:** Under Fathom's mark and name: Version, Commit, and Committed, as [Version and Build](development-setup.md#version-and-build) sets out. Commit adds "modified" for a build from changed files.
  - **Unknown:** A build given nothing from git, as [Development Setup](development-setup.md#ways-to-run-fathom) describes, shows each row as Unknown.
- **Why something is missing:** A page or view a role can't fully see is left out, never shown cut down, as [A page without its data](../standards/ui-conventions/drafts-and-values.md#access) sets out.

## Type and Colour

- **Typeface:** IBM Plex Sans, at weights 400 for text, 500 for emphasis, and 600 for headings and names. Weight 700 is bundled for Mantine's own bold text, such as table headings.
- **Figures:** Dates, times, and numbers that line up in columns use figures of equal width.
- **Colours:** Defined once in the theme as CSS variables and used by name, never written into a page.
  - **Red words:** From the theme's `--mantine-color-red-text`, a deep red in light mode and a bright one in dark, reading at WCAG's 4.5 to 1 on every panel and tint. Refusals and a refused value's outline take it through `--mantine-color-error`, and warnings such as Left take it too.
    - **Removing:** Menu items and outlined buttons that remove or delete, such as Remove person and Remove column, take it through `removingColour` in `theme.ts`, since Mantine's own red reads at only 3.3 to 1 on white.
  - **Filled red buttons:** Discard, Remove and the like take Mantine's darkest red, `--mantine-color-red-filled` in `theme.ts`, so their white words read at 4.5 to 1 in both modes.
  - **Focus and fields:** The outline round what has keyboard focus is `--fathom-focus`, the accent in light mode and a lighter sea in dark, reading at 3 to 1 on every panel. Mantine's controls draw it through the theme's `focusClassName`, a switch through its own `classNames`, and the app's own outlines and plain buttons use the same colour. A field's outline, an unticked box, a record's key and a Help diagram's boxes take `--fathom-control-edge`, three steps lighter than the panel in dark. Words in an empty field, such as a planned hire's made name, are the dimmed grey.
  - **Turned-off controls:** Filled grey in light mode and, in dark, two steps lighter than the panel, from the theme's `--mantine-color-disabled`, so a turned-off button keeps its box in both.

## Components

- **Menus and popovers:** Every menu, popover and drop-down list stands out from the page, and from a tinted row or a panel beneath it, by a darker edge and a clear shadow, in light and dark mode alike, from the theme's `--fathom-overlay-edge` and `--fathom-overlay-shadow`. A new menu or popover uses Mantine's, with no shadow or edge of its own. A menu taller than the room left in the window is held to it and scrolls inside itself. A menu opens with focus on its first item, highlighted, whether opened by a click or a key, so the arrows move on from the item shown.
- **Tables:** Lists of records are tables in a panel, using the full width, as [Tables](../standards/ui-conventions/tables.md#tables) sets out.
  - **Cells and headers:** Each cell is one line, cut short when it doesn't fit. Headers are small, semibold, and dimmed, and stay in view while the rows scroll.
  - **Lines:** The lines between rows and columns are a shade darker than Mantine's, from the theme's `--fathom-row-line`, so rows stand apart. A line within a cell over a sum, such as a month's Over on Capacity's People, is fainter, from `--fathom-sum-line`, so it never reads as another row.
  - **Long tables:** Such as People or Accounts, fill the window and scroll within it. People's rows are dense for editing.
  - **Row menu:** Behind a ⋯ at the row's end, always shown, and opened as [A row's controls](../standards/ui-conventions/tables.md#tables) sets out.
  - **No audit detail:** Rows don't show who changed a record or when. Dates follow [Dates](../standards/ui-conventions/dates-timelines-and-boards.md#dates).
  - **Coloured names:** A team or release with a colour shows its square before its name, as [A coloured name](../standards/ui-conventions/drafts-and-values.md#values) sets out.
- **Side panels:** Every side panel, such as a record's or the Metrics panel, sits beside the content, which narrows and stays usable. Panels open, close, and hold focus as [Panels and Focus](../standards/ui-conventions/pages-and-panels.md#panels-and-focus) sets out.
  - **Width:** The edge drags, or moves with the arrow keys, and the width is kept, starting at 640 pixels. Lists' record panel keeps a width of its own. Where the window leaves less room than the width kept, the panel is drawn narrower, and the edge reports, and its keys step from, the width drawn.
  - **Stacking:** Panels open together, such as a note and Metrics, stack, each scrolling on its own, with at least a fifth of the height, or as little as a stacked New form needs. A New form stacked under a record's details is as tall as its fields, with no edge beside it to move, while every other panel keeps at least a fifth, the form scrolling where that leaves it too little; Maximize gives it the column. A person's details with their timeline open under them are as tall as they hold too, at most half the column, scrolling past that. It comes and goes without the slide, and alone, maximized or on a narrow screen it fills the column as any panel does. Only the one opened last shows on a narrow screen. A panel under another can be maximized, as [Maximizing](../standards/ui-conventions/pages-and-panels.md#panels-and-focus) sets out, folding the panels above it away and back as a panel closing or opening does.
  - **Motion:** A panel slides in from the right, unless the computer asks for less motion.
  - **Edge:** Once what a panel holds is scrolled, a thin line under its heading shows where it goes out of view, as the line over its foot does.
  - **Heading:** A panel's heading holds its title, then its buttons at the right: a record's ⋯ menu, as [A panel's menu](../standards/ui-conventions/pages-and-panels.md#details-panels) sets out, then Maximize on a panel stacked under another, then the close ×.
  - **Labels:** Beside their values while the panel is wide, over them once it is narrow, following the panel's width, not the window's. A record's details follow [Details Panels](../standards/ui-conventions/pages-and-panels.md#details-panels).
- **Text fields:** As [Fields](../standards/ui-conventions/entering-and-saving.md#fields) sets out.
- **Entering data:** Lists of items are edited in place, from the keyboard, as [Entering Data](../standards/ui-conventions/entering-and-saving.md#entering-data) sets out.
- **Editing like a spreadsheet:** Tables where many records are entered, such as People, work as [Entering Data](../standards/ui-conventions/entering-and-saving.md#entering-data) and [Refusals](../standards/ui-conventions/entering-and-saving.md#refusals) set out.
  - **Derived columns:** A column that follows from another, such as Reporting team from Reports to, is read only, and pasting into it is ignored. Filled-in values follow [Values](../standards/ui-conventions/drafts-and-values.md#values).
  - **New rows:** Once something is typed, the row shows a new record's starting values. The added record shows at once as a draft. On People, State decides between a person and a planned hire, as [Adding a Person or Planned Hire](pages/people.md#adding-a-person-or-planned-hire) sets out.
  - **List columns:** Typing narrows the choices, which drop below the cell; a check marks each one picked where several can be.
  - **Web link columns:** A link shows its text, or else its host without `www.`, however long the address, with the whole address on hover. It opens in a new tab, as [Misleading links](../security/security-plan.md#tampering) sets out. Editing opens a small form for the address and the text.
  - **Checkbox cells:** Such as Has reports on People, and every added Checkbox column. A click, Space, or Enter toggles the box; typing does nothing. The box is centred in its cell, under its centred heading, and a draft's dot hangs before it, so the boxes stay in line. A box a draft unticks is still drawn, after its dot, never words for none.
  - **Widths:** Each column starts as [Column widths](../standards/ui-conventions/tables.md#tables) sets out. Anyone can set it narrower or wider, as part of the view, and Reset width brings back its start.
  - **Column menu:** Grouped as the column's link; sorting; filtering, Metrics, and units; freezing, width, moving, and hiding; then changing and removing, and its class.
    - **In order:** Copy link | the sort orders | Filter…, Clear filter while the column is filtered, Metrics, Show in and Decimal places, where a column has units | Freeze to here, Unfreeze columns, Wider, Narrower, Reset width, Move left, Move right, Hide column | Edit column…, Remove column | Change class….
    - **Remove column:** shown to those who may remove the column, it drafts its removal with Undo, as the column dialog's does. While a calculated column or lookup uses the column, it and the dialog's button are turned off, with a line naming the left-most such column, such as Chase by uses Raised.
  - **Can't add:** A role that can't see a column every record needs, such as Position, has no empty row, and New is turned off with a line saying why.
- **Searching, filtering, and sorting:** A search field above a table works as [Search](../standards/ui-conventions/tables.md#search) sets out, with a × to clear it once something is typed.
  - **Sorting:** Each column's menu, open to viewers too, adds the column as the next level of the sort. A column already sorted changes direction in place, and any level, the first included, can be removed on its own. Sorted and filtered columns are marked in their headers.
  - **Filtering:** The menu opens the column's filter beside its header, as [Filtering a column](../standards/ui-conventions/tables.md#tables) sets out. A filter that is no one column's has its own button after the search field, as [Filtering across a table](../standards/ui-conventions/tables.md#tables) sets out.
  - **Pills:** Each filter is a pill above the table, beside the row count, such as "35 of 150".
  - **Row count:** Counts as [Tables](../standards/ui-conventions/tables.md#tables) sets out, as Metrics does.
  - **Clear all:** Clears the whole view but leaves the metrics open. Rows stay put while edited, as [Staying Put](../standards/ui-conventions/tables.md#staying-put) sets out.
- **Saved views:** A Views menu, after Group by, as [What the Views menu holds](../standards/ui-conventions/tables.md#tables) and [Saved views on every page](../standards/ui-conventions/tables.md#tables) set out.
  - **Order:** The views under My views and Shared views; each change the view makes, such as Sort, with an × to undo it; the actions below, under Manage views; then, last, under Hidden, each hidden column as Show and its name, and the page's own choices, such as Show departed.
  - **Name:** The applied view's name, with a dot once it has changed.
  - **Actions:** Clear view, which also closes the metrics; Save view…, or Save as new view… while a view is applied; Update view; Rename…; sharing; and Delete view.
  - **Save dialog:** A name, a checkbox to share, and the parts the view keeps listed under Includes.
- **Numbers:** A Number column's cells show each number as the reader's language writes it; a draft's details and the change history show it as typed.
  - **Typing:** A number is typed as 1234.5 in every language, since a comma or point means different things in different places and a wrong guess is a thousand times off. Anything else is refused with the form to use.
  - **Filter:** Offers at least, at most, and No number.
- **Units:** A number column shown in a unit shows each amount with the unit's code: h, PD, PW, PM, or PQ. Effort, the estimate of a feature, an activity or a proposal, is one, and so is every added Effort column, on any table that takes added columns; both follow every rule below.
  - **Menu:** Show in names each unit after Hours with the approved conversions behind it, such as Person-days (8 hours) or Person-weeks (8h / PD, 5 days / PW). Decimal places offers two, one, or none. Both are part of the view, and changing the unit clears the column's filter.
  - **Rounding:** An estimate is kept to its unit's step, rounded up when entered: whole hours, half person-days, and whole person-days for the larger units. Shown in any unit, it rounds up to that unit's step and the decimal places chosen, so it reads back as entered; totals are added before rounding.
  - **Tooltip:** Gives the hours, then rounded up where the amount was, such as 1 hour, rounded up.
  - **Largest:** 999,999 hours, refused above that in whatever unit it is typed.
  - **In a panel:** A menu of units sits beside the field, starting on the table's unit without changing it, and units are spelt out, such as 2.5 person-days (20 hours). Choosing another unit keeps a number already typed, now in that unit. A form keeps its units until it closes, whatever the table then shows. A table's cell is typed in the unit it shows. Either way the estimate is saved in hours, which a draft's details and the change history give.
  - **Metrics:** No table is broken down by an Effort column, which would count only whether rows have a value; Metrics adds it up instead.
  - **Conversions:** An added Effort column uses the conversions Effort does. A role that sees neither the plan nor features isn't sent them, so it sees hours alone.
  - **Capacity:** An added Effort column counts in no capacity.
- **Durations:** A Duration column's cell holds a length typed as a whole amount in one unit, such as 2 wk, 3 weeks or −1 mo, kept as typed. A bare number takes the unit shown, or else the column's Unit. A date, words with no number, two units, part of a unit, more than 9,999 either way, or another unit is refused, naming the column, such as Type a whole number for Kick-off after, such as 2 wk, or Use −9,999 to 9,999 for Kick-off after.
  - **In a panel, New form or dialog:** The amount has a field, with a menu of units beside it on the length's own unit. Choosing another keeps the amount, so 3 months becomes 3 weeks.
  - **Menu:** Show in starts on As typed, each cell in its own unit, then offers Calendar days (d), Working days (wd), Weeks (wk) and Months (mo), each named with the code typed for it, as Effort's units name their conversions, and each cell in that unit to the Decimal places chosen, rounded to the nearest, with a week of 7 days, a month of 30.4 and a working day of 7/5. Both are part of the view, as Effort's are.
  - **Sort, filter and Metrics:** Lengths sort by size, Lowest first or Highest first. The filter offers At least and At most, each typed as a cell is, such as 3 mo, a bare number taking the unit the field names, such as At least in weeks: the unit shown, or the column's Unit while shown as typed; then No duration. A bound keeps the length typed exactly, so a cell of that length always matches, and its pill names it as typed: a bare number in the unit shown, such as at least 13 wk, and a length with its own unit in that unit, such as at least 3 mo. A bound is refused as a cell's length is, naming it, such as Type a whole number for At least, such as 2 wk, and an At most before At least as Type 4 wk or more; a range refused applies nothing. Metrics adds lengths up in that unit and never breaks rows down by them.
  - **Export:** As typed, or as the amount of the unit shown, which the heading names.
- **Calculated columns:** A calculated column's cells are worked out and read only, so typing and pasting in them do nothing, and a draft changing a column they use marks them too, only where it changes the value shown: a cell its own draft leaves with the same day, team size, length in calendar and working days, or warning as live, empty in both included, has no ring or dot. Another record's draft, and a private discard of a published draft, mark as before.
  - **Dialog:** Start, then Add or End, follow Type. Each lists the table's Date or Duration columns under that heading, on People its own Start and End first among the Date columns, then A fixed date and Today, last, or A fixed duration, which shows a Start date, End date or Duration field under it. A missing one is refused under its field, such as Start needed, and a pair that could never change at the dialog's foot, as Start or Add needs to be a column. Neither asks for Required. Choosing a column, or People's Start or End, moves Class up to that column's, or that date's class, where it's stricter, and changing between the two types keeps Start but clears Add or End.
  - **Calculated date:** shows its day as a Date column does, and sorts, filters, breaks down and exports as one. Until its Start has a day, it shows the Start's name and the length added in grey italics, such as Contract award + 2 wk, which sorts last and exports empty.
  - **Calculated duration:** counts both its days, shown first in calendar days, with Show in offering each unit, but not As typed; working days are counted on the calendar. An End before its Start reads in red, such as Delivery is before Contract award. In its dialog, neither Start nor End offers the Date column chosen in the other, unless a saved column already uses it for both.
  - **Calculated team size and end date:** offered on Features, Activities, Projects and Proposals once the table has its own Effort or an Effort column, and only to roles that see the planning settings; other roles see neither the type nor its columns.
    - **Dialog:** Start, then End for a team size, list the table's columns under Cycle columns, Month columns, Date columns (Date, Calculated date and Calculated end date columns) and Lookup columns (those showing a day, month or cycle), then A fixed date and Today. Effort lists Effort columns, the table's own first. An end date's Team size lists Number columns, then Calculated team size, then A fixed number, which shows a People field, refused as People needed or People needs to be a number above 0. A column already using the one changed isn't offered, and neither Start nor End offers the Date column chosen in the other, unless a saved column already uses it for both. A cycle, month or lookup is a span, starting on its first day and ending on its last, so it is offered in both. A fixed date and Today are offered in both too.
    - **Cells:** a team size shows its people to one decimal, sorting and filtering as a number; an end date shows its day as a Date column does. Each has a tip, a team size's as Team size's, and an end date's such as Apr 1, 2027 + Effort with a 10% buffer ÷ (3 × 6.4 h a working day). A cell is empty until the columns it uses have values.
- **Lookup columns:** A lookup's cells are worked out and read only, as a calculated column's are, and a draft changing its Record column marks them too, as does a linked record's draft changing the value shown, as a value another record's draft changes.
  - **Dialog:** Lookup is offered once the table has a Record column. Record column, then Shows, follow Type: Record column lists the table's own, the first chosen at first; Shows lists the built-in columns of the table it links to, then that table's added columns but Record and lookup ones, of the classes the role sees, the first chosen at first; on a private page, only those that are live. Choosing either moves Class up to its class where it's stricter. It doesn't ask for Required. New page leaves Lookup out, since a new page has no Record column.
  - **Cells:** For each record its Record column links to, the words of the column it shows as that table's own page shows them, separated by commas. It sorts, filters, breaks down and exports as text. Under Live only, and in a Live row, the link and the linked records are as they are live. A linked record's draft changing the value shown marks the cell with that draft's dot and tip, but neither tints the row nor gives it a Live row.
- **Notes:** A Note column's cell shows the note's words without formatting, on one line, cut short, and so do drafts and the change history. Typing in it does nothing.
  - **Format:** GitHub-flavoured Markdown, so a note exports as it is: paragraphs, headings three levels deep (a deeper one becomes the third), line breaks, bold, italic, strikethrough, inline code, bullet, numbered and checkbox lists, and links.
  - **Lists:** A list's items all have checkboxes or none, a numbered list has none and counts from 1, lists hold no headings, and lists may hold one another.
  - **Not allowed:** Quotes, highlighting, images, code blocks, tables, and any HTML but the colour tag, `<span data-colour="…">`.
  - **A pasted table:** Each row becomes a line, its cells apart, such as Site | People.
  - **Links:** A web address under the [web link](#components) rules, or a Help page by its file name and, optionally, a heading, such as `lists.md#add-choices`. A link whose text only repeats its address shows its host. Links read in Fathom's link colour, underlined, as a web link in a table's cell does, visited or not.
  - **Checks:** Typing and pasting clean to what notes allow, but a link the Markdown view holds that cleaning would drop is refused on saving or leaving that view, with the reason, keeping what was typed; the server refuses anything else rather than removing it, so what is kept is exactly what was checked; and a sanitiser shows only the same. Each step uses an open-source library, never a parser of Fathom's own.
  - **Panel:** A click, Enter, or F2 opens the note in a side panel, titled with the column's and the record's names, such as Notes for Offline Sync, stacked above Metrics if it is open. An empty note takes two clicks, as [One click and two](../standards/ui-conventions/tables.md#tables) sets out.
  - **Modes:** For those who may change it, Note, Editor, and Markdown switch views. It opens on Note, or the Editor for an empty note or after two clicks. The Editor's toolbar stays in sight as a long note scrolls.
  - **Saving:** Once anything changes, Clear, Cancel, and Save show at the foot, and the table waits until one is chosen, as [Leaving Unsaved Work](../standards/ui-conventions/entering-and-saving.md#leaving-unsaved-work) sets out. Esc doesn't close it while it's being changed, so nothing written is lost by mistake.
  - **Reading:** While a note is only read, the table stays usable, and opening another note replaces it.
  - **A release's note:** The last row of its details, opening in a panel of its own beside them.
  - **Kept open:** A note opened from a record's details or a table's cell, on any page, is kept in the address, as [Kept in the address](../standards/ui-conventions/tables.md#the-address) sets out.
  - **Colours:** From the palette releases and teams share, in a text shade that reads in both modes, kept in the colour tag, such as `<span data-colour="teal">…</span>`.
  - **Flow:** A note goes from its panel to the screen like this:

  ```mermaid
  flowchart LR
      editor[Editor or Markdown view] -->|cleaned to what notes allow| draft[Draft of the note]
      draft -->|server refuses anything else| approval[Approval]
      approval --> live[Live note]
      live -->|sanitised| shown[Note shown in its panel, preview in its cell]
  ```

- **Hiding columns:** As [Hiding columns](../standards/ui-conventions/tables.md#tables) sets out, for every column but the one naming each record. Focus moves to the heading that takes its place.
- **Frozen columns:** Freeze to here keeps that column and those before it on the left while the rest scroll sideways. Which columns are frozen is part of the view.
  - **Edge:** A thin line down the header and rows alike, with a soft shadow while scrolled sideways; a fade at either edge shows more columns that way.
  - **Limit:** Frozen columns take at most half the table's width.
  - **Default:** The first column is frozen; any other choice shows in the Views menu.
- **Metrics:** A Metrics button, at the right end of the [bar](../standards/ui-conventions/tables.md#tables), opens the Metrics panel. Metrics in a column's menu opens it broken down by that column.
  - **Count:** The rows counted, such as "35 people", or "35 people with drafts, 34 live".
  - **Break down by:** One column gives a row for each choice, each record a Record column links to, or each month in date order, with its count and share, then a row for all the rows; another column gives Populated and Empty. A second, and by, crosses them in a table with All, as Count or Share. A share of a narrower group comes from filtering first. Under a column whose rows may hold several choices, a note reads, for example, A feature in several projects counts in each; a column whose name isn't plural, such as Status, reads as its choices, A feature in several status choices, or a Record column's records, A person in several mentor records.
  - **Columns offered:** Choices, months, check boxes, added Date and Record columns always, as are People's Start and a milestone's Due; built-in dates, numbers and added Text columns unless required. Every date gives a row for each month its days fall in, then No date; numbers and text give Populated and Empty. Built-in text, such as names and descriptions, notes and web links never, as they are one per record. A table may leave out a column it would offer, such as one with a choice for each record. Only the columns the view shows are offered, as an export takes them, so a breakdown on a column the view then hides drops it, as one on a column the role can't see does.
  - **Measure:** Shows once Break down by has a column. Offers the table's number columns the view shows, each with its unit, such as Effort (PD), and added Number and Effort columns, with Nothing first. It opens on Effort on Features and Activities, and on Nothing elsewhere. Each group then shows its total, the average of the rows with a value, and None, how many have none, each blank where it has nothing to show, as an empty cell is; Effort adds hours and shows them in the column's unit, rounded up. With and by, the switch gains the column, such as Effort (PD).
  - **Names:** A record's ID, dimmed, comes before its name, as in its column.
  - **Drafts:** Draft figures leave out rows drafted to be removed, unless the removal was rejected. A figure a draft moves has its mark before it: the hollow violet dot for the user's own private change, red in a ring for a rejected draft, or yellow for a waiting one, the first of these that moves it. Its tip names every kind that moves it, in that order, such as A private change isn't submitted yet. A change is waiting for approval. Under Drafts & Live, the figure is semibold, as a value a draft changes is, and a figure a draft moves, or whose live figure differs, has the live one under it, small and dimmed, after a green dot. Drafts applied shows the dots without the live figures. Live only marks each figure a waiting draft will move with Live's green dot, whose tip starts Live. and then names each kind the same way. The All row is bold throughout, so semibold sets nothing apart there.
  - **View:** Part of the view once a column is chosen.
  - **Rows a role can't see:** A dimmed line at the panel's foot reads 5 hidden rows aren't counted., or 1 hidden row isn't counted., styled as the note under Break down by is.
- **Ordering:** As [Entering Data](../standards/ui-conventions/entering-and-saving.md#entering-data) sets out for moving items.
- **Retiring:** Records that others use are [retired](../product/domain.md#table-terms) rather than deleted. Retired records are shown only when asked for.
- **Exporting:** As [Exporting](../standards/ui-conventions/tables.md#exporting) sets out. General data saves at once; Personal or Confidential data asks first, naming each class as [the export question](pages/administration.md#data-classes) sets out. A failure shows in red in that dialog.
- **Dialogs:** Creating and changing settings, such as a list's name, happens in dialogs, which cannot be closed while a change is being saved.
- **Drafts:** How drafts look, and what can be done with them, on every table that has them.
  - **Marks:** How a record, a part of one, or a value with a draft is marked, and a warning about a value, as [UI Conventions](../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
  - **Rows:** As [Drafts](../standards/ui-conventions/drafts-and-values.md#drafts) sets out for a table edited like a spreadsheet.
  - **Columns:** As [Drafts](../standards/ui-conventions/drafts-and-values.md#drafts) sets out for a column's draft.
  - **Lists:** A list and its choices are marked as [Drafts](../standards/ui-conventions/drafts-and-values.md#drafts) sets out for a record made of parts and for a move. Retiring and restoring them are drawn as [Retiring](../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
  - **Menus:** A record's menu starts with its name, then a divider. A click anywhere in a menu but its items closes it.
    - **A table row's menu:** A divider sets apart each group present: the table's own items, such as Show details; Approve and Reject; then Submit for approval…, Resubmit, Discard, and Remove.
      - **Its draft section:** Starts with the draft's mark and any rejection's reason, then one line for each change, naming the field in semibold and setting each value apart, as in code, with who made the change.
    - **A list's menu:** Has a section for its own draft, as a table row's menu has, and one for a new order of its choices, with its mark, who made it, and any reason.
  - **Submitting:** As [Submitting](../standards/ui-conventions/entering-and-saving.md#submitting) sets out, with Private in the top bar beside the user's account.
    - **The user's own draft:** Approvers cannot decide the user's own private change either, whose menu says only they see it until they submit it.
  - **Actions:** Those who may edit resubmit a rejected draft, and discard one they changed; a new order is discarded with Discard new order…, which asks first once submitted. Approvers approve or reject a waiting draft from its menu, when their role approves drafts of its area.
    - **Rejected drafts:** A rejected draft offers Approvers nothing to decide until it is resubmitted, and a draft that depends on a rejected draft has Approve disabled, with "Waits on a rejected draft" under it.
    - **The account's own changes:** A draft holding a change this account submitted, when its role does not let it approve its own, has Approve disabled, with "Needs another approver" under it, the same phrase as on the Drafts page; Reject stays.
  - **Deciding several:** The Draft menu offers Approve N drafts… and Reject N drafts… for the waiting drafts shown.
    - **Label:** Both sit under a Waiting drafts label that, when a search, a filter, a hidden column or Drafts applied hides some, says how many are shown, such as 9 of 11 waiting drafts shown.
    - **Counts:** Both counts take only the drafts the role may decide now, each once, so drafts not yet published or of a kind the role doesn't approve never count as hidden.
    - **Dialog:** Names the drafts it decides, up to five, then "and n others", lists the related drafts it includes, and says how many it skips because they depend on a rejected draft.
    - **Approving:** Leaves waiting, and names, the drafts another approver must approve, as [Approving several](../standards/ui-conventions/drafts-and-values.md#drafts) sets out; only when every one is does the dialog decide none.
    - **Deciding none:** When every draft needs another approver, the dialog is titled Another approver needed, says why, names them, and offers only Close.
    - **Why:** Such as "This account changed these drafts, so another approver must approve them:" or, for an area the user's role does not approve, such as the new list made on Lists a person's draft uses, "This role can't approve these drafts:", or "This role can't reject these drafts:" when rejecting.
  - **Draft menu:** The Draft button above the table names the choice shown, such as Drafts & Live, with a dot while its filter is in use.
    - **Filter:** Filters to records whose drafts are waiting or rejected, or that have no draft, shown in a pill such as "Draft: Waiting".
    - **Showing:** Chooses what to show: Drafts & Live, the default; Drafts applied; or Live only.
    - **Drafts applied:** Everything as it will be once the waiting drafts are approved, without live rows or removed records, and with rejected drafts taken back, so the Rejected filter is unavailable.
    - **Live only:** Everything as it is now, read only, with the filter unavailable.
    - **Kept:** The filter and what to show are kept in the page address and in saved views.
  - **Drafts page:** First in the sidebar's History section. The shared table, read only, a row for each draft the user sees, newest first, with its search, Group by with Then by, Views with saved views, and Metrics counting drafts, sharing as any table's do.
    - **Under a private change:** A published draft under the user's own private change has a row of its own on To decide and All drafts, as everyone else sees it, while the change is on Private. Every published draft names other records as everyone else sees them, as a published draft's row does on a table (see [Drafts, Values and Access § Drafts](../standards/ui-conventions/drafts-and-values.md#drafts)).
    - **Tabs:** Beside the heading, drawn as [The Page Heading](../standards/ui-conventions/pages-and-panels.md#the-page-heading) sets out and kept in the address and in saved views, each followed by how many drafts it holds, dimmed.
      - **To decide:** The drafts the role may decide now, for roles that approve.
      - **Private:** The user's own private changes, those rejected back to them included, for roles that make drafts.
      - **All drafts:** Every submitted draft, for everyone who opens the page. It is read only, and is where drafts rejected with no maker to give them back to, those waiting on one and those the role can't decide are found.
      - **Opening:** The page opens on the tab it last showed, as [The last view](../standards/ui-conventions/tables.md#tables) sets out, or at first on the first tab the role has.
      - **Switching:** Switching tabs keeps the rest of the view, unticks every row and closes any details.
    - **Columns:** Record, Change, State, What changes, Type, Area, Made by, Drafted, Reason and Key.
      - **Record:** The record's name, with what it belongs to where its name alone may not say, such as Harbourside in Sites, and a project's or proposal's ID first, after the draft's dot and the grey boxes.
      - **Record's grey boxes:** Waits on a rejected draft and Needs another approver, shown only to a role that could otherwise decide it.
        - **Unseen details:** Needs another approver also marks a draft of a list, a list's choice or its order whose class the role can't see, a person's draft holding details the role can't see, a project's or proposal's draft giving or taking an owner the role can't see, a feature team's draft holding a day the role can't see, or naming a lead who hasn't started to a role that can't see start and end dates, and the drafts of a fill holding details the role can't see, as [Domain Model](domain-model.md#planned-hires) sets out for approving one. Each stays off To decide, with neither Approve nor Reject, its details saying why.
        - **Taken along:** it also marks a draft whose approval takes along one another approver must approve, such as a feature given a new choice made on Lists that the role can't approve, or filled in a column still drafted to be added that this account submitted a change to, or one marked for Unseen details, such as a project naming a proposal drafted to be added for an owner the role can't see, or a feature drafted to be added linking someone the role can't see, or an activity on a project drafted to be added for such an owner. It stays on To decide, since it can still be rejected, and Approve names the drafts another approver must approve.
      - **Change:** Added, Changed, Removed or Reordered, or Discarded for a private change discarding a submitted draft.
      - **State:** Waiting, Rejected or Private, shown from the start so it can be filtered by.
      - **What changes:** In the lighter form of [A change in words](../standards/ui-conventions/pages-and-panels.md#history), with the whole change in its tip, a phrase to a line. An Added entry names each value the record is added with but its name, as the field then its value, such as Class Personal, leaving out those empty or not ticked; a column being added names only its class. `describeAdded` in `apps/web/src/changes.ts` words each value, and `namingFields` in `packages/shared/src/drafts.ts` gives the fields that name a record. A Discarded entry names what the submitted draft changes, which goes with it.
      - **Area:** The areas whose Approvers decide it.
      - **Made by:** Left out on Private.
      - **Drafted:** The day.
      - **Reason:** A rejection's reason, after, for a private change another account's waiting draft holds, whose draft is waiting, with when it was submitted in its tip.
      - **Key:** The key of the draft's record, hidden at first, empty for the planning settings, which have none.
    - **Row menu and grouping:** A row's menu offers Copy link to the record. Group by offers Change, State, Type, Area and Made by.
      - **Discard and Resubmit:** On To decide and All drafts, a row's menu also offers Discard draft…, and Resubmit once rejected, for a draft the user may discard, as [The menu](../standards/ui-conventions/tables.md#tables) sets out. Private leaves them to its own buttons, since a change there goes with those linked to it.
    - **Draft mark:** The dot in a row's slot is its only draft mark, as [A table of drafts](../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
    - **Ticks:** Rows can be ticked on To decide and Private; All drafts has no ticks.
      - **On To decide:** Each draft the role may decide now can be ticked, as [Ticking rows](../standards/ui-conventions/tables.md#tables) sets out. A row's menu on To decide offers Approve draft… and Reject draft… too.
      - **To decide's buttons:** At the heading's right, while rows are ticked, are Reject… and Approve n drafts…, counting only the ticked drafts this account may approve, with a dimmed line before them saying how many need another approver. Approve is greyed out only while every ticked draft does.
      - **On Private:** Each change can be ticked, with the changes it must go with ticked alongside. At the heading's right, while rows are ticked, are Discard n changes…, which asks first, and Submit n changes…, which asks only when someone else changed a value since. Submit counts only the changes that go, with a dimmed line above the table saying how many wait for another account's draft, and is greyed out, the line saying whose draft is waiting, while every ticked change does.
    - **Details:** A draft's details open beside the table from a click on its Record cell or Show details in its menu, as [A draft's details](../standards/ui-conventions/pages-and-panels.md#details-panels) sets out, with its record's key under its title.
      - **Its menu:** The ⋯ at the top of the details holds the row's menu, less Show details.
      - **Show on:** Under the title and key are Show on and the record's page, such as Show on Releases, opening a release's draft on Releases' Releases tab, and a schedule's or cycle pattern's on its Schedules tab, with its details open.
- **Undo, not confirmation:** As [Saving and Undo](../standards/ui-conventions/entering-and-saving.md#saving-and-undo) sets out.
- **Empty and failed states:** An empty table keeps its bar and column headings and says so in a dimmed line across it, as [An empty table](../standards/ui-conventions/tables.md#tables) sets out. A table that cannot be loaded says so and offers Try again.
- **Messages:** As [Saving and Undo](../standards/ui-conventions/entering-and-saving.md#saving-and-undo) sets out for failures.
- **Styles:** Mantine's components, theme, and style props, such as a one-off size or margin, come first. Anything more goes in a CSS Module, never in a `style` attribute.
  - **Exceptions:** A position or size worked out while the page runs, such as where the app menu opens, the org chart's cards, the Features Board's columns, a timeline's bars and a table's column widths; and a colour chosen in the data from the palette, such as a team's colour or a note's text colour.
  - **Setting them:** Each exception may be set in a `style` attribute, directly or as a CSS variable a CSS Module reads.

## Shared Building Blocks

One component does each job, in `apps/web/src/`. A new screen uses or extends the one listed rather than making another, and a review rates a second one doing the same job as HIGH, as [Reuse across the codebase](../standards/code-review.md#architecture-and-design) sets out.

- **Tables of records:** `RecordGrid` in `record-grid.tsx`, given its records, columns and actions as `record-table.ts` sets out, with each kind of cell, its display and its editor, in `cellKinds` in `cell-kinds.tsx`.
- **Every table drawing only the rows in view:** `RecordGrid` draws them with `RowsInView` in `rows-in-view.tsx` and `drawn-range.ts`.
- **A table its page makes as it draws:** `MadeGrid` in `made-grid.tsx`, given what the table is made from, so it's made again, and its rows drawn, only when that changes, as the plan pages' tables are.
- **A dialog:** `AppDialog` in `dialog-actions.tsx`, which starts focus on the first field and can't be closed while busy, opened with `useDialogState` there, which puts focus back where it was opened from.
- **A number with a menu of units beside it:** `UnitField` in `unit-field.tsx`, in forms, panels and dialogs.
- **A table whose records never have drafts:** `liveTableParts` in `live-table.ts`, its records as they are and no drafts to decide, given to `RecordGrid` with `withDrafts={false}`, as Accounts', Roles' and a private page's tables are. Accounts, Roles and Data classes, changed only in their dialogs, draw it with `LiveRecordGrid` in `live-record-grid.tsx`, with one record's details beside it. Mentions draws it with no details, since a row opens its message.
  - **Their details:** Accounts', Roles' and Data classes' are `LiveRecordPanel` in `record-details.tsx`: the key, then the table's columns under Details, read only, then any sections of the record's own.
- **Columns of planned work:** `planningColumns` in `planning-columns.tsx`, the columns features and activities share, drawn by Features' and Activities' tables, `feature-table.tsx` and `activity-table.tsx`.
- **Tables taking added columns:** `inGroupsThenAdded` and `valuedRequest` in `plan-table.tsx`, a table's own columns then those added to it, shared by every table of the plan's pages, Projects' in `project-grids.tsx`, each drawn with its columns' dialog by `PlanGrid` in `plan-grid.tsx`.
- **Adding and changing a column:** `ColumnModal` in `column-editing.tsx`, with what the table's columns may be, and how they're saved, as a `ColumnPlace` from `column-places.ts`, or from `private-columns.ts` for a private page.
- **Added columns in a dialog:** `useAddedFields` in `added-fields.tsx`, a record's values in the columns added to its table, under Columns, with their checks and changes, as the milestone dialog asks for them, with `DialogForm` in `dialog-form.tsx` for the form, whose buttons stay in view while its fields scroll.
- **Search, views, and the bar above a table:** `TableSearch` in `table-search.tsx`, `ViewBar` in `table-controls.tsx`, and `ViewsMenu` in `views-menu.tsx`, with a page's saved views, on a table or not, such as the Org chart's, from `useSavedViews` in `saved-views.tsx`.
- **A button a menu drops from:** `DropButton` in `app-menu.tsx`, its words followed by `DownArrow` there.
- **Side panels:** `WithSidePanel` and `SidePanelFrame` in `side-panel.tsx`, the frame holding a panel's heading, with its marks beside it, its subtitle and its actions. A record's details panel is `RecordPanel` in `record-details.tsx`, on that frame, with its ⋯ menu from `usePanelMenu` in `panel-menu.tsx`, which a draft's details, `DraftPanel` in `drafts-panel.tsx`, use too. Every ⋯ menu in a side panel, `RecordMenu`'s and a list's drafts' included, is drawn by `PanelMoreMenu` there.
- **Shown on hover or focus, one at a time:** `followLastInput` in `last-input.ts` marks the page with `data-pointing` while the pointer, not the keyboard, was used last, so such a control follows whichever the person uses, as a details panel's pencils do inside `pencilsArea` from `side-panel.tsx`; `pointingLast` there reads the mark.
- **Choosing a record's colour:** `ColourMenu` in `colour-menu.tsx`, the palette and a way back to none, or to the team's for a record that takes its team's, saved at once, undone from Undo in its notification or by Cmd+Z or Ctrl+Z, and `ColourRow`, the Colour row of a record's details, for reporting teams, feature teams, features and activities.
- **A coloured name:** `ColouredName` in `colour-swatch.tsx`, as [A coloured name](../standards/ui-conventions/drafts-and-values.md#values) sets out.
- **One tooltip for a whole table:** `TableTips` in `table-tips.tsx`, showing the tip of whatever carries `tipAttribute` under the pointer or in the cell with keyboard focus, such as a feature team's whole name or an estimate's hours. The pointer's tip shows above, and keyboard focus's below its cell, or before it at the window's foot, so a tip never covers the row just changed. A heading, which takes focus only as the page puts it there, such as a draft panel's title as its link opens, shows its tip only to the pointer.
- **Words naming something new:** `NewWords` in `new-words.tsx`, semibold in the link colour, with what is new read aloud after them, as the Discussion row's count and Mentions' Where are.
- **A mention's words:** `MentionStart` in `mention-start.tsx`, the start of the message, or Message deleted, dimmed, on the Overview's card and Mentions' Message.
- **When a tip shows:** `useTipShown` in `tip-shown.ts`, while the pointer is on its element, or while the element has focus the keyboard gave it or a key is pressed on it, and not after Esc, so focus set after a click, such as on a menu's first item, shows none. The tips below and `ReasonTip` in `turned-off.tsx` use it.
- **A tip for words cut short:** `useCutTip` in `cut-tip.ts`, giving the whole of words cut short on one line, such as the top bar's account name and development label.
- **Resizing by an edge:** `ResizeEdge` in `resize-edge.tsx`, for side panels and table columns, with a table's column widths in `useColumnWidths` in `column-widths.ts`.
- **Sharing a height by an edge:** `HeightShareEdge` in `height-share-edge.tsx`, from `ResizeEdge`, between stacked side panels and, as `PartsShareEdge`, above a panel's foot, with a share kept in the browser by `useKeptShare`.
- **A text field with an × to empty it:** `ClearableInput` in `clearable-input.tsx`.
- **A record's files:** `FilesField` in `files-field.tsx`, in a details panel, a New form or a dialog changing a saved record, given where the record keeps its files as a `FilesPlace`; a file read from the server is saved by the browser through `saveBlob` in `downloads.ts`, as exports are.
- **Choosing from a list:** `ChoicePicker` in `choice-picker.tsx`, with its New option given by a column's `adds`, and the plan's New form it opens, stacked under the picker's panel, from `useAddFromPanel` in `add-from-panel.tsx`.
- **A list a character typed in the editor opens:** `suggestionList` in `suggestion-list.tsx`, given what it offers, as @ offers accounts in `mention-picker.tsx` and # offers records in `record-picker.tsx`, with `insertPicked` putting the choice in.
- **Typing a list's choices:** `ChoiceEntryRow` in `choice-entry-row.tsx`, the empty row starting with + where a choice is typed or several pasted, with `useChoiceEntry` in `choice-entry.ts` and the refusals in `choice-rules.ts`, on a list's panel and in a column's dialog for a new list, through `NewListChoices` in `new-list-choices.tsx`.
- **Adding another kind of record from a record's details:** the same stacked New form, from `useAddFromPanel`'s `addActivity`, wired to Add activity by `addingActivity` in `activity-list.tsx`.
- **A group of choices in a menu, the chosen one ticked:** `MenuChoices` in `app-menu.tsx`.
- **A menu beside the pointer:** `MenuAtPoint` in `app-menu.tsx`, for a right-click on a table's row, a timeline's row or a card, and their menus opened from their keys or a card's ⋯, placed by `menuPoint` in `menu-opening.tsx`, with `useRecordMenu` there holding the menu of a table's rows, a card or a timeline's rows, and `RecordMoreButton` there the ⋯ of a card or, on a touch screen, a timeline's row.
- **A column in units:** a column's `units` in `record-table.ts`, resolved into the unit and decimal places the view names by `inViewUnits` in `grid-columns.tsx`, with `useChosenUnits` in `record-editing.tsx` for a form or panel's own choice, and an estimate's cell in `EffortCell` in `effort-cell.tsx`.
  - **A column of effort:** `effortColumn` in `effort-column.tsx`, the built-in Effort and every added Effort column alike, given where its hours are held and, for a proposal's, the features' total that stands in for none, with the conversions read by `useEffortConversions` in `effort.ts` wherever a table shows one.
- **Entering a day:** `DayInput` in `day-input.tsx`.
- **Adding a record in a side panel:** `NewRecordPanel` in `new-record-panel.tsx`, driven by a table's columns, with each page drawing its own fields in it: `NewPersonPanel` in `new-person-panel.tsx` for People and `NewPlanRecordPanel` in `new-plan-record-panel.tsx` for the plan's records.
- **A record's details in a side panel:** `Row` for each value, `RecordLink` for a link to another record, `RecordLinkList` for several, one to a line, `RecordSection` for a headed group of rows, and `DetailSections` spacing the sections, in `record-details.tsx`, with `FoldedNote` in `folded-note.tsx` and `FoldedList` in `folded-list.tsx` for a long note or list. `ColumnDetails` in `column-details.tsx` draws a table's columns that way, for the plan's records and a private page's rows.
- **A record's timeline of days:** `RecordTimeline` in `record-timeline.tsx`, one row a day newest first, each change a `Phrase` whose values may link, marked as a part its draft adds or takes away, with Today drawn across as a timeline draws it, and `FoldedList`'s newest-first folds.
- **A short list of records in a side panel, with buttons under it:** `ShortList` in `short-list.tsx`, such as a release's features and a project's activities.
- **A details row's name showing the records it lists on their own page:** a column's `showOn` in `record-table.ts`, drawn as the row's name by `Row` in `record-details.tsx`, with `ShowOnItem` there for the same in the record's menu, such as a project's Activities from `activitiesShowOn` in `activity-list.tsx`.
- **Changing a record's values in a side panel:** `useRecordEditing` in `record-editing.tsx`, with what a person's notes add in `person-editing.tsx`.
- **A record's menu outside a table:** `RecordMenu` in `record-menu.tsx`, such as a milestone's in a project's details, offering Submit for approval… where `usePublishDraft` in `publish-draft.tsx` gives it.
- **An empty table's line:** `EmptyTableRow` in `empty-table.tsx`, with its words from `emptyTableWords`, in the shared table; its words and link alone, as an empty timeline shows them, are `EmptyLine` there.
- **A diamond on a timeline:** `TimelineDiamond` in `timeline-diamond.tsx`, marking a single day, as a release's Ships on does.
- **A table's timeline:** `DatesTimeline` in `dates-timeline.tsx`, on the shared timeline: a row for each record put on it, with a named mark for each value that has a place in time, a Live lane where a draft moves them, and each row's menu. Every table page with such a column the reader sees offers it through Table | Timeline beside the title, or after the tabs, as [A table's timeline](../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out.
- **A timeline row's name:** `TimelineRowName` in `timeline-row-name.tsx`, with its draft's marks, cut short with its whole name in its tip, as the schedules' and a table's timeline rows show it.
- **Something that could not be loaded:** `LoadProblem` in `load-problem.tsx`.
- **Notes:** `NotePanel` and `NoteCell` in `note-editor.tsx`, `NoteView` in `note-view.tsx`, and `useNoteWriter` in `note-writer.tsx`, which a note and a message each set up (toolbar, views, height and keys), with `useNoteEditing` in `note-editing.tsx` opening one from a record's details and keeping it in the address, through `note-address.ts`, and `useTableNoteAddress` in `grid-note-address.ts` keeping one opened from a table's cell. The formats an editor loads, and `pastedTablesAsLines` for a pasted table, are in `note-format.ts`.
- **A record's discussion:** `DiscussionRow` in `discussion-row.tsx`, the last row of a record's Details, `useDiscussionOpening` in `discussion-opening.tsx`, which a page holds to stack the discussion under the details, and `DiscussionPanel` in `discussion-panel.tsx`.
- **Links:** `LinkEditor`, `LinkCell`, and `LinkMenuItem` in `link-field.tsx`.
- **A draft's menu items and deciding drafts:** `DraftItems` in `list-drafts.tsx`, `DecisionModal` in `decision-dialog.tsx`, opened by `useDecisionDialog` there, and the reason Approve is turned off, `approveTurnedOff` in `draft-details.tsx`.
- **Draft and status marks:** `DraftedItem`, `RowMarks`, `MarkedItem`, `FactBox` and `LiveLine` in `status-mark.tsx`, `DraftedValue` in `drafted-value.tsx`, under the page's `DraftView`, as [Drafts](../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
- **A count of new things in the sidebar:** `NewCount` in `sidebar-group.tsx`, after a page's name and on a folded heading, a badge in the rail.
- **A moment:** `formatMoment` in `day-formats.ts`, a day and its time of day, shared by Access history and Mentions.
- **A group of the sidebar's pages:** `SidebarGroup` in `sidebar-group.tsx`, the pages under a section's heading, which folds them, with `RailTip` there naming each in the collapsed rail, used by the sections in `navigation.ts` and by Mine in `mine-section.tsx`, whose pages it lets move when given `moving`.
- **Moving items:** `MoveItems` and `Grip` in `move-items.tsx`, a menu's four moves and an item's grip, with `stepOf`, `droppedPlaces` and `liftedWhileDragging` in `moving.ts`, shared by a list's choices and the pages under Mine.
- **Text Fathom fills in, and a day after an item:** `FilledIn` and `FromDay` in `status-mark.tsx`, the grey italics of a made name, and the grey "from" and a day, kept on one line.
- **A record's key after its name:** `KeyAfter` in `record-key.tsx`.
- **A key in text as its record:** `RecordKeyName` in `record-key-name.tsx`, for a key or a link to a record in a note, a message or a Web link cell, named through `useRecordName` in `record-names.ts`.
- **A page's title row:** `PageHeader` in `page-header.tsx`, with the Export icon from `PageExportMenu` in `page-export.tsx`, and the tabs from `HeadingTabs` and `HeadingTabPanel` there, with any switch after them, together on a line of their own when they don't fit beside the title. A switch without tabs takes that line too.
- **Exporting a table:** `useTableExport` in `table-export.tsx`, offering the export to the Export icon through `useOfferedExport` in `page-export.tsx`, the question in `export-question.tsx`, and the file, its name and saving it in `exports.ts`.
- **A dialog's buttons:** `DialogActions` in `dialog-actions.tsx`.
- **Added columns in a dialog:** `useAddedFields` in `added-fields.tsx`, with `DialogForm` in `dialog-form.tsx` for the form.
- **Asking before a removal or a discard:** `useRemovalQuestion` in `removal-question.tsx`, with the button that keeps, such as Cancel or Keep adding, and the change's red button, as a private page's Remove page… and Remove column…, and deleting an unusable view, ask.
  - **Discarding something typed:** `useDiscardQuestion` in `discard-question.tsx`, through the same question.
  - **Discarding a draft:** `DiscardDraftProvider` in `discard-draft.tsx` for a submitted draft, and `DiscardChangesModal` in `unpublished.tsx` for the private changes chosen on Drafts.
- **A page's ⋯:** `PageMenu` in `page-menu.tsx`, on the side panels' `PanelMoreMenu`, given to `PageHeader`'s `action`, with Copy link and Copy key from `CopyItems` in `record-key.tsx`, which the key under a title offers too.
- **A column's filter:** `FilterPopover` in `table-filters.tsx`.
- **A filter across a table, from the bar above it:** a table's `barFilters`, each drawn by `BarFilterButton` in `table-filters.tsx` with `FilterPopover`, and filtering the rows beside the draft filter through `filtersBesideColumns` in `table-view.ts`.
- **Icons and colour swatches:** `Icon` in `icons.tsx`, drawn from Lucide as [ADR 0004](../adr/0004-ui-components.md#decision) chose, and `Swatch` in `colour-swatch.tsx`.

## Planned

Designs agreed but not built yet:

- **A page that can't load:** every page and part of one that can't load its data showing `LoadProblem` ([issue #194](https://github.com/ribbitworks/fathom/issues/194)).
- **[Private pages](pages/mine.md):** as the [private tables design](https://github.com/ribbitworks/fathom/issues/230) sets out, still to come:
  - Lookup columns, with Metrics breaking down by a lookup.
