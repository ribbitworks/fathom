# Features

**Features** lists every planned feature, one row each. A feature is a body of work that one feature team delivers, such as **Offline Sync**.

## What to Know First

- **Schedules and cycles:** a schedule is a repeating set of cycles of a set length, such as **Platform**'s quarters. Its releases ship the features planned in its cycles. You set them up on [Releases](releases.md).
- **Target cycle:** the cycle a feature is planned to ship in. **Later** holds the features that don't target a cycle yet.
- **Start cycle:** the cycle work on a feature starts in. Left empty, it's the **Target cycle**, shown in grey italics.
- **Feature team:** a group that works on features together, whoever its members report to.
- **Drafts:** every change you make here is a draft. Nobody else sees it until you submit it from **Private** in the top bar. A hollow violet dot marks a change only you see.
- **Approval:** a draft goes live once someone whose role approves features and releases approves it on the **Drafts** page.

See [Drafts](drafts.md) for more.

## Main Tasks

### Add a Feature

1. Select **New feature**.
1. Type the feature's **Name**.
1. Fill in anything else you know.
1. Select **Add**.

To add one quickly, type its name in the empty row at the end of the table, and press Enter. Press Tab to go on to the next column your role can fill in, skipping those it can't. To add several, paste their names into the empty row, one to a line. If Fathom refuses one row, it adds none of them.

You're done when the feature shows in the table with a hollow violet dot.

### Change a Feature

1. Select the cell you want to change.
1. Start typing, or press Enter.
1. Press Enter to keep the change, or Esc to leave the value as it was.

You can also make changes in a feature's details, which open beside the table:

1. Point at the feature's row.
1. Select the details button: the small box at the right of its **Name** cell.
1. Select the value you want to change.

Instead of the details button, you can also right-click the row and select **Show details**.

The details group the values under **Details**, **Customers and commitments**, **Planning** and **Columns**, in the order the table starts with. **Discussion**, the last row under **Details**, opens the feature's [discussion](discussions.md).

You're done when the changed value shows a hollow violet dot.

### Add a Customer, Project or Proposal From a Feature

1. Open the feature's details.
1. Select the pencil beside **Customers**, **Projects** or **Proposals**.
1. Type the new record's name.
1. Select **New customer**, **New project** or **New proposal** with the name, last in the list. When nothing matches what you typed, Enter does the same.
1. In the form that opens under the details, with the name filled in, select **Add**. A new project or proposal already names the feature.

You can start from the feature's cell in the table too: select it, press Enter and type the name. The form then opens beside the table.

**New** shows only if your role can change the plan, not only features.

You're done when the feature names the new record. A new customer has a hollow violet dot before it. A new project or proposal has no dot there, since its own draft is what names the feature.

### Plan When a Feature Ships

Choose a cycle in the feature's **Target cycle**.

**Release** then names the release that covers that cycle. While the table is grouped by cycle, the feature stays under its old heading, so rows don't jump as you work. It moves under the new cycle's heading the next time you change the view, such as a sort or a filter, or open the page again.

You're done when **Target cycle** shows the cycle, with a hollow violet dot.

### Give a Feature to a Team

Only a role that edits feature teams, such as the Feature Lead's or the Engineering Manager's, gives a feature to a team.

Choose a team in the feature's **Feature team**.

You're done when **Feature team** shows the team, with a hollow violet dot.

### Choose a Feature's Colour

A feature is shown in its feature team's colour until it has one of its own. Only a role that edits feature teams chooses it: in **New feature**, under **Feature team**, or later in the details of an approved feature.

1. In the feature's details, select the pencil at the right of **Colour**.
1. Choose a colour, or the colour under **Feature team** to show the team's again.

The colour changes straight away, for everyone, with no draft, and a notification offers **Undo**. One chosen in **New feature** is the feature's once its draft is approved.

You're done when **Colour** names the colour.

### Give an Estimate

An estimate is how much work the feature needs, in a unit such as person-days.

1. Type a number in the feature's **Effort**, in the unit the column shows. In the feature's details, you can choose another unit beside the number.
1. To show another unit, open the **Effort** column's menu, and choose one under **Show in**.

Each unit says what it stands for, such as **Person-days (8 hours)**. The hours come from the [Planning settings](planning-settings.md#marks-and-terms).

You're done when **Effort** shows your estimate, with a hollow violet dot.

### Write a Note

**Notes** holds a note for each feature, with formatting such as bold and lists.

1. Select the feature's cell in the **Notes** column. The note opens in a panel beside the table, or under the feature's details if they're open.
1. If it already says something, select **Editor**.
1. Write the note.
1. Select **Save**.

A note stays open when you reload the page. A link to the page opens it for anyone who can see it. Anything you typed but didn't save is lost when you reload.

If the note opens under the feature's details, select **Maximize**, the button with four corners at its top right, to give it the whole height.

To name a record, type its key, such as #FEATURE-123, or paste a link to it. It shows as the key and the record's name; see [Keys and links](keys-and-links.md#name-a-record-in-a-note).

You're done when the cell shows the start of your note.

See [People](people.md#write-a-note) for more.

### Add a Column

You can add your own columns to Features if your role edits features and sees people, as the Product Manager's does.

1. Select **New column**, at the right of the page's heading.
1. Type the column's **Name**. It can't be the name of another column on the table, including built-in ones such as **Name** and **Key**.
1. Choose its **Type**: **Text**, **Number**, **Date**, **Duration**, **Effort**, **Checkbox**, **Choice from a list**, **Record**, **Web link**, **Note**, **Files**, **Calculated date**, **Calculated duration**, **Calculated team size**, **Calculated end date** or **Lookup**. A **Text** column holds plain text, a **Date** column a day, a **Duration** column a length, such as 2 wk, an **Effort** column an amount of work, such as 2.5 PD, and a **Checkbox** column a tick box, for each feature. See [People](people.md#type-text) for typing text, [People](people.md#type-a-date) for typing a day, [People](people.md#type-a-length) for typing a length, [People](people.md#type-an-amount-of-work) for typing an amount of work, [People](people.md#tick-a-box) for ticking a box, [People](people.md#add-files) for adding files, [People](people.md#work-out-a-date-or-length) for a calculated date or duration, which works out each feature's value from its other columns, [Work Out a Team](features.md#work-out-a-team) for a calculated team size or end date, and [People](people.md#show-a-linked-records-column) for a lookup.
1. If you chose **Duration**, choose its **Unit**: a number typed alone is taken in it while the column shows lengths as typed.
1. If you chose **Choice from a list**, choose a list. Only lists whose class is **General** are offered, since everyone who sees features sees these columns.
1. If the list you need isn't there, choose **New list**, last under **List**, instead. Give the list a name, then type each choice in the row that starts with **+** under **Choices**, pressing Enter after each, or paste several, one to a line. To take one out, select **Remove** in its **⋯** menu. The new list is approved with the column.
1. To let each feature hold more than one of the list's choices, tick **Several choices**.
1. If you chose **Record**, choose its **Table**: **People**, **Features**, **Projects**, **Proposals**, **Customers**, **Milestones**, **Activities**, **Releases**, **Schedules**, **Feature teams** or **Planned hires**. Only the tables your role sees are offered. It starts on **Features**. To let each feature link to more than one record, tick **Several records**.
1. Unless it's a **Checkbox**, **Files**, calculated or lookup column, tick **Required** if every feature must have a value in it. A required column linking to **People** is required only of those whose role sees People.
1. Select **Add column**.

A **Record** column names each linked record. In the feature's details, select a linked name to open it: a feature, project or proposal here, and any other record on its own page, such as a person on People or a customer on Projects.

A column linking to another table, such as **People** or **Customers**, shows only to roles that see that table too. Everyone else doesn't see it, its values or its changes.

Each table can have up to 100 added columns, counting drafts to add one. Once it has 100, **New column** is greyed out, saying why. There is room again once a column's removal is approved, or a draft adding one is discarded.

You're done when the new column shows in the table, with a hollow violet dot until you submit it.

You can fill the new column's cells straight away, before it's approved. Approving a feature with a value in the column approves the column too. Whoever approves features, such as a Product Manager, approves their columns too, with any list made with **New list**.

### Work Out a Team

Two calculated types work out a team from an amount of work, as **Team size** does:

- **Calculated team size:** how many people an **Effort** needs from a **Start** to an **End**, such as from a kick-off to a delivery.
- **Calculated end date:** the day an **Effort** ends for a team of a given size, counting from a **Start**.

Both use the hours a day, the focus and the buffer from **Planning settings**. They're offered on Features, Activities, Projects and Proposals once the table has an **Effort** column, and only if your role sees the planning settings, as the Product Manager's does. Only those roles see these columns.

1. In **New column**, choose **Calculated team size** or **Calculated end date** as its **Type**.
1. Choose **Start**: a cycle such as **Start cycle**, a month such as **Needed by**, a **Date** column, a calculated date or end date, a lookup showing a day, month or cycle, **A fixed date**, which you then type, or **Today**. A cycle or month starts on its first day.
1. For a **Calculated team size**, choose **End**, from the same choices. A cycle or month ends on its last day, so you can choose the same cycle, month or lookup as **Start** to work out a team size within it. A **Date** column, calculated date or end date chosen in **Start** isn't offered.
1. Choose **Effort**: the table's own **Effort** or one of its **Effort** columns.
1. For a **Calculated end date**, choose **Team size**: a **Number** column, a **Calculated team size** column, or **A fixed number**, which you then type under **People**, such as `2.5`.
1. Select **Add column**.

A team size counts whole months when its start and end are both cycles or months, and working days otherwise. A lookup linking to several records takes the earliest start and the latest end among them. An end date counts its start as the first working day.

Point at a value to see how it was worked out, such as *Apr 1, 2027 + Effort with a 10% buffer ÷ (3 × 6.4 h a working day)*. A cell stays empty until the columns it works from have values.

A column can't work out from itself, so the lists leave out any column that already works out from the one you're changing.

You're done when the column shows in the table, with a value on each row whose columns it works from are filled in.

### Count Features

1. Select **Metrics**. The **Metrics** panel opens beside the table.
1. Under **Break down by**, choose the column to count by, such as **Status**.
1. To count by two columns at once, choose the second under **and by**.
1. To add up a **Number** or **Effort** column, choose it under **Measure**, which shows once you've chosen a column to count by. It starts on **Effort**; choose **Nothing** to leave it out.

The counts include every row the table shows, but not a feature drafted to be removed. So a search or a filter changes them. **Needed by** counts by each month, in date order. A **Record** column counts a row for each record linked, then **Empty**. A feature with several projects or proposals adds its effort to each of them, so their totals can add up to more than the **All** row. If the panel opens under a feature's details, select **Maximize** to give it the whole height.

A dot before a count marks a draft that changes it, as on [People](people.md#count-people).

You're done when the panel shows how many features hold each value of the column you chose, with each one's total, average and **None**, the count with no value.

### Group the Table

The table starts as one list. You can put the features under headings instead, such as one for each cycle.

1. Select **Group by**.
1. Choose **Cycle**, **Release**, **Needed by**, **Customers**, **Projects**, **Proposals**, a list such as **Status** or **Priority**, **Feature team**, or **Staffed**.
1. To group each heading's features again, such as each cycle's by status, select **Group by** again, and choose how under **Then by**.

A feature with several customers, projects or proposals shows under each of them. Each of its rows has a grey **+1**, or **+2** and on, after its name; point at it to see the other headings. A change in one row shows in the others, since they're the same feature.

To turn the headings round, select **Group by** again, and choose the second order after the groupings, such as **Latest first** for cycles or months, or **Reverse list order** for a list such as **Status**. **Later**, or the heading for none, such as **No date**, then comes first. The board's rows turn round too.

To show one list again, choose **Clear grouping**, at the end of the menu, or **None** under **Group by**.

The board shows only the first grouping. **Then by** comes back when you switch to the table.

You're done when the rows show under the headings you chose.

### See a Customer's Features

1. Select **Projects** in the sidebar, then the **Customers** tab.
1. Open the customer's **⋯** menu.
1. Select **Show all features**.

**Features** opens with a filter above the table named for the customer, such as **For Bluefin Harbour Authority**. It shows the features that name the customer, and those its projects need or its proposals propose. A filter on a column, such as **Status**, narrows them further. To see every feature again, select the **×** on the customer's filter.

You're done when the table shows the customer's features.

### See Features as a Board

The board starts with months side by side, from a year back to a year ahead at the least. Each feature has a card in the month it's needed by, even a month that has passed.

- A feature needed more than a year back isn't on the board.
- **No date** is the board's last column.
- The month you opened it on is the second column, so the month before it stays in view. This month's heading is underlined in red.

The board, its count, **Metrics** and **Export** all leave out features that are done or cancelled. To see and count them too, open **Views** and choose **Show done and cancelled**.

You can show only one schedule's features by months, or that schedule's cycles instead, with a card for each feature in the cycle it targets, and **Later** last.

1. Choose **Board** beside the **Features** heading.
1. To see only one schedule's features by months, select **Columns**, and choose the schedule under **Months**, such as **Platform**. Choose **All schedules** to see every feature again.
1. To see a schedule's cycles, select **Columns**, and choose the schedule under **A schedule's cycles**. Choose **All schedules** under **Months** to go back.
1. To see other months or cycles, select **‹** or **›**, or one in the row above the board. By months, the row names quarters, such as **Q1 2027**, and **‹** and **›** step a quarter, while by cycles, it names each cycle.
1. To go back to this month or the current cycle, select **Today**. The period in the row above the board that holds the month or cycle you went to is filled in blue.
1. To choose what the cards show, select **Card**, and tick or untick each part.
1. To put the cards in rows, select **Group by**, and choose how, such as **Feature team**. Grouped by **Projects**, a feature two projects need has a card in each project's row.

While **Staffed months** is ticked under **Card**, a card that says **Not staffed** in red is planned or in progress, but nobody is allocated to it yet. Select a card to see the feature's details.

The search, the **Draft** menu and **Metrics** work on the board as they do on the table. So does **Views**: the table and the board share one view, and a saved view keeps the board's columns and what its cards show.

On the board, **Views** doesn't offer the sort, units, or hidden, frozen, moved or widened columns, since the board orders its own cards and has no columns to lay out. They come back when you switch to the table. See [Saved views](saved-views.md).

You're done when the board shows the months or cycles you want.

### See Features on a Timeline

Features has a timeline from **Needed by**, each feature's diamond at the end of its month, and from any **Date** or **Month** column added with **New column**.

1. Open a feature's menu with **⋯** at the end of its row, and select **Add to timeline**.
1. Select **Timeline** beside the **Features** heading.

You're done when the feature shows on the timeline, with a diamond for each date it has. See [A table's timeline](timelines.md).

### Export Features

Exporting saves the table as a file you can open in a spreadsheet.

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. Choose where to save it, if your browser asks.

The file holds what the table shows, and is named after the page, such as **fathom_features_product-manager_drafts-and-live_2027-03-31.csv**. You're done when the file is saved.

See [People](people.md#export-people) for what the file holds.

### Remove a Feature

1. Open the feature's **⋯** menu.
1. Select **Remove feature**.

While a project or proposal names a feature, **Remove feature** is greyed out, with a line under it naming the first of them and counting the rest, such as "P-2017 Depot Operations names this feature." Take the feature off that record first. A record whose removal was rejected still names it: send its draft again or discard it first.

Once people are allocated to a feature, **Remove feature** is greyed out too, since that time was spent. Choose a status that means Cancelled instead.

You're done when the row is struck through. It's removed once the removal is approved. The removal can't be approved while a **Record** column links to the feature.

## Marks and Terms

- **Later** heads the features that target no cycle yet.
- **Not released yet**, after a schedule's name, such as **Platform: Not released yet**, means the feature's cycle isn't in any release.
- **No feature team**, in red in the **Feature team** cell, marks a planned or in-progress feature that has no feature team yet.
- **Needed by** is the month the feature is wanted. Type it as digits, such as `2027-03`, and it shows as Mar 2027. It's a rough wish; **Target cycle** is the commitment.
- **Status** says how far along the feature is. Statuses are named on the **Lists** page, and each one means Possible, Planned, In progress, Done or Cancelled. A new feature starts on the first status that means Possible.
- **Feature team** is changed only if your role edits feature teams, as the Feature Lead's does.
- **Customers**, **Projects** and **Proposals** are changed only if your role edits the plan, as the Product Manager's does. **Projects** and **Proposals** name the projects that need the feature, and the proposals that propose it.
- Changing **Projects** or **Proposals** changes that project or proposal, as a draft. One a draft adds has a dot before it, and one it takes away has the dot and is struck through, in the table and in the feature's details.
- If you take a feature off a proposal, you give the reason on the proposal. See [Projects](projects.md#give-a-reason-for-removing-a-feature-from-a-proposal).
- **Effort** is the work the feature needs, such as 2.5 PD for person-days. Point at it to see the hours.
- **Priority** says how much the feature matters, apart from its status, from **Critical** to **Low**.
- **Size** is the feature's rough size before it's estimated, from **XS** to **XL**.
- **Risk** says how much could go wrong in building it, from **Low** to **High**.
- **Priority**, **Size** and **Risk** are optional. Their choices are kept on the **Lists** page.
- **Release** follows from **Target cycle**, so you can't change it.
- **Start cycle** offers only the cycles of the **Target cycle**'s schedule up to the **Target cycle**, or every schedule's while **Target cycle** is empty. A **Target cycle** before the **Start cycle** is refused with "Target cycle is before the Start cycle", and a pasted **Start cycle** after the target with "Start cycle is after the Target cycle".
- **Team size** is how many people the feature's **Effort** needs, with the buffer, from the start of its **Start cycle** to the end of its **Target cycle**, such as 2.9. Point at it to see what it's worked out from, such as "Apr 2027 to Sep 2027: 6 months at 128 h a month each. Includes a 10% buffer". It's empty without **Effort** or a **Target cycle**.
- Fathom works out **Team size** from the planning settings, so you can't change it. It shows only if your role sees the planning settings.
- **Staffed** says **Yes** when someone is allocated to a planned or in-progress feature, and **No** when nobody is. It's empty for other features.
- Fathom works out **Staffed** from the allocations, so you can't change it. To find features nobody is on, filter **Staffed** to **No**.
