# Capacity

**Capacity** is about who works where and how much feature work people can deliver. It has two tabs, beside the heading, each named for its rows:

- **People** shows what each person and planned hire works on, month by month, and how much of their month it takes.
- **Features** shows who works on each feature and activity, month by month, and whether it has the people it needs.

If your role sees the planning settings, a **Planning settings** link at the right of the heading opens them. See [Planning settings](planning-settings.md).

## What to Know First

- **Feature teams:** a feature team is a group that works on features together, whoever its members report to. Someone is on a team in each month they're allocated to one of its features or activities.
- **Allocations:** an allocation is the share of someone's month planned for one feature, or one activity of a project or release, such as 50%. An activity is work that isn't a feature, such as data migration.
- **Planned hires:** a planned hire is a job you plan to fill. It has a row like a person's, so the work planned for it shows too.
- **Person-months:** a person-month is one person's work for a month. The planning settings decide how many hours and days that is.
- **Team size:** how many people a feature's or activity's effort needs from its first month to its last, as **Features** and **Activities** show it. It shows only if your role sees the planning settings.
- **Who sees the page:** both tabs need the same permissions. If your role lacks them, you don't have the page. See [Pages](pages.md) for the permissions. If your role doesn't see people's start and end dates, you see only the people working today, and a planned hire someone has filled stays as the hire until they start.
- **Drafts:** a change to someone's allocations is a draft. Nobody else sees it until you submit it from **Private** in the top bar, and it takes effect once it's approved.

See [Drafts](drafts.md) for more.

## Main Tasks

### Choose a Tab

Select **People** or **Features** beside the heading. The page opens on the tab you used last.

You're done when the tab you chose is underlined.

### Move Through the Months

**People** and **Features** have the same months: a column for each month, with a row for each person and planned hire on **People**, and for each feature and activity on **Features**. It holds whole quarters, from the quarter a year back to the quarter eleven months ahead. It opens with the current month second, after last month, and the current month's heading is underlined in red.

- To scroll to a quarter, select it in the strip above the table. To move a quarter at a time, use **‹** and **›**.
- The quarters in view are tinted, and the current one is underlined. The quarter you chose stays filled blue until you scroll somewhere else.
- From the keyboard, press Tab to reach the strip's quarters, and the arrow keys to move between them. Press Enter or Space to choose the quarter you're on.
- To go back to the current month, select **Today**, at the end of the strip.

The count after **Views** is for one month: the one you moved to, second in view, whose heading is filled blue.

- **On People:** such as **Apr 2027: 137 people, 10 planned hires**. It counts the people working that month and the planned hires expected by then, and changes as you scroll.
- **On Features:** such as **Apr 2027: 21 features, 10 activities**. It counts every row, whenever its work starts or ends.

While a filter, a search or a month's own filter narrows the rows, the count says how many are shown, such as **Apr 2027: 6 of 137 people**, leaving out planned hires when none are shown. The rows stay the same as you scroll, so someone who has left by the month counted stays listed but isn't counted. Someone listed under two groups is counted once.

You're done when the month you want is second in view.

### Group the Rows

The table starts as one list. To put the rows under headings:

1. Select **Group by**.
1. On **People**, choose **Manager**, **Feature team** or **Allocated to**. On **Features**, choose **Feature team**, **Project** or **Release**.

To turn the headings round, select **Group by** again, and choose **Z to A**. The heading for none, such as **No manager**, then comes first.

To show one list again, choose **Clear grouping**, at the end of the menu, or **None** under **Group by**.

On **People**, grouped by **Manager**, someone who changed manager has a row under each one, holding only the months they reported to them. Grouped by **Feature team**, someone has a row under each team they're on, and one under **No feature team** for any months they're on none. Each group ends with a total row.

On **Features**, grouped by **Project**, a feature sits under each project needing it, and an activity under its project. Grouped by **Release**, a feature sits under the release of the cycle it targets, and an activity under its release. Work with neither comes last, under **No project** or **No release**. **Project** is offered to roles that see projects, and **Release** to roles that see features.

Grouped by **Allocated to**, each feature or activity is a heading, an activity's naming its project or release, and someone has a row under each one they're allocated to, showing it alone; those allocated to nothing come last, under **Not allocated**. The heading reads its hours:

- **Effort:** its estimate.
- **Allocated:** the hours its allocations give it, after focus, over the work's months: a feature's run from its **Start cycle**, or its **Target cycle** without one, to the end of its **Target cycle**; an activity's from its **Start** to its **Needed by**, else its project's last milestone or its release's last cycle. An activity with no **Start** counts each allocation from its own first month. For work with no end, a feature with no **Target cycle** included, each allocation counts through this month. Point at its hours to see the months.
- **Remaining:** Effort with the buffer the planning settings add, less Allocated. Past what it needs, it reads in red with a minus sign, such as **−6 h**. It reads **None** for done or cancelled work. While the planning settings add a buffer, pointing at **Remaining** names it, such as "Includes a 10% buffer".

Work with a **Team size**, as on **Features** and **Activities**, then reads:

- **Team size:** the people its effort needs over the work's months.
- **Allocated** in people: the hours allocated over the work's months as people, such as **Allocated 2.5 people**. Point at it to see the sum, such as "1,920 h ÷ (6 months × 128 h)".
- **Short** or **Over**, in red, with how far the people allocated fall short of the team size or go over it, such as **Short −0.4**. Nothing shows when they match, or for done or cancelled work.

Work with no estimate reads **Allocated** alone.

**Allocated to** is offered to roles that see the planning settings, since the hours follow from them.

Each group ends with an **Allocated** row, the hours it's given each month. A row for one feature or activity holds part of someone's month, so it marks no **Over** or **Under**; the **Over** and **Under** choices still keep someone's rows by their whole month.

**Manager** is offered only to roles that see Confidential data, since a later month's manager can be a reorganization not yet announced.

On **Features**, grouped by **Feature team**, each feature and activity is under its team, and work with no team comes last, under **No feature team**. Each team's heading names its lead and how many people are on its work this month. Each group ends with a **Total, people** row.

You're done when the rows show under the headings you chose.

### Find People

On **People**:

- To find people by name, type in the search box. You can also type a team's, a feature's or an activity's name, such as `Payments core`, `Checkout` or `Data migration`, to find everyone on it in any month.
- To filter one month by feature or activity, open that month's column menu, select **Filter…**, and pick them.
- To see only who is over or under, select **Views**, then **Over** or **Under**. They keep the rows **Over**, or **Under** or **Not allocated**, in the current month or any later month in the table.
- To see only who has work allocated outside their employment, select **Views**, then **Warnings**.
- To see who is either over or under, choose both. To turn one off, select it again.
- To see only who is allocated to some features or activities in any month, select **Allocations**, the button after the search box, and pick them. To see who has none in any month, pick **Not allocated** there.

With features or activities picked, the months you scroll to don't change the rows. To clear what you picked, select the **×** on its pill.

You're done when the table shows the people you're looking for.

### Find a Feature's People

On **Features**:

- To find a feature or activity, type its name in the search box, **Search features and activities**.
- To see only the work some people are allocated to in any month, select **People**, the button after the search box, and pick them. The pill names them, such as **Allocated: Casey Fictional**.
- To see the work nobody is allocated to in any month, pick **Nobody allocated** there.

To clear what you picked, select the **×** on its pill.

You're done when the table shows the work you're looking for.

### See Whether Work Is Short of People

1. Select **Features** beside the heading.
1. Find the feature or activity's row.
1. Read the month's cell: each person or planned hire allocated that month, with their share, such as **Casey Fictional 50%**.
1. Read the cell's last line, in red: **Short** or **Over**, with how far in people, such as **Short −0.4**. Point at it to see the team size and the people allocated, such as "Team size 2.1, 2.0 allocated".

A cell with no last line has the people its team size needs, or the work is done or cancelled, or has no team size. Short and Over show only if your role sees the planning settings.

You're done when you know who is on the work and whether it's short.

### Keep a View of the Table

To come back to a tab as you've set it up, with its grouping and search, save it as a view. Each of **People** and **Features** has views of its own.

1. Set up the table the way you want it.
1. Select **Views**, after **Group by**.
1. Select **Save view…**.
1. Type the view's **Name**.
1. To have it open on the month the count is for, tick **Keep this month**.
1. Select **Save view**.

See [Saved views](saved-views.md#save-a-view).

You're done when the **Views** button shows the view's name.

### Export the Grid

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. If Fathom asks first, select **Export**. It asks when the months hold Personal or Confidential data: people's start and end dates, and the hiring plan when planned hires are in the file.
1. Choose where to save it, if your browser asks.

The file has a row per row of the grid, and a column per month.

- **People:** a month names what the person is allocated to with its share, such as Checkout 50%, and starts with Not employed in a month outside their employment.
- **Features:** a month names each person allocated with their share, such as Casey Fictional 50%, and starts with Not started in a month before the work's first, or Ended in one after its last.

You're done when the file is saved. See [People](people.md#export-people) for the rest of what a file holds.

### Put Someone on a Feature Team

You put someone on a team by allocating them to one of its features or activities, on **People**. Once the allocation is approved, they show in that work's row on **Features**, and under the team on **People** grouped by **Feature team**, for each month the allocation holds. To take them off, end the allocation.

If your role allocates people, you can change a work's month in its cell. See [Change a Month's Allocations](capacity.md#change-a-months-allocations).

You're done when the person shows in the work's cells on **Features**.

### Change a Month's Allocations

If your role allocates people, such as an Engineering Manager or Director, you can change a month in its cell, on **People** or **Features**:

1. Double-click a month's cell, from the current month on, or select it and press Enter. The month's lines open over the cell, each with its share, with an empty line last, reading **Add work** on **People** and **Add person** on **Features**.
1. To change a share, use the arrow keys to reach a line and type its first digits: **5** for 50%, **2** for 25%, **1** for 10%, or **1**, **0**, **0** for 100%.
1. To end a line from that month, press Delete on it. Press Delete again to keep it.
1. To add a line, type in the empty line. On **People** it finds features and activities by their name or team; on **Features** it finds people and planned hires by name, each shown with their month, such as **50% allocated in Jan 2027**. Press Enter or Tab to add it at 100%, then type its share to change it.
1. Press Enter to save and move down, or Tab to save and move across. Press Esc to cancel.

Each change holds from that month on, as your draft. Past months can't be changed in their cells. To correct one, use the allocation's details. For a change that ends in a later month, use **New allocation** or **Change**.

You're done when the month and the ones after it show the change, with a dot for your draft.

### Take People Off Work That Has Shipped

People can still be allocated to a feature or activity after its last month. Those months are shaded. If your role allocates people, take them off on **Features**:

1. Find the work's row, and select its first shaded month with people in it, from the current month on.
1. Press Enter, or double-click the cell. The people still on the work are listed.
1. Press Delete on each person to take off. Use the Down arrow to reach the next one.
1. Press Enter to save.

Each person is off the work from that month on, as your draft.

You're done when each person you took off is struck through, with a dot for your draft.

### Take Work Off Someone Outside Their Employment

Someone can still have work after they leave, marked **Left**, or before they start, marked **Not started**. If your role allocates people, take it off on **People**:

1. Select **Views**, then **Warnings**, to see only the rows with such work.
1. Select the first shaded month with a marked line, from the current month on.
1. Press Enter, or double-click the cell. The work still there is listed.
1. Press Delete on each line to take off. Use the Down arrow to reach the next one.
1. Press Enter to save.

The work is off from that month on, as your draft. If you take work off before someone starts, add it again in their first month if they're still to do it. You can't add work or change a share in these months, and a shaded month with no work doesn't open.

On **Features**, a person's line in a month they aren't employed can only be ended in the same way. When you reach it, the empty line says why, such as "Not employed this month". You can still change the month's other lines.

You're done when each line you took off is struck through, with a dot for your draft.

### Allocate Someone

If your role allocates people:

1. In **People**, select the row's **⋯**, then **New allocation**.
1. The form opens beside the table, with the person filled in.
1. Under **Work**, choose a feature or an activity. Features come first, then activities, each with its feature team under it, and an activity's release or project first.
1. Under **Percentage**, choose the share of each month it takes. It starts at **100%**.
1. **From** starts on the current month, or the month a planned hire is expected. Type another month to change it, such as `2027-03`.
1. Under **To (optional)**, type the last month, or leave it empty for no end.
1. Select **Add**.

A month before someone starts, or after they leave, is refused under **From** or **To**, with the month they start or leave. Work they already have at that percentage over those months is refused under **Work**, such as "Already allocated to Checkout at 50% from Mar 2027"; change it from its details instead.

You're done when the work shows in the row's months, with a dot for your draft.

### Change or End an Allocation

If your role allocates people:

1. In **People**, select the feature or activity's name in a month's cell, or select the row's **⋯**, then **Show details of** it. Its details open beside the table, with each run of months and its percentage under **Months**.
1. To change it, select **Change**. The form starts from the current month, on the run in force then. Choose another **Percentage**, or type other months under **From** and **To (optional)**, then select **Save**. The months before and after the ones you give keep their percentage.
1. To end it, select **End**, type the last month it holds under **Last month**, then select **End**. To take the work off altogether, type the month before its first one.

You're done when the row's months show the change, with a dot for your draft.

### Approve or Reject Allocations

If your role approves allocations, such as the Engineering Director:

1. In **People**, select a row's **⋯**, then **Approve draft…** or **Reject draft…**. With one allocation drafted, the item names its work, such as **Approve Checkout's draft…**; with several, it decides them all.
1. If your role allocates people too, you can decide one allocation alone: open its details from its line, select the **⋯** at their top, then **Approve draft…** or **Reject draft…**.
1. To approve every allocation draft shown, open the **Draft** menu, then **Approve** and the number of drafts.
1. In the dialog, select **Approve**, or give your reason and select **Reject**.

You're done when the draft's dot goes. A rejected draft goes back to whoever made it, who sees a red dot in a ring.

You can also decide allocation drafts on the [Drafts page](drafts-page.md), where each is named by its person and work.

### Change a Team's Name or Lead

Use the team's panel on the **Org chart**, under **Feature teams**. See [Org chart](org-chart.md#change-a-feature-team).

### Take Back a Change

To take back a change to an allocation, discard its draft on the [Drafts page](drafts-page.md).

You're done when the cell shows its value from before the change.

## Marks and Terms

### In People

- **A line in a cell** names a feature or an activity, after a small square in its own colour, or else its feature team's, and the share of the month it takes, such as **50%**. Point at the name to see all of it, with an activity's project or release, such as **General (Crane Control)**.
- **Over**, in red, ends a month whose allocations add up to more than 100%, with how much more at the right, such as **+25%**. **Under**, in red, ends one under 100%, with how much less, such as **−90%**.
- **Not allocated**, in red, ends a month with nothing allocated. A month at exactly 100% has no last line.
- **Over**, **Under** and **Not allocated** show from the current month on, and features and activities whose status means Possible don't count. A line for such work has **Possible** in a grey box after its name. Point at **Over** or **Under** to see the month's total.
- **An earlier month** has no last line, though the totals still count everyone who could be allocated then, a planned hire from the month it was expected included. A cell with nothing allocated is blank, and counts as **0 of 1**.
- **Shaded months** come before someone started or after they left. Point at one, or move to it, to see why, or, for a past month if your role allocates people, "Past months can't be changed". If your role allocates people, you can take off work still in one. See [Take Work Off Someone Outside Their Employment](capacity.md#take-work-off-someone-outside-their-employment).
- **Left** or **Not started**, in a red box after a line's name, marks work allocated in a shaded month outside someone's employment: **Left** after their last month, **Not started** before their first, or a planned hire's expected month. The line is greyed and doesn't count in the totals, so the month never shows **Over**. Point at the box to see the month, such as **Left: last month Jan 2027**.
- **Warnings**, at the foot of the **Views** menu with **Over** and **Under**, keeps only the rows with such a line.
- **Planned hires** have rows of their own, under their manager, and under each feature team they're on or under **No feature team**. A group's heading counts people and planned hires apart, such as **2 people, 1 planned hire**. One with no name shows its position and ID in grey, such as **SDET, TBD-5**. Months before one is expected are shaded.
- **Total, person-months**, in bold, ends each group, and **Organization, person-months** stays at the foot of the table. Grouped by **Allocated to**, **Allocated, all work** stays at the foot instead, in hours.
- **A total**, such as **7.5 of 9**, is the person-months allocated that month, out of those available. The share is under it.
- Point at a total to see it in words. Totals count only the rows shown.
- **Someone on a feature team with nothing allocated** reads **Not allocated**, and counts as **0 of 1** in the totals. Being on a team doesn't allocate anyone to its features.
- **A green dot inside a line**, in the light green Live row under a drafted row, marks a feature or activity the draft takes off or changes. With **Live only** chosen in the **Draft** menu, it marks each one a waiting draft would change.
- **A dot before a feature's or activity's name** marks a draft renaming it, red for whoever made it once the rename is rejected. With **Drafts applied** chosen in the **Draft** menu, a rejected rename shows the name as it is. With **Live only**, every feature and activity shows its name as it is. A person's name in their row, and a manager's or feature team's in its heading, are marked the same way.
- **No manager**, when grouped by **Manager**, heads the people who report to nobody today.
- **People** is read only, except for roles that allocate people. They can't change months before the current one: point at one to see "Past months can't be changed".

### In Features

- **A line in a cell** names a person or planned hire allocated to the work that month, with their share, such as **Casey Fictional 50%**. A dot before the name marks a draft of the allocation, or one renaming the person.
- **Short** or **Over**, in red, is a month's last line when its people don't match the work's team size. It says how far, in people, such as **Short −0.4** or **Over +0.5**. It shows only from the work's first month to its last. The month's people are its shares added up, so 50% and 25% make 0.8. Point at it to see both, such as "Team size 2.1, 2.0 allocated". Done and cancelled work has none.
- **Shaded months** come before the work's first month or after its last. Point at one to see which, such as "Ended: last month Dec 2026", or, for a past month if your role allocates people, "Past months can't be changed". Their people still show, but nothing is compared. If your role allocates people, you can still change who is on the work, from the current month on. See [Take People Off Work That Has Shipped](capacity.md#take-people-off-work-that-has-shipped).
- **A team's heading**, when grouped by **Feature team**, shows the team's colour, its name and how many features and activities it has, such as **3 features, 1 activity**, then its lead and the people on all its work this month, even work a search hides, such as **Lead Avery Fictional · 5 people**.
- **A dot in a team's heading** marks a draft changing the team's name or its lead. With **Live only** chosen in the **Draft** menu, the heading shows the name and lead as they are now.
- **No feature team** heads the work with no team.
- **Total, people**, in bold, ends each group, and **All work, people** stays at the foot of the table: each month's shares added up, in people, such as **2.9**.
- Team sizes, shading, **Short** and **Over** show only if your role sees the planning settings.
- **Features** is read only, except for roles that allocate people, who change a month in its cell as on **People**. Decide allocation drafts on **People** or the [Drafts page](drafts-page.md).

## Where Changes Go

Each allocation you add, change or end is a draft of its own, approved by a role that approves allocations. See [Drafts](drafts.md).

Every change is recorded in the change history.
