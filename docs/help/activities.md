# Activities

**Activities** lists the work your releases and projects need that isn't a feature, one row each, such as release testing, data migration or operator training.

## What to Know First

- **An activity:** work that needs staffing but isn't part of the product, such as testing a release or moving a customer's data. It belongs to exactly one release or one project.
- **Release and Project:** each activity has one of the two filled in. The other stays empty.
- **Like a feature:** an activity has a status, priority, size, risk, **Needed by**, effort and feature team, as a feature does, but no target cycle. Its release or project says when it happens.
- **Start:** the month work on an activity starts. It's empty until you set it.
- **Drafts:** every change you make here is a draft. Nobody else sees it until you submit it from **Private** in the top bar. A hollow violet dot marks a change only you see.
- **Approval:** a draft goes live once someone whose role approves features and releases approves it on the **Drafts** page.

See [Drafts](drafts.md) for more.

## Main Tasks

### Add an Activity

1. Select **New activity**.
1. Type the activity's **Name**.
1. Choose its **Release** or its **Project**, but not both.
1. Fill in anything else you know.
1. Select **Add**.

If you choose neither, Fathom says "Choose a release or a project" under **Release**, and adds nothing. If you choose both, it says "Choose a release or a project, not both".

You're done when the activity shows in the table with a hollow violet dot.

To add several quickly, type or paste them into the empty row at the end of the table, one to a line. Press Tab to go on to the next column your role can fill in, skipping those it can't. If Fathom refuses one row, it adds none of them.

You can also start from a project's details on **Projects**, or a release's on **Releases**: select **Add activity**, and **New activity** opens under the details with the project or release chosen. On **Activities** showing only one project's or release's, **New activity** starts with it chosen.

### Change an Activity

1. Select the cell you want to change.
1. Start typing, or press Enter.
1. Press Enter to keep the change, or Esc to leave the value as it was.

You can also make changes in an activity's details, which open beside the table:

1. Point at the activity's row.
1. Select the details button: the small box at the right of its **Name** cell.
1. Select the value you want to change. For **Release** and **Project**, select the pencil at the right of the row.

In the details, an activity's **Release** and **Project** are links. Select the release to open its schedule on **Releases**, or the project to open its details on **Projects**.

You're done when the changed value shows a hollow violet dot.

### Choose an Activity's Colour

An activity is shown in its feature team's colour until it has one of its own. A role that changes activities chooses it: in **New activity**, or later in the details of an approved activity.

1. In the activity's details, select the pencil at the right of **Colour**.
1. Choose a colour, or the colour under **Feature team** to show the team's again.

The colour changes straight away, for everyone, with no draft, and a notification offers **Undo**. One chosen in **New activity** is the activity's once its draft is approved.

You're done when **Colour** names the colour.

### Move an Activity

An activity can move to another release or project, such as when a migration moves from one project to another.

1. Select the activity's **Release** or **Project** cell.
1. Press Enter, and choose the release or project it moves to.
1. Press Enter.

Choosing a release clears its project, and choosing a project clears its release. You're done when the new release or project shows in the row, with a hollow violet dot.

### Find Activities

- Type in **Search** to find activities with every word you type.
- Choose **Release** or **Project** in **Group by** to see each one's activities together.

See [Saved views](saved-views.md) to keep a view you use often.

You're done when the table shows the activities you want.

### Add a Column

You can add your own columns to Activities if your role edits features and sees people, as the Product Manager's does. They're Activities' own, apart from the columns on Features.

1. Select **New column**, at the right of the page's heading.
1. Type the column's **Name**.
1. Choose its **Type**, and fill in whatever else it asks for, as on Features. A new **Record** column starts on **Features** as its **Table**.
1. Select **Add column**.

In the activity's details, select a name in a **Record** column to open it on its own page, such as a feature on Features, a person on People or a customer on Projects.

You can fill the new column's cells straight away. Whoever approves features approves Activities' columns too, with any list made with **New list**.

You're done when the new column shows in the table, with a hollow violet dot until you submit it.

See [Features](features.md#add-a-column) for each type and what it asks for.

### Count Activities

1. Select **Metrics**. The **Metrics** panel opens beside the table.
1. Under **Break down by**, choose the column to count by, such as **Release**.
1. To count by two columns at once, choose the second under **and by**.

See [Features](features.md#count-features) for more, such as **Measure**.

You're done when the panel shows how many activities hold each value of the column you chose.

### See Activities on a Timeline

On the timeline, each activity has a diamond for its **Start** and **Needed by** months, each at the end of its month, and one for its **Release** on the day it ships. Columns added with **New column** that hold a date, a month or a cycle show there too. Select **Timeline** beside the **Activities** heading, then add the activities to show. See [A table's timeline](timelines.md).

You're done when each activity you added shows on its dates.

### Export Activities

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. Choose where to save it, if your browser asks.

The file holds what the table shows. You're done when the file is saved. See [People](people.md#export-people) for what the file holds.

### Remove an Activity

1. Open the activity's **⋯** menu.
1. Select **Remove activity**.

Once people are allocated to an activity, **Remove activity** is greyed out, since that time was spent. Choose a status that means Cancelled instead.

You're done when the row is struck through. It's removed once the removal is approved.

## Marks and Terms

- **Release** names a release with its schedule, such as **Platform: Harbor 1**.
- **Project** names a project with its Project ID first, if it has one, such as **P-2001 Crane Control**.
- **None**, in **Release** or **Project**, means the activity belongs to the other one. While a draft moves the activity, the side it leaves shows only the draft's dot, where **None** would be.
- **No feature team**, in red in the **Feature team** cell, marks a planned or in-progress activity that has no feature team.
- **Feature team** is changed only if your role edits feature teams, as the Feature Lead's does.
- **Status** says how far along the activity is, from the same statuses features use, which are named on the **Lists** page. A new activity starts on the first status that means Possible.
- **Effort** is the work the activity needs, such as 2.5 PD for person-days. Point at it to see the hours.
- **Start** is a month, such as **Apr 2027**, typed as **Needed by** is.
- **Team size** is how many people the activity's **Effort** needs, with the buffer, from the start of its **Start** month to its end, such as 1.4. Its end is the end of its **Needed by** month, else its project's last milestone, else the end of its release's last cycle. Point at it to see what it's worked out from, such as "Jan 2027 to May 2027 (Needed by): 5 months at 128 h a month each. Includes a 10% buffer". It's empty without **Effort**, **Start** or an end.
- Fathom works out **Team size** from the planning settings, so you can't change it. It shows only if your role sees the planning settings.
