# Projects

**Projects** holds the work delivered to customers, and what goes with it. Each kind of record has its own tab.

## What to Know First

- **Projects:** a project is work delivered to one or more customers. A project with no customers is an internal project.
- **Proposals:** a proposal is work offered or requested that may become a project, such as a bid or a customer's request.
- **Customers:** a customer is whoever a project's work is for. Each can have a short **Description** and **Notes**, which hold formatting, as a feature's do. The **Customers** tab also lists the **Projects** and **Proposals** that name each customer, and its **Features**: those that name it, and those its projects need or its proposals propose. Fathom works these out from the links, so you change them on the project, proposal or feature.
- **Milestones:** the dated points in a project, such as a delivery to the customer.
- **Features:** a project or proposal names the features it needs. Features are planned on the [Features](features.md) page.
- **Activities:** work a project needs that isn't a feature, such as data migration. Activities are planned on the [Activities](activities.md) page.
- **Drafts:** every change you make here is a draft. Nobody else sees it until you submit it from **Private** in the top bar. A hollow violet dot marks a change only you see.
- **Approval:** a draft goes live once someone whose role approves the plan approves it on the **Drafts** page.

See [Drafts](drafts.md) for more.

## Main Tasks

### Add a Project, Proposal, Customer or Milestone

1. Select the **Projects**, **Proposals**, **Customers** or **Milestones** tab.
1. Select **New project**, **New proposal**, **New customer** or **New milestone**.
1. Fill in the form.
1. Select **Add**.

To add one quickly, type in the empty row at the end of the table. Press Tab to go on to the next column your role can fill in, skipping those it can't. To add several, paste them into the empty row, one to a line. If Fathom refuses one row, it adds none of them.

You're done when the new row shows with a hollow violet dot.

### Add a Customer While Choosing a Record's Customers

1. Open a project's or proposal's details.
1. Select the pencil beside **Customers**.
1. Type the new customer's name.
1. Select **New customer** with the name, last in the list. When no customer matches what you typed, Enter does the same.
1. In the **New customer** form that opens under the details, with the name filled in, select **Add**.

You can start from the record's **Customers** cell in the table too: select it, press Enter and type the name. The form then opens beside the table.

Fathom adds the customer and links it to the record, each as a draft of its own. You're done when the record's **Customers** names the new customer with a hollow violet dot.

### See a Record's Details

1. Point at the record's row.
1. Select the details button: the small box at the right of its **Name** cell.

You can also right-click the row and select **Show details**. The details open beside the table.

Each customer, proposal, feature and milestone named there is a link to its own details.

A customer's details show its **Name**, **Description**, **Notes** and **Discussion** under **Details**. See [Discussions](discussions.md). Select **Show more** under a long note to read all of it in a panel of its own. Under **Commitments** are the **Projects** and **Proposals** that name the customer, and its **Features**, each a link to its own details.

The record's key is under its name, small and grey. Select it to copy a link to the record, or the key itself. See [Keys and links](keys-and-links.md) for more.

You're done when the record's details are open beside the table.

### Change a Record

1. Select a cell and start typing, or select a value in the details.
1. Press Enter to keep the change, or Esc to leave the value as it was.

You're done when the changed value shows a hollow violet dot.

### Add a Column

You can add your own columns to **Projects**, **Proposals**, **Customers** and **Milestones** if your role edits the plan and sees people, such as the Product Manager's or the Project Manager's. Everyone who sees the plan sees them.

1. Select the tab whose table needs the column.
1. Select **New column**, at the right of the page's heading.
1. Type the column's **Name**. It can't be the name of another column on the table, including built-in ones such as **Name** and **Key**.
1. Choose its **Type**: **Text**, **Number**, **Date**, **Duration**, **Effort**, **Checkbox**, **Choice from a list**, **Web link**, **Note**, **Files**, **Calculated date**, **Calculated duration**, **Calculated team size** or **Calculated end date**. The calculated types work out each record's value from its other columns. A team size or end date is offered only on **Proposals**, which has an **Effort** of its own, and on **Projects** once its table has an **Effort** column, and only if your role sees the planning settings. See [People](people.md#add-files) for adding files.
1. If you chose **Duration**, choose its **Unit**: a number typed alone is taken in it while the column shows lengths as typed.
1. If you chose **Choice from a list**, choose a list. Only lists whose class is **General** are offered, since everyone who sees the plan sees these columns.
1. If the list you need isn't there, choose **New list**, last under **List**, instead.
1. Type the new list's name.
1. Type each choice in the row that starts with **+** under **Choices**, pressing Enter after each, or paste several, one to a line. The new list is approved with the column.
1. To let each record hold more than one of the list's choices, tick **Several choices**.
1. Unless it's a **Checkbox**, **Files** or calculated column, tick **Required** if every record must have a value in it.
1. Select **Add column**.

See People for how to [type text](people.md#type-text), [a date](people.md#type-a-date), [a length](people.md#type-a-length) or [an amount of work](people.md#type-an-amount-of-work), [tick a box](people.md#tick-a-box), and [work out a date or length](people.md#work-out-a-date-or-length). See Features to [work out a team](features.md#work-out-a-team).

You can fill the new column's cells straight away, before it's approved. A project's, proposal's or customer's details show its added columns under **Columns**. Approving a record with a value in the column approves the column too. Whoever approves the plan approves these columns, with any list made with **New list**.

To change or remove a column later, select its heading, then **Edit column…**. The same menu has **Copy link**, which copies a link that opens the column on its tab.

Each table can have up to 100 added columns, counting drafts to add one. Once it has 100, **New column** is greyed out, saying why. There is room again once a column's removal is approved, or a draft adding one is discarded.

You're done when the new column shows in the table, with a hollow violet dot until you submit it.

### Choose the Features a Project Needs

1. Select the project's **Features** cell, and press Enter.
1. Pick each feature the project needs. The list stays open after each one.
1. Press Enter again to finish.

Esc closes the list and drops the features you picked.

You choose a proposal's features the same way, or with **Choose features** under **Features** in its details. The **Features** page shows the same links, in its **Projects** and **Proposals** columns.

You're done when the cell lists the features, with a hollow violet dot.

### Add a New Feature to a Proposal

1. Open the proposal's details.
1. Select **New feature** under **Features**.
1. In the **New feature** form that opens under the details, type the feature's name, and anything else you know.
1. Select **Add**.

The feature starts in the first status that means Possible, as every new feature does. Fathom adds it and links it to the proposal, each as a draft of its own, and the two are approved together: an approver of the plan who may not approve features sees that another approver is needed.

You can start from the proposal's **Features** cell in the table too: select it, press Enter and select **New feature**. The form then opens beside the table.

You're done when the proposal's **Features** names the new feature with a hollow violet dot.

To see a proposal's features on the **Features** page, select **Features**, the row's name, in its details.

### Give a Reason for Removing a Feature From a Proposal

When you take a feature off a proposal, here or on **Features**, it happens straight away, as a draft. You can say why while the removal is still a draft.

1. Open the proposal's details.
1. Under **Scope history**, select the removal's row.
1. Type the reason.
1. Press Enter.

To leave no reason, empty the box before you press Enter. Esc leaves the reason as it was.

You're done when the reason shows on the removal's row.

### Give a Proposal an Effort of Its Own

A proposal's **Effort** is its features' total, in grey italics, until someone whose role edits the plan types one. Point at the total to see each feature's effort; in the details it reads, for example, "Features: 2,000 hours". Features with no effort aren't counted, and with none to count, **Effort** is empty.

1. Open the proposal's details and select **Effort**.
1. Type the effort, in the unit chosen beside it.
1. Press Enter.

The features' total shows in grey under your value, such as "Features: 222.5 person-days". Point at it to see each feature's effort. To go back to the total, select **Effort**, select **×** in the field and press Enter.

You're done when **Effort** shows your value without italics, with a hollow violet dot.

### See How a Project's or Proposal's Scope Changed

Open its details. **Scope history**, at the end, lists each feature added or removed, newest first.

Each row has the day the change was drafted, and the reason for a removal, if there is one. A change still waiting for approval has a yellow dot before it.

You're done when you see the change you were looking for.

### Add a Milestone to a Project

1. Open the project's details.
1. Select **Add milestone**.
1. Type the milestone's **Name**.
1. Type its **Due** date.
1. If the customer receives something then, tick **Customer delivery**.
1. Fill in any columns added to **Milestones**, under **Columns**. A **Note** column isn't there: fill it in on the **Milestones** tab. If one is required, add the milestone on that tab instead.
1. Select **Add milestone**.

You're done when the milestone shows in the project's details.

To change a milestone there, select **Edit…** in its **⋯** menu. To remove it, select **Remove milestone** in the same menu.

A milestone's files are in its details, as any record's are; see [People](people.md#add-files). They're in **New milestone** and **Edit…** too, saved with **Save**, where selecting a file's name, an image's or a PDF's included, downloads it. On the **Milestones** tab, pressing Enter on a milestone's cell in a **Files** column, or selecting its pencil, opens its details at its files, and a screenshot pasted into the cell is saved at once.

You can also type a new milestone in the empty row at the end of the **Milestones** tab. If its project isn't there yet, type the project's name in the row's **Project** list and select **New project** with the name. Add the project in the form that opens, and the row's **Project** then names it.

### Go From a Project to Its Milestones, Features or Activities

- To see a project's milestones, select **Show on Milestones** in the project's **⋯** menu, or **Show milestones** beside the **Milestones** heading in its details. **Milestones** opens, showing only that project's.
- To see the features a project or proposal names, select **Show on Features** in its **⋯** menu. **Features** opens, showing only those features.
- To see every feature a customer gets or asks for, select **Show all features** in the customer's **⋯** menu. **Features** opens with a filter named for the customer, such as **For Bluefin Harbour Authority**. See [Features](features.md#see-a-customers-features) for more.
- To see a project's activities, select **Show on Activities** in the project's **⋯** menu, or select **Activities**, the row's name, in its details. **Activities** opens, showing only that project's.
- To open one of a project's milestones, select its name under **Milestones** in the project's details. Its details open on **Milestones**.
- To open one of a project's activities, select its name under **Activities** in the project's details. Its details open on **Activities**. An activity a draft adds or takes away is marked with the draft's dot, as a milestone is.
- To add an activity to a project, select **Add activity** in the project's details. **New activity** opens under the details, with the project chosen. Once you select **Add**, the details list it.
- To go from a milestone to its project, select **Show project** in the milestone's **⋯** menu. The project's details open.

You're done when the page shows what you chose.

### Count a Tab's Records

1. Select **Metrics**. The **Metrics** panel opens beside the table.
1. Under **Break down by**, choose the column to count by.
1. To count by two columns at once, choose the second under **and by**.

The counts include every row the table shows, but not a record drafted to be removed. So a search or a filter changes them. **First milestone**, **Last milestone**, **Next delivery** and a milestone's **Due** count by month, earliest first, then **No date**. A dot before a count marks a draft that changes it, as on [People](people.md#count-people). You're done when the panel shows how many records hold each value of the column you chose.

See [Features](features.md#count-features) for more.

### See Projects or Milestones on a Timeline

1. Select the **Projects** or **Milestones** tab.
1. Open a row's **⋯** menu.
1. Select **Add to timeline**.
1. Select **Timeline** beside the **Projects** heading.

You're done when the row shows on the timeline, spanning its dates. See [A table's timeline](timelines.md).

### Export a Tab

Exporting saves the tab's table as a file you can open in a spreadsheet.

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. Choose where to save it, if your browser asks.

The file holds what the tab shows, and is named after the tab, such as **fathom_projects_project-manager_drafts-and-live_2027-03-31.csv** for the **Projects** tab. You're done when the file is saved.

See [People](people.md#export-people) for what the file holds.

### Remove a Record

1. Open the record's **⋯** menu.
1. Select **Remove** and the record's kind, such as **Remove project**.

The row is struck through until the removal is approved. A project takes its milestones with it.

While another record names one, its **Remove** is greyed out, with a line under it naming the first of them and counting the rest, such as "P-2001 Crane Control and 2 others name this customer.":

- **A customer:** while a project, proposal or feature names it.
- **A proposal:** while a project names it.
- **A project:** while an activity names it, or while it has a milestone whose removal was rejected.

Take the record off what names it first. A record whose removal was rejected still names it: send its draft again or discard it first.

You're done when the row is struck through.

## Marks and Terms

- **Project ID** and **Proposal ID** show dimmed before the name wherever a project or proposal is named, so you can tell apart records with similar names.
- **First milestone**, **Last milestone** and **Next delivery** are a project's dates, and they come from its milestones. **Next delivery** is the next milestone marked **Customer delivery**.
- **Status** is a proposal's status, such as Open, Won, Lost or Withdrawn. Any status can follow any other.
- **Owner** names the person who owns the project or proposal.
- **An internal project** has no customers. Nothing marks it.

## Where Changes Go

A change to the features a project needs is a draft of the project.
