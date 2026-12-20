---
title: "People Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/people.md"]
last_updated: "2026-12-19"
---

# Fathom: People Page

People lists everyone employed, one row each, with planned hires beside them. It sits in the sidebar's People section, for roles that see people. Its table follows [Tables](../../standards/ui-conventions/tables.md#tables); this document covers its rows, columns, the date row, Person details and Group by.

[People help](../../help/people.md) describes it for the people who use it, and [Visual Design](../visual-design.md) covers what every page shares.

## Heading

- **Table | Timeline:** beside the title, kept in the address, for People's [timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines); then New column and New person at the right. At 100 added columns, drafts included, New column is turned off, with "The People table holds at most 100 added columns." above the table. It counts only the columns the reader's role sees; the server counts every one, and its refusal shows at the foot of the column dialog.

## Rows

- **People who have left:** Left out while their end date has passed by the day shown, and shown with **Show departed** in the Views menu, as Releases' shipped releases are with Show shipped ([What the Views menu holds](../../standards/ui-conventions/tables.md#tables)). On another day, People lists only those employed then, so nobody listed has left.
- **Hidden rows:** A reader who doesn't see Personal details misses those yet to start today. The server sends only how many, and the page says so as [Tables](../../standards/ui-conventions/tables.md#tables) sets out, after the people it counts: 135 people (5 hidden) and 11 planned hires on Dec 11, 2026, or, with no person shown, 0 people (5 hidden) and 3 planned hires. While a filter or a search narrows the rows, it reads 3 of 135 people (5 hidden) and 1 of 11 planned hires on Dec 11, 2026.
  - **Not counted:** Someone a filled hire's placeholder stands in for, since the reader sees the placeholder; someone only drafted, who is no row yet; and those who have left, which People lists to no reader unless Show departed brings them back, and only a reader who sees dates is sent them. Other days are only for readers who see dates, so nothing is hidden there.
  - **Other pages:** The Org chart says nothing, having no count. Capacity hides nobody from a reader who sees start and end dates, listing everyone employed in its months; any other reader is shown those current today, as People shows them.
- **Still reachable:** A link to someone who has left, such as from Reports to, the history or a timeline, opens their details beside the table, whether their row shows or not.

## Columns

- **Kinds of row:** The State column tells people and planned hires apart, so there is no Kind column. Metrics name each kind, such as 150 people and 6 planned hires.
- **Order:** Name, ID, Position, Has reports, State, Start, End, Next change, Reports to, Reporting since, Reporting team, Feature teams, then the added columns.
- **Has reports:** A checkbox straight after Position, ticked for those flagged as managers.
- **Changes over time:** A column added to People may keep its values over time, as Position does. New column offers the box for every type but Note, Files, Lookup and the calculated ones, ticked at first, before Required. It is fixed once the column is made: Edit column shows it greyed, its line reading A column cannot start or stop changing over time. No other table offers it, nor does a page's own column.
- **Start:** A person's start date. A planned hire's is its target date, with a grey Expected box after it, changed as any date is by a role that may change planned hires. It sorts and filters as a date, Metrics break it down by month, and it is empty for a hire with no target date.
  - **Readers sent people's dates but not the target date:** See the month the hire is expected in its place, such as Mar 2027 with the Expected box, read only, since the month is General. A month sorts as its first day, and a date filter finds it when any of its days is in range.
  - **Readers sent the target date but not people's dates:** See Start in its place, in the table and in saved views, with planned hires' target dates and people's cells empty.
  - **Readers sent neither:** See no Start column, and no Start in any record's details. A planned hire's heading still names its month, such as Planned, expected Mar 2027.
- **Next change:** The day of the person's next change after the day shown, the same day their details' Timeline section names next, by the same rule and from the same reading, or empty. It never says what changes. Read only.
  - **Who gets it:** Readers who see start and end dates and Planned values, each counting only the changes their classes let them see, as their timeline does. Others have no column, and nothing says it's missing. A date that comes from a planned reorganization, a planned value or a filled hire is recorded in the access history as a view of it.
  - **Its date:** A link that moves the page to that day, in the cell and in Person details, for readers who may show that day; otherwise plain. In a cell it keeps focus on its cell, as a cell's link does, and the row's menu offers Open Next change to follow it from the keyboard. In Person details, a date followed to a day with no later change leaves focus on the details' title.
  - **A draft:** The date follows the person's timeline as their draft makes it, with the changes its Timeline section marks, so a draft that adds, moves or takes away a change moves it. When that changes the date, the cell has the draft's dot, credited to whoever made the change, and Live shows the live date. The dot's tip names the change as the timeline words it, with its day, such as Reports to Ana Ruiz changed from Leo Park on Jan 4, 2027.
  - **Planned hires:** Empty, since they have no timeline.
  - **As a date:** Shown at first and can be hidden. It sorts and filters as a date, and exports as one, in the Planned values class.
- **Reports to:** Picked from people and planned hires flagged as managers, live, and not gone by today.
  - **Each described:** Under their name, by their position, then the name of the team they're on, or whom they report to where it has none, such as Engineering Manager, reports to Mateo Quintero Reynoso, so two with the same name are told apart.
  - **A pasted name:** One that more than one of them has is refused rather than given to the first.
  - **Left:** A manager whose end date has passed shows a Left mark, only to readers who see Personal details.
  - **Reports after leaving:** A manager's End shows a red box saying how many would still report to them after it, such as 3 reports, until each has a new manager, in the cell and their details ([Warnings on a value](../../standards/ui-conventions/drafts-and-values.md#values)).
  - **Coming Position and Has reports:** On today, in Person details only, the first planned for a later day follows today's value in grey, such as Senior Engineer from Mar 1, 2027, only to readers who see Planned values. The table's cells show today's value alone, so a glance at today's table never shows a plan. A draft planning one changes the coming value and leaves today's, marking the cell with its dot, whose tip names both, or, for readers sent Next change, marking Next change instead, since today's value doesn't change; choosing the value in force before it again on its day withdraws the draft, and approving that takes back an approved plan. The Drafts page words it Position from Engineer to Senior Engineer on Mar 1, 2027, and a draft moving only its day Position Senior Engineer moved from Feb 1, 2027 to Mar 1, 2027. A draft replacing a plan with a value on another day names the plan's day too, as Position from Software Engineer on Mar 1, 2027 to Test Engineer on Jan 15, 2027, since today's value holds until then; the coming manager's reads the same way. A draft of Position, Has reports or a column that changes over time from an earlier day names its day the same way, on Drafts and in the row's menu, as Position from Engineer to Senior Engineer on Mar 2, 2026, sent in the draft's `takesEffect` only where its change is, so only to readers who see Past values.
  - **Coming column values:** A column that changes over time does the same, for readers who see Planned values and the column, such as Ashgrove from Mar 11, 2027, or None from Mar 11, 2027 for a value emptied then; a Checkbox's reads No. The Drafts page words it Site from Kestrel Bay to Ashgrove on Mar 11, 2027, and a draft moving only the day Site Ashgrove moved from Mar 1, 2027 to Mar 11, 2027. A draft replacing a plan with one on another day names both days, as Position's does.
  - **Coming manager:** On today, in Person details only, the first change of manager planned for a later day follows today's manager in grey, such as Ana Ruiz from Mar 1, 2027, or No manager from it, only to readers who see Future reorganizations. The cell shows today's manager alone. A draft planning one changes the coming manager and leaves today's; its dot's tip names both before it. The Drafts page words a draft moving only its day Reports to Ana Ruiz moved from Feb 1, 2027 to Mar 1, 2027. For readers sent Next change, the dot is on Next change instead, since today's manager doesn't change.
- **Reporting since:** The date the line runs from, in Past managers' class; changing it moves the line. Shown, in the table and in details, only to readers who see Past managers as well as start and end dates.
- **Reporting team:** Follows from Reports to and isn't edited, shown by the team's name, or its manager's while it has none. The team is renamed on the [Org chart](org-chart.md) or in its manager's details. A name its manager's draft changes has that draft's dot, as a value another record's draft changes has.
- **Effort columns:** An added Effort column is shown in the unit its column menu's Show in chooses, as Effort is on Features, with the conversions read once People holds one. A person's details spell it out in People's unit, with its hours, and edit it with a menu of units beside the field, as New person and Fill do. Beside the Org chart, which has no column to take a unit from, the details start in hours. Metrics adds it up, and nothing counts it in capacity, as [Units](../visual-design.md#components) sets out.
- **Feature teams:** After Reporting team, each person's feature teams on the date shown, each after its colour's square, named as the Draft view shows them, so a team its draft renames has the rename's dot, as a renamed choice does, read only, since allocations decide them, as [Feature team membership](../domain-model.md#feature-teams) sets out. Sent only to those who see feature teams.

## Date Row

The date row sits above the table here and above the [Org chart](org-chart.md), only for a role that sees other dates. People's timeline hides it and shows people as they are today; the table shows the day chosen again.

- **Parts, in order:** a Date box, a back arrow, a timeline of 24 months either side of today, a forward arrow, and Today. Where the row is too narrow for the months' names beside the Date box, the arrows, the timeline and Today go under it.
  - **The timeline's names:** It names each year's January, or the January of every few years where it's narrow, so the handle on a month shown never sits beside another month's name, such as Nov 2026 beside Feb 2027.
- **Range:** Without Confidential data, People and Reporting teams stop at today. Feature teams reach future dates with Personal details alone.
- **Feature teams on future dates:** Draw people as they are today.
- **On another date:** On an earlier date, only managers can change on People and Reporting teams, for those who may change Past managers; on a later date, for those who may change Future reorganizations too, as a planned reorganization. On People, Position, Has reports and the columns that change over time change too, from the date shown: on an earlier date for those who may change Past values, on a later date, as a plan, for those who may change Planned values too. Reports to stays read only for someone whose line today starts after the date, its tip naming the first day it can change, such as Changes to manager cannot be made before May 6, 2025. Others see a later date read only. On Feature teams, leads change on a later date, or on an earlier one for those who may change Feature team dates.
  - Where nothing can change, it is read only: the chart has no Draft menu and shows teams or reporting lines as approved.
  - People lists those employed then, with no New person, New column or row menu.
- **Planned hires:** Shown today and later. None show on earlier dates, since past plans are not kept. On a later date, they carry their drafts to readers who may change from it, as people do, so a hire being filled is marked; others see them as approved.
- **Saved views:** A view may keep the date shown, as [Tables § A view's day](../../standards/ui-conventions/tables.md#tables) sets out.
  - One with no target date reads Planned, no target date, with Start empty, on every date, since the date shown's month would read as one someone set.
- **What changes:** The date changes the rows and dated values, such as Reports to, Reporting team, Feature teams, Position, Has reports and the columns that change over time, never the columns shown.
- **The count:** After the bar's buttons, it names the day it counts, such as 137 people and 10 planned hires on Nov 20, 2026, as a [month grid's](capacity.md) count names its month. While a filter or a search narrows the rows, it names how many of each kind are shown of all, such as 6 of 137 people and 1 of 10 planned hires on Nov 20, 2026, naming only the kinds shown, or the kind there is when none is, as a month grid's does.
- **Back:** Choosing another date adds to the browser's Back, here and on the Org chart.
- **Place:** Under People's search row, as the Org chart's is under its finder.

## Person Details

Person details open beside People or the Org chart, as [Details Panels](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out.

- **Heading:** The name, then the position and Show on org chart or Show in People. For someone who has left, each link turns on Show departed, so their card or row shows. For someone not yet started, Show on org chart opens the chart on their start day, offered only to a role that may show later days.
- **Sections, in order:**
  - Details: People's built-in columns, in People's order and with its labels, each where the kind of record has it
  - Columns: every added column People shows the reader
  - Reporting: Team name, for someone with reports, the one place on People to rename their team, then Direct reports, including those yet to start, with Starts and the day. On People, a person's Direct reports leave out the planned hires reporting to them, which are rows beside the details; on the Org chart, they list them, as the card counts them. Beside the Org chart's feature teams, the panel has no Reporting section.
  - Feature teams, for a person, not a planned hire, for those who see them: Leads, each team after its colour's square, or None
  - Timeline, for a person, not a planned hire, for those who see start and end dates: the next day of changes after the day shown and the latest on or before it, then Show timeline
- **Same as People:** The panel shows only what People shows the reader, and follows the Draft menu beside it. Personal details shown are recorded in the access history.
- **Who gets it:** Readers who see the chart but not people have no panel.
- **Following:** Choosing a manager, a report, or a person a Record column links to shows them in the panel, as does a filled planned hire, shown as the person who filled it. Any other record a Record column links to opens on its own page: the plan's records on Features, Activities or Projects' tabs, a release or schedule on Releases, and a feature team on the Org chart.
- **Editing:** A value the reader may change on People has a pencil opening its cell's editor, and so does Team name. Reporting team, Feature teams and Direct reports have none.
- **Another date:** The panel shows the person then. Only Reports to has a pencil.
  - **Someone who has left by then:** shown as they are today, marked Left, with End's warning while people still report to them then, and no pencil.
- **Timeline:** Show timeline opens the person's timeline in its own panel under the details, as a note's does, kept in the address (`timeline`). The details and the timeline share the side column's height, as [Resizing a stack](../../standards/ui-conventions/pages-and-panels.md#panels-and-focus) sets out. On a narrow screen it covers the details, opened from them or from an address naming both.
  - **Its days:** newest first, one row a day: planned days in grey above Today's line, drawn across as a timeline draws Today, then the past; six on each side, the rest under Later dates and Earlier dates.
  - **Its changes:** Filled and the hire, Start, Position, Reports to, Has reports, each column that changes over time, Feature teams and Leads added or removed, Direct reports and Members added or removed, and End, one to a line in that order, in one form: the field, the new value, then changed from the old; with how many others the same new manager came to that day.
    - **A column's:** named by the column as the details name it, a drafted rename too, its values in the column's own words, such as Site Ashgrove changed from Kestrel Bay, the same beside People and the Org chart. A value that can't be read, such as a record in a table the reader doesn't see, leaves the column named alone. Next change's tip words a drafted one the same way.
  - **A manager's:** Direct reports joined and left their team, from the day a line naming them starts until the report's next line or end date, and Members joined and left a feature team on the days they led it, as Members, the person, added to or removed from the team; a member who leaves Fathom without leaving the team isn't listed, their End being on their own timeline. A stay naming the manager twice in a row is one, and an end date ends it before a later line. Those added or removed on one day are one line, the first by name, with how many others. A report's change shows under its line's class, as on the report's own timeline: a planned move only to readers who see Future reorganizations, and leaving only when the stay it ends is seen too.
    - **The Start day:** lists the position, manager and each column that changes over time in force that day, but not Has reports; only later values are changes.
    - **No change:** a value kept as it was isn't listed.
  - **Its dates:** each moves the page to that day, for readers who see other days, and a later day only for those who see later days; the day shown is marked, or, with no changes that day, drawn as a line where it falls, in teal.
  - **Who sees what:** readers who see start and end dates. Reading it is recorded in the access history, and the hiring plan's view too when it names a hire.
    - **Managers:** those until today with Past managers' class, and later ones with Future reorganizations'.
    - **Position, Has reports and columns that change over time:** those before the one in force today with Past values' class, and later ones with Planned values'. A column's also needs its own class. Today's says what it changed from only with Past values' class too. A position also needs its list's class.
    - **The rest:** feature teams with their dates' class, and the hire filled with the hiring plan.
  - **Drafts:** a change the person's draft makes has the draft's dot, and one it takes away stays, struck through, in its field's place. They show under the same classes as approved changes, only to readers who see the draft, and follow the Draft menu: Live only leaves out what a draft makes, and Drafts applied what a rejected draft makes.
  - **Links:** a manager links to their details when People lists them on the day shown; a team to the Org chart's feature teams for readers who see feature teams; a filled hire to its key's link.
  - **Following a link:** opening another person's details closes the timeline; moving to another day keeps it open.
  - **A day before someone starts:** the details say they aren't employed then, then end with the Timeline section employed people's details have, its next and latest days and Show timeline; an open timeline stays open, still listing every day of their changes.
- **Notes:** A note opens in its own panel under the details, sharing the height, kept in the address as [Kept in the address](../../standards/ui-conventions/tables.md#the-address) sets out, and can be maximized, as [Maximizing](../../standards/ui-conventions/pages-and-panels.md#panels-and-focus) sets out.
- **Discussion:** A person's and a planned hire's details end their Details with the Discussion row, for roles that read Person discussions, as [A record's discussion](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out. Its panel stacks after any note's. The Org chart's person details have the same row.

### Planned Hires

- **Heading:** The name as its Name cell shows it, with a grey Planned, expected box, and no org chart link.
- **Start:** Its target date with the Expected box, as its cell shows it, and no Expected row. A reader sent neither people's dates nor the hiring plan sees no Start row.
- **Pencils:** Only for those who may change planned hires.
- **State:** Offers only hiring states, since a hire becomes a person only by being filled.
- **Fill:** In the Name cell and under the heading, for those who may change both people and planned hires, only on today, unless the Draft menu shows live values alone. Its form offers New person and Existing person side by side, with the hire's Position read only.
  - Filling happens in this panel, not a dialog, and once filled the panel shows the person.
  - Every column added to People has cells on planned hires, and a hire may leave any of them empty, even a required one.
  - A new person's form also asks for each required added column the hire left empty.
  - The manager starts as the hire's and can be changed. A new person's start date starts as the hire's target date. Someone already in Fathom moves from today, or from their start date if they haven't started.
  - **Leads:** for readers who see feature teams, and start and end dates, a read-only row after the fields names the teams the person leads, one to a line, each in its colour, then, for a team they start leading after the day shown, from and its first day, dimmed, as the server carries them if approved today (`teamsTakenOn` in `apps/web/src/hire-fill.ts`, on `carriedByFill` in `packages/shared/src/fill-carries.ts`). It follows the start date entered, or the chosen person's start date, and doesn't show when empty.
    - **Its data:** for those readers, People rows of planned hires carry `teamsCarried` on today: each team the hire leads today or later, by name, with its lead records from today. For readers who don't see Feature team dates' class, a team's lead records stop at the first held by a person or taking over from one, so no day says when a person started or stopped leading; the form then shows no lead from there on.
    - **Allocations:** the form doesn't list the hire's allocations; approving the fill moves them, and with them the teams the hire is on, as the [Domain Model](../domain-model.md#allocation) sets out. A draft of them refuses the fill in a notification naming who made it, to a reader who sees allocations.
    - **A team's draft:** the server refuses a fill while a team's draft makes the hire its lead or changes a team it leads; the refusal shows in a notification, and the form keeps what was entered.
  - **On the Drafts page:** a fill's draft adds a line for the teams the person leads, named by the person filling it, or Person for a reader who doesn't see them, such as Avery Fictional leads Field tools, judged from that person as the form judges them.
  - What a fill does is in the [Domain Model](../domain-model.md#planned-hires).

### Adding a Person or Planned Hire

- **New person:** Opens a form with State first, then Details, People's other columns that can be typed in, in its order, then Columns. A hiring state makes it a planned hire. It offers only the kinds the reader may add, as the table's empty row does. Add shows the record's details at once, as [A page's New form](../../standards/ui-conventions/entering-and-saving.md#entering-data) sets out.
  - Changing the kind clears values the new kind lacks, and a grey line names them.
- **A planned hire's empty Name:** Shows in grey its position and ID, the name it will be shown by.

## Group By

- **Place:** After the Draft menu, with Then by as [Tables](../../standards/ui-conventions/tables.md#tables) sets out.
- **Choices:** None, Reports to, Feature teams, Position, State, and every list column, those holding several choices included. Reporting team isn't offered, since it follows from Reports to.
- **Feature teams:** Someone on two teams shows under each, a planned hire on a team included; those on none show under No feature team.
- **Heading counts:** Each heading counts each kind it holds, as the count above the table does, such as 2 people, 1 planned hire, or 1 planned hire.
- **Metrics grouped by Reports to:** Count each manager's direct reports among the rows shown.
- **Manager headings:** The manager's name, then their team's, such as Max Munk, Mobile team.

## Planned

- **The date row:** Drawn as the shared [strip](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines).
