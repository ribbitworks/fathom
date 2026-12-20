---
title: "Capacity Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/capacity.md"]
last_updated: "2026-12-19"
---

# Fathom: Capacity Page

Capacity shows who is allocated to what, month by month: by person on People, and by feature and activity on Features. It sits in the sidebar's People section, after Org chart.

[Capacity help](../../help/capacity.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares.

## Tabs and Access

- **Tabs:** People, then Features, kept in the address as `mode=people` and `mode=features`, in the page's heading. Both are named for their rows.
- **Access:** both need View Allocations, plus View Feature teams and View People, since their months name the people allocated. A role without them has no page.
  - **Without Start date's and End date's classes:** the grids list only those current today, as People does, employed in every month, with no month shaded, Not started or Left. A filled hire stands in for its person, with the hire's own months, until they start.
- **Planning settings:** a plain link at the right of the heading opens [Planning settings](administration.md#planning-settings), for a role that opens it. A tab shows something in place, so the link isn't among the tabs.
- **The last view:** the page opens on the tab and view it last showed, as [The last view](../../standards/ui-conventions/tables.md#tables) sets out. Each tab has its own saved views.
- **Old addresses:** `mode=allocations` opens People and `mode=feature-teams` opens Features, the tabs that took their places. The Feature assignments page's old address opens Features, with the same view, and its old Allocations mode opens People. Views saved on Feature teams open on Features, without their filter by feature team or their grouping by manager, which work rows can't use. The old Settings tab's address, `/capacity?mode=settings`, redirects to Planning settings.

## The Grid Tabs

People and Features are one month grid, on the shared table, with the same months, strip and drafts; their rows, cells, groupings and totals differ, as their own sections set out.

- **Shared table:** grouped one level deep, since each row is made for its group.
- **Rows:** frozen on the left, in one list at first: People's a row per person and planned hire, Features' a row per feature and activity.
  - A group's heading counts each kind it holds, such as 2 people, 1 planned hire, or 3 features, 1 activity.
- **Months:** whole quarters, from the quarter holding the month a year back to the quarter holding the month eleven months ahead; months outside a row's time are shaded: someone's employment on People, a work's span on Features.
  - A thin line between columns, and the current month's heading underlined in today's red, as [Month grids](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out.
- **Strip:** the [strip](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) of the grid's quarters, under the bar, following the grid as it scrolls.
- **Where the grid lands:** opening a tab, Today, a quarter chosen in the strip, **‹** and **›**, and applying a view that keeps a month put the month gone to second, with the month before it wholly in view after the frozen column; the grid's first month has none before it. The current quarter is filled from the first drawing, as after choosing it.
- **The count:** after the bar's buttons, month first, for one month: the month gone to, the second wholly in view, or the first when it is the grid's first month.
  - **People:** such as "Apr 2027: 137 people, 10 planned hires": the people employed that month and the planned hires expected by then, so it changes as the grid scrolls.
  - **Features:** such as "Apr 2027: 21 features, 10 activities": every row, whatever its span.
  - **While the rows are narrowed:** a filter, a search or a month's own filter makes it how many are shown, such as "Apr 2027: 6 of 137 people", and "Apr 2027: 4 of 137 people, 1 of 10 planned hires" only when both kinds are shown. The rows stay put as the month changes, since the filter reads every month, so someone who has left by the month counted stays in the rows but not in the count.
  - **Grouped:** a record under two groups is counted once.
  - That month's heading is filled in the accent colour, as the strip's chosen quarter is.
  - **‹** and **›** step a quarter from that month.
- **Drafts:** marks as [Month grids](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out, carried by each line: a feature's or activity's on People, a person's on Features.
- **Filter across the grid:** a button after the search box opens a filter of the choices its months' filters offer, as [Filtering across a table](../../standards/ui-conventions/tables.md#tables) sets out: Allocations on People, offering everything someone is allocated to, and People on Features, offering everyone allocated to some work in the grid's months.
  - It keeps the rows with a chosen one in any month of the grid, or, with Not allocated or Nobody allocated, those with none in any month. On People, a row under a group counts only that group's months, as its cells do.
  - It reads every month of the grid, not only those in view, so scrolling never changes the rows.
  - The cells still show every line of their month, since a filter chooses rows, not what a cell holds.
  - The view and the address keep it as the filter `any-month`, with a pill such as Allocated to: Offline Sync, or Allocated: Casey Fictional. People offers an activity by its name and its project or release, such as General (Crane Control).
- **Export:** the Export icon in the page's heading saves either tab's grid as a file, as [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out, with a column per month of the grid.
  - A month's cell holds what its cell shows, each line joined by a semicolon: on People each allocation as its work and share, such as Checkout 50%, with Not employed first in a month outside employment; on Features each person and share, such as Casey Fictional 50%, with Not started or Ended first in a month outside its span.
  - Every column is General, but to a reader who sees start and end dates the months are made from them. The export names those details at the classes set on Data classes, asking first when any is Personal or Confidential, and the server records them as held, as People on Capacity or Features on Capacity, whatever the page sends.
  - To a role that sees the hiring plan, planned hires are the plan, as on People, so a file of People holding a hire's row, or of Features while any allocation is a hire's, names the hiring plan too; the server refuses it to a role that doesn't see the plan.
  - The file is named for the grid, such as fathom_allocations-by-month_engineering-manager_drafts-and-live_2027-03-31.csv.

## People

- **Rows:** one per person and planned hire. Group by offers None, Manager, Feature team, and Allocated to.
  - Planned hires are named by their position and ID in grey when they have no name, and their months before the one they're expected in are shaded. People is read only but for its months' cells from the current month on, New allocation and an allocation's details, for roles that allocate.
  - Planned hires sit under their manager by Manager. By Feature team, a person or planned hire sits under each team whose work they're allocated to in the months shown, and under No feature team for the months they're on none.
  - A role that doesn't see People has no planned hires' rows.
- **Grouping by manager:** needs Confidential data too, since later months' managers are future reorganizations. Without it, Group by doesn't offer Manager.
- **Shaded months:** a person's outside their employment and a planned hire's before the month it's expected. They are drawn as a cell that [doesn't apply](../../standards/ui-conventions/drafts-and-values.md#values), as a work's months outside its span are. Pointed at or given focus, such a month says why in its tip: Not employed this month, or Can't join before May 2027. For a role that allocates, a past month's tip says Past months can't be changed instead.

- **New allocation:** each row's ⋯ offers it to roles with Edit Allocations that see Personal details, from the grid's first drawing, so the grid never waits for the features and activities. It opens the shared New form beside the grid, with Person filled in and read only, Work, Percentage, From and To (optional).
  - **Work:** shows loading until the features and activities are read, and says "Fathom could not load the features and activities." under it when they can't be. Then a searchable list of the features and activities, under a heading each, features first, every one but those only drafted to be added; each with its feature team under its name, an activity's release or project first. Typing finds one by its name or what's under it. Work whose name holds what's typed comes first, under its heading, and that heading first.
  - **Percentage:** a switch of the six shares, starting at 100%.
  - **From:** the current month, or the row's first month in its person's employment from then, such as a planned hire's expected month. **To** is optional.
  - **Refused:** Work needed under Work; work the person already has at that share over those months under Work, as Already allocated to the work at the share from the month, since it would change nothing; a month missing or half typed under its box; a last month before the first under To; the server's refusal of a month outside employment under From or To, with the cursor put there.
  - **Saved:** at once, as the allocation's draft, closing the form, with no Undo, as for every change to the plan; the draft is changed or discarded instead. Leaving it with anything entered asks Discard the new allocation?
- **A month's cell edited in place:** for roles that allocate, under a Draft view that shows drafts, each month from the current one on opens an editor over its cell, from Enter, F2, typing or two clicks. The editor is titled by the row and month, lists the month's lines as drafted, each with its share, and ends with an empty line, the keyboard starting on the first line.
  - **Where the keyboard is:** one line at a time is marked: shaded grey, as the keyboard's option in every drop-down list is, with its share in an accent box. On the empty line, that line's box takes the accent and the cursor, and no other is marked. Clicking a line, or the empty line, moves there.
  - **A line:** the arrow keys move between lines; digits typed on one set its share as type-ahead, 5 for 50%, 2 for 25%, 1 for 10% and 1, 0, 0 for 100%. Delete or Backspace ends it from that month, shown struck through with Ends in place of its share, and again brings it back. A digit typed to open the editor sets the first line's share, unless that line can only be ended, when it changes nothing and the editor opens on that line saying why.
  - **The empty line:** reads Add work, dimmed, until something is typed. Typing finds work by its name or its feature team, under Features and Activities, as New allocation's Work offers it. Enter or Tab adds the work highlighted at 100%, with the keyboard on its line, so digits give its share; a click does the same. Delete takes a line added here away again.
  - **Saving:** Enter with nothing highlighted saves and moves down, Tab saves and moves across, leaving the editor saves, and Esc cancels. Each changed line is saved from that month on, with no end, as its allocation's draft, all of them in one change set; a refusal is said in a notification. Ranges with an end month stay in New allocation and Change.
  - **Read only:** a month before the current one has no editor, and the tip Past months can't be changed. It isn't shaded, unless it's also outside the row's time; corrections to past months go through an allocation's details. An empty month outside someone's employment, a Live row, and every month under Live only have no editor.
  - **Outside employment:** a month that still holds work marked Left or Not started opens the same editor, where work can only be taken off, since the server refuses any share there. Delete ends a line from that month, as in any other. The empty line can't be typed in, and says why in grey, in the month's own words, such as Not employed this month; a digit changes nothing, and a screen reader hears the same words.
- **An allocation's details:** a click on a feature's or activity's name in a month's cell, or Show details of it in the row's ⋯, opens them beside the grid for roles that allocate, after the wait [a name has](../../standards/ui-conventions/tables.md#tables), since two clicks edit the month, titled by the person and the work. Details names the person, the work and its feature team; Months lists each run with its percentage, as drafted with the live runs under them where a draft changes it, with Change and End under the list. A run a draft changes is semibold beside live only, as a changed cell is. Under Live only, they list the live runs and mark those a waiting draft changes with Live's dot, as their cells are, or say None after that dot where the draft adds the allocation. A Live row's lines open nothing.
  - **Change:** the New form stacked under the details, without Person and Work, titled Change allocation, named by the details' title under it, with Save: on the run in force this month, from the current month, or the next, from its first month; for an allocation that has ended, on its last run as it was.
  - **End:** a form stacked under the details, named as Change is, asking for the Last month, starting on the current month, with End; it saves a stop from the month after.
  - **Keyboard:** a line's name is kept out of the tab order; each allocation's details are reached from the row's ⋯ instead.
  - **Closing:** focus goes back to the cell or the row's ⋯ the details were opened from, and from Change or End to the button that opened it. Leaving either with anything changed asks Discard changes to the allocation? The details close once the allocation is gone.
  - **Saved:** at once, as the allocation's draft, closing the form and leaving the details open. Change and End wait while a change saves.
  - **In the address:** the allocation shown is kept as `open`, so a reload or a link opens its details, and Back closes them. An address naming one the reader can't see, or one gone, leaves it out.
- **Outside employment:** a line in a shaded month keeps its work and percentage, dimmed, with a red Left box after its name after someone's last month, or Not started before their first, or a planned hire's expected month; its tip and spoken words give that month, such as Left: last month Jan 2027. Warnings, after Over and Under in the Views menu, keeps only the rows with such a line, and the view and the address keep it as warnings. New allocation says under Person when someone's start, or their last month, is still to come, such as Starts Apr 2027, or a planned hire's Expected Apr 2027, as the grid names it. A Live row's lines carry no warning.
- **Possible work:** a line for work whose status means Possible has a grey Possible box after its name, read as Possible, not counted, since the month's total leaves it out. Warnings doesn't keep it. A work's own row on Features has none, being all that work.
- **Deciding allocation drafts:** for roles with Approve Allocations, each row's ⋯ offers Approve draft… and Reject draft… for its allocation drafts, named by the work where there is one, such as Approve Checkout's draft…, and deciding them all where there are several; an allocation's details, which open for roles that allocate too, offer the same for it alone in their ⋯; and the Draft menu approves or rejects every allocation draft shown, as on every table. A row decides only the allocations its lines show, live or drafted, so work a draft takes off too, and grouped by Allocated to, its own; the Draft menu counts each draft once, though someone has a row under several groups. The decision dialog names each allocation as its person on its work, such as Casey Fictional on Checkout. The Drafts page lists allocation drafts too, each named as its person on its work, with the months it changes, its Show on Capacity opening its details on People.
- **Rows:** someone under several managers or feature teams in the months shown has a row under each, holding only that group's months and blank in the rest. Under No feature team, a row holds the months they were employed on none.
- **Renamed people and teams:** a person's name in their row and in a Manager heading, and a feature team's name in its heading, follow the Draft view as a renamed feature's does: drafted and marked beside live, a rejected rename taken back with drafts applied, and the live name with Live's dot under Live only. A Live row names its person as they are live. A person's rename comes with the team months, as People tells it, and only to readers who see people; a team's from Feature teams.
- **Allocated to:** Group by offers it beside Manager and Feature team to roles with Configuration View: a heading per feature or activity, by name, an activity's naming its project or release, then Not allocated.
  - Someone has a row under each feature or activity they're allocated to, in any month, holding every month but showing its line alone. Features, or activities, the reader can't read are one heading of their kind, with no Effort, Allocated or Remaining.
  - **Effort:** the work's estimate, as the Draft menu shows it. Work with no estimate shows Allocated alone.
  - **Allocated:** the hours its allocations give it, after the settings' focus, over the work's span, the same in every month, so it doesn't change with the grid's reach.
    - **The span:** a feature's runs from its Start cycle's first month, or its Target cycle's without one, to its Target cycle's last month; its Needed by is no end. An activity's runs from its Start to its Needed by, else its project's last milestone, for a role that reads projects, or its release's last cycle.
    - **Without a first month:** an activity with no Start counts each allocation from its own first month to that end.
    - **Without an end:** work with no end, a feature with no Target cycle included, counts each allocation from its own first month through the current month.
    - **Drafts:** each is read as the Draft menu shows the work, and the drafts of what it's read from, such as its schedule's cycles or its project's milestones.
    - **Tip:** names the span and what its ends are, such as Apr 2027 to Sep 2027: its Start cycle, 27.2, to its Target cycle, 27.3; or, without a span, From each allocation's first month to the work's end, or through this month without one.
  - **Remaining:** the estimate with the settings' buffer, less Allocated; below zero in red with a minus sign, such as −6 h. It reads None for done or cancelled work. While the Default buffer is above 0%, its tip names it as approved, such as Includes a 10% buffer.
  - **Team size:** work with a team size over its span, by the rule the Features and Activities tables share, follows Remaining with it, such as Team size 2.9, its tip as in those tables and read aloud after it.
    - **People allocated:** then Allocated in people, such as Allocated 2.5 people: Allocated's hours ÷ (the span's months × the hours a whole month gives after focus), to one decimal, its tip the sum, such as 1,920 h ÷ (6 months × 128 h), read aloud after it.
    - **Short or Over:** then, for work not done or cancelled, how far the people allocated fall short of the team size or go over it, as a [status](../../standards/ui-conventions/drafts-and-values.md#values) in red words, such as Short −0.4 or Over +0.1, with the figures in its tip, such as Team size 2.9, 2.5 allocated. Nothing shows when they match.
  - **A narrow window:** where a heading's facts don't fit beside its name, they move onto a second line, as [A long heading](../../standards/ui-conventions/tables.md#tables) sets out.
  - **Only with Configuration View:** the server sends each allocation the hours a whole month of its person's time gives, each feature and activity its estimate, the hours it needs, its span and its team size, the Default buffer and the hours a whole month gives, only to roles with Configuration View, since the focus and buffer can be worked out from them.
  - **Load:** a row for one feature or activity holds part of someone's month, so its cells mark no Over, Under or Not allocated; the Over and Under choices keep someone's rows by their whole row's marks.
  - **Totals:** an Allocated row per feature or activity, its hours each month, and an Allocated, all work row at the foot, in place of the person-month rows.
- **A month's cell:** each feature or activity, after a square in its own colour, or else its feature team's, with its percentage at the right. An activity's tooltip names its project or release, such as General (Crane Control), since activities of different projects and releases can share a name.
  - **A renamed feature or activity:** named as the Draft view shows its rename, and marked as a table marks a changed name: beside live, the rename's dot, a red ring once rejected; with drafts applied, a rejected rename taken back; live only, the live name, with Live's dot while the rename waits. Semibold beside live, as a changed cell is. A Live row names it as it is live. A rename alone gives a person's row no tint or Live row, since a row's draft is the person's allocations. The filter's choices follow the same names.
  - From the current month on, a month off a whole month has a last line, in red and bold, over a faint rule: Over or Under, with how far off at the right, such as +25% or −90%, and the month's total in its tooltip, such as Total 125%. A month with nothing allocated shows Not allocated alone instead.
  - **Drafts:** a drafted row totals and marks its months as drafted, a feature or activity taken off counting nothing, and its Live row as live.
  - A whole month, and every past month, has no last line. The totals still count each row that could be allocated in a past month, a planned hire from the month it was expected included, since the plan allowed allocating it then, so a past cell with nothing allocated is blank and counts as 0 of 1, as a person's does.
  - These are a status, not a [warning](../../standards/ui-conventions/drafts-and-values.md#values).
- **Over:** more than 100%, counting every feature and activity but Possible ones, in a month of someone's employment; a shaded month's lines don't count, so it is never marked, by `loadMark` in `packages/shared/src/allocations.ts`. Done and Cancelled ones count, since allocations are time spent, so future allocations to a cancelled feature or activity show Over until cleared.
- **Under:** less than 100% in a month the person or planned hire can be allocated in.
- **Over and Under choices:** Over and Under, last in the Views menu, keep only the rows Over, or Under or Not allocated, in the current month or any later month in the grid, and either while both are on.
  - Each shows how many rows it keeps, and is offered while a row matches it or while it is on.
  - They don't depend on the months in view, so scrolling never changes the rows.
  - They read each person's row as the Draft menu draws it: as drafted, beside live or applied, and as live under Live only.
  - The view and the address keep them, as `over` and `under`.
- **Capacity:** as the [Domain Model](../domain-model.md#allocation) sets out.
- **Totals:** a Total, person-months row per group and an Organization, person-months row fixed at the foot, such as 7.5 of 9.
  - They count the rows shown, so a filter changes them.
  - The Organization row counts each person once; a person on two feature teams counts in both.
  - Drafts count only under Drafts applied.

## Features

- **Rows:** one per approved feature and activity the reader reads, whether anyone is allocated to it or not, work only drafted to be added showing once an allocation names it, an activity named with its project or release, such as General (Crane Control). Group by offers None, Feature team, Project, to roles that read projects, and Release, to roles that read features.
- **A month's cell edited in place:** for roles that allocate, under a Draft view that shows drafts, each month of a row drawn as drafted, from the current one on, opens the same editor as People's. It is titled by the work and month, such as Offline Sync, Jan 2027, and lists its people and planned hires with their shares. Past months are read only, as on People.
  - **Its empty line:** reads Add person, and finds a person or planned hire, under People and Planned hires, each described by their month as drafted, such as 50% allocated in Jan 2027 or Not allocated in Jan 2027; a planned hire not yet expected is offered turned off, saying why as its shaded months' tip does, such as Can't join before Mar 2027. Typing finds them by name alone, since every one's description names the month.
  - **Outside its span:** a month opens the editor too, empty or not, so people still on work after it ships can be taken off it.
  - **Outside someone's employment:** the line of someone not employed that month, or a planned hire not yet expected, can only be ended, since the server refuses any share for them there. While the keyboard is on it, the empty line says why in grey, in People's words for that month, such as Not employed this month; a digit changes nothing, and a screen reader hears the same words. The month's other lines change as usual.
- **No row menu:** allocation drafts are decided on People and the Drafts page.
- **A month's cell:** each person or planned hire allocated to the work that month, by name, with their share at the right, such as Casey Fictional 50%, marked for drafts as People's lines are. A person's rename marks their name as a renamed feature's is on People, here and as a team heading's lead.
  - **Short or Over:** then, for work not done or cancelled with a team size, in a month of its span, a last line, in red and bold, over a faint rule: Short or Over with how far, in people to one decimal, such as Short −0.4 or Over +0.5, against its Team size, by the rule the Features and Activities tables share. The month's people are its lines' shares summed, such as 50% and 25% making 0.8. Its tip names both, such as Team size 2.1, 2.0 allocated, read aloud after it. Nothing shows when they match.
  - **Only with Configuration View:** the team size and span come with each work's effort, which the server sends only to roles with Configuration View, so without it no month is shaded and no cell compares.
  - A work's months outside its span are shaded, and compare with nothing; its people still show.
    - **Their tip:** names the work's own first or last month, such as Not started: first month Oct 2026, or Ended: last month Dec 2026, and is read aloud. A past month's is as on People.
  - **Drafted spans and team sizes:** a row drawn as drafts make it takes its span and team size as drafted, and its Live row as approved; under Live, both are as approved.
- **Feature team headings:** a heading per feature team, by name, after its colour's square, then No feature team. After its count, the team's lead, such as Lead Avery Fictional, and how many people and planned hires are on all its work in the current month, such as 5 people, each counted once, whatever the search or filter shows, as a heading describes its team. They are counted as the totals count, so drafts only under Drafts applied.
  - **Drafts:** a team's name and lead are as the Draft menu shows them, with rejected drafts taken back under Drafts applied, each marked as [a changed value](../../standards/ui-conventions/drafts-and-values.md#drafts) is: the draft's dot before the name's square or the lead's name, or Live's dot under Live. The lead follows the [org chart's rule](org-chart.md#feature-teams) for a team as shown, with the day a change of lead takes effect against the day Capacity opened on.
- **Project headings:** a heading per project the work names, by its ID and name, such as P-2001 Crane Control, in order of that, then No project. A feature sits under each project needing it, an activity under its project.
- **Release headings:** a heading per release, after its colour's square, named and ordered as [Features' By Release](features.md) names them, the day it ships kept whole on one line, such as Platform: Harbor 1 and the day it ships, then No release. A feature sits under the release of the cycle it targets, an activity under its release; features in Later, and activities of a project, sit under No release. Release is offered once the release schedules are read, so the tab doesn't wait for them.
- **Places by the Draft menu:** a work sits under its feature team, projects and release, and projects are named, as the Draft menu shows them: as approved under Live, with rejected drafts taken back under Drafts applied, and as drafted under Drafts & Live. Work only drafted to be added keeps its drafted feature team, target cycle and release under each, and under Live sits under the projects that name it as approved.
- **Totals:** a Total, people row per group and an All work, people row fixed at the foot: each month's shares summed, in people to one decimal, such as 2.9. Drafts count only under Drafts applied.

## Planned

- **Choosing a month by its heading:** clicking a month's heading moves the grid to it.
- **More tabs:** Work and Demand, after Features.
- **Work:** the [Plan](../../product/domain.md#planning-terms) on the [shared timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines): when each piece of work happens, whether it is staffed, and whether it makes its date.
  - The organization's capacity row, on all staffed work, comes first, then the groups.
  - Group by offers Feature team, the first, Project, Priority, Status, Risk and Release.
  - By feature team, each team ends with its capacity row, and each project's activities and general work sit under a Project work heading.
  - Filters: Committed only, Staffed only, and Late or not staffed.
  - Features in Later are listed under the timeline.
- **Work and People together:** they share the search, filters, Group by, Views and capacity total rows.
  - A bar in Work opens its feature's people in People, and an allocation in People links to its feature in Work.
- **Demand:** the demand forecast ([issue #209](https://github.com/ribbitworks/fathom/issues/209)).
- **Schedule picker on the grid tabs:** after the search, kept in the address and saved views; the first schedule by default, with no lines while there are none.
  - Each cycle's end is a thin upright line labelled with its name.
  - Each release is a line on its Ships on day.
