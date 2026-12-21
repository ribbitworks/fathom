# Saved views

A view is how you've set up a table. You can save a view under a name, and apply it again later. A view keeps the table's:

- Search, filters, sort and metrics
- **Group by**, with its **Then by** and the order of its headings
- Choice in the **Draft** menu
- Columns' order, hidden columns, widths, frozen columns, and units and decimal places
- Rows on its [timeline](timelines.md), for a table with dates, cycles or releases

On some pages, a view keeps more:

- On **People**, it also keeps whether **Show departed** is on.
- On **Releases**, it also keeps whether **Show shipped**, **Show past cycles**, **Show later cycles** or **Show retired** is on.
- On **Capacity**'s **People**, it also keeps whether **Over**, **Under** or **Warnings** is on.
- On **Lists**, it also keeps whether **Show retired** is on.
- On **Drafts**, it also keeps its tab.
- On **People** and the **Org chart**, it can keep the date shown, and on **Capacity**, the month. See [Keep a View's Day](saved-views.md#keep-a-views-day).
- On **Features**, it also keeps the board's columns, what its cards show, and whether **Show done and cancelled** is on. The table and the board share one view. Switching between them doesn't change it.

On the board on **Features**, the **Views** menu leaves out the sort, the units, and the columns' order, hidden columns, widths and frozen columns. They stay in the view and show again on the table.

You can save views on the **People**, **Features**, **Activities**, **Projects**, **Releases**, **Lists**, **Org chart**, **Capacity**, **Accounts**, **Roles**, **Data classes** and **Drafts** pages. Each tab of **Projects** and of **Releases** has views of its own, and so do **Capacity**'s **People** and **Features**.

Each of your [private pages](private-pages.md) has views of its own too. Only you see them, and they can't be shared.

On the **Org chart**, a view keeps how the chart is drawn instead. See [Org chart](org-chart.md#save-a-view-of-the-chart).

You save and apply views from the **Views** menu, among the buttons after the search box, above the table or the **Org chart**.

The **Views** menu shows once there's a view to save or apply, a hidden column to show, or a choice such as **Show departed** on **People**, **Show shipped** on **Releases**, **Show retired** on **Lists** or **Over** on **Capacity**'s **People**. On **Capacity**, and on **People** and the **Org chart** for roles that see other dates, it shows from the start, so a view can keep just its day.

Ticking a choice, such as **Show departed**, leaves the menu open. Press Esc to close it.

## What to Know First

- **Personal views:** a view you save is yours alone, unless you share it. Your own views are under **My views**.
- **Shared views:** a shared view is seen by everyone who can open the page. They're under **Shared views**.
  - Someone who can't see a column the view uses doesn't see the view.
  - On **Capacity**, a view grouped by **Manager** is seen only by roles that see Confidential data.
- **Where a page opens:** when you open a page from the left-hand menu, it shows the view you last left it on, in any browser you sign in to. That includes its tab, the view you applied, and whether it shows the table, the timeline, or on **Features** the board. It opens with no details open, on the date or month you left it on.
- **Links to a view:** a link that shows a view opens that view instead, and the page then keeps it. To have the page open on the table's own view again, on today's date, select **Clear view**.
- **Who can share:** you can share a view you saved yourself on a table whose records your role changes, such as **Features** if it edits features, or **People** and the **Org chart** if it edits people.
  - On a page with tabs, each tab is its own table: on **Capacity**, sharing **People** takes changing allocations, and **Features** changing feature teams.
  - To share on **Lists** or **Drafts**, your role must change configuration; on **Accounts** or **Roles**, it must manage accounts; on **Data classes**, it must classify data.
  - Only a view's maker, or a role that can share views on the page, can change, rename or delete a shared view.

## Main Tasks

### Save a View

1. Set up the table the way you want it.
1. Select **Views**.
1. Select **Save view…**. While a view is applied, it reads **Save as new view…**, and the view applied stays as it was.
1. Type the view's **Name**.
1. Check what the view keeps, under **Includes**.
1. To share it, tick **Share**.
1. Select **Save view**.

You're done when the **Views** button shows the view's name.

### Apply a View

1. Select **Views**.
1. Select the view's name.

A view that keeps a day opens on that day, and one that keeps none opens on today's date.

You're done when the **Views** button shows the view's name, with a tick beside it in the menu.

### Keep a View's Day

On **People** and the **Org chart**, a view can keep the date shown, such as the day a reorganization starts. On **Capacity**, it can keep the month the count is for. On **People** and the **Org chart**, only roles that see other dates have it.

1. Choose the date, or on **Capacity**, move to the month.
1. Select **Views**.
1. Select **Save view…**.
1. Type the view's **Name**.
1. Tick **Keep this day**, or on **Capacity**, **Keep this month**. It starts ticked when the view sets nothing else, and the day shows under **Includes** while it's ticked.
1. Select **Save view**.

You're done when the **Views** menu shows the date beside the view's name.

- **Updating it:** moving to another date or month is a change to the view, as any other is. **Update view** keeps the date or month shown. On today's date it keeps none, so the view opens on today's.
- **Shared views:** someone whose role doesn't see people on the view's day sees the view on today's date instead. Past days need a role that sees Personal data, and future ones Confidential data, as [See Another Date](people.md#see-another-date) on **People** says.

### Change a View

1. Apply the view.
1. Change the table.
1. Select **Views**.
1. Select **Update view**. It's greyed until the table has changed, and turns on as soon as it does, with the menu still open.

To rename the view, select **Rename…** in the same menu. To delete it, select **Delete view**.

You're done when the dot after the button's name is gone.

### Share a View or Stop Sharing It

1. Apply a view you saved.
1. Select **Views**.
1. Select **Share** to share it, or **Stop sharing** to make it personal again.

You're done when the view moves to **Shared views**, or back to **My views**.

### Go Back to the Table's Own View

1. Select **Views**.
1. Select **Clear view**.

**Clear all**, above the table, does the same, but leaves the **Metrics** panel open, as it was.

You're done when the **Views** button no longer names a view.

### Tidy a View You Can No Longer Use

Your role might lose sight of a column one of your views uses. The view then stays under **My views**, dimmed, with a line saying what it uses, such as **Uses Site, which this role can't see.** You can't apply it, but you can rename or delete it.

To rename it:

1. Select **Views**.
1. Select the dimmed view.
1. Select **Rename…**.
1. Type the view's new **Name**.
1. Select **Rename**.

To delete it:

1. Select **Views**.
1. Select the dimmed view.
1. Select **Delete…**.
1. Select **Delete**. This can't be undone.

You're done when the view has its new name, or is gone from the menu. If your role sees the column again, the view works again as it was.

### Hide a Column and Show It Again

A hidden column leaves the table, but still counts: its filter and sort still apply. **Metrics** and an export leave it out, so **Metrics** stops breaking down by it or adding it up.

You can hide any column except the one naming each row, such as **Name** on **People**.

1. Open the menu on the column's heading.
1. Select **Hide column**.

To show it again:

1. Select **Views**.
1. Under **Hidden**, at the end of the menu, select the column's item, such as **Show Site**. The menu stays open, so you can show others too.

Some columns start hidden, such as **Key**. They're under **Hidden** from the start, and you show them the same way.

With two or more columns hidden, **Show all columns** under **Hidden** shows them all.

You're done when the column is back in its place.

### Undo One Part of a View

In the **Views** menu, under **Sort**, each level of the sort is named, and then any frozen columns, moved columns, set widths and units. Select one to undo just that part. Hidden columns are shown again under **Hidden**, at the end of the menu.

You're done when that part is gone from the menu.

## Marks and Terms

- **A tick** in the menu marks the view applied.
- **A date** beside a view's name is the day or month it opens on.
- **A dot** after the button's name means the table, or the date or month shown, has changed since you applied the view. With no view applied, it means there's something to save, such as another date than today's.

## Where Changes Go

A saved view isn't a draft. It's saved straight away, without approval.

Sharing a view, stopping sharing it and deleting it each offer **Undo** for a few seconds. Renaming or deleting a view you can no longer use can't be undone.
