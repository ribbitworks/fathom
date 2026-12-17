# Private pages

A private page is a table of your own, under **Mine** in the left-hand menu. You type in it as you would in a spreadsheet. Nobody else sees it, an Administrator included.

## What to Know First

- **Who has them:** your role needs **Make private pages**. Without it, **Mine** isn't in the left-hand menu. If your role loses it, your pages are hidden until it comes back. See [Roles](roles.md).
- **The violet ring:** a small violet ring before a page's name, in the left-hand menu and the page's heading, says the page is private.
- **Columns:** each page has its own columns. The first one names each row, so every row needs a value in it.
- **A column's type is set once:** you can add, rename and remove columns whenever you like, but you can't change a column's type. The first column can't be removed.
- **How much they hold:** you can have up to 50 pages, each with up to 100 columns and 5,000 rows. When you reach one of these, **New page** or **New column** is greyed out, saying why, and rows typed or pasted past 5,000 aren't added. Remove a page, column or row to make room.
- **No drafts:** whatever you type is saved at once. Most other changes in Fathom are drafts, which wait for approval; see [Drafts](drafts.md). Nothing here does.
- **Lists:** a **Choice from a list** column offers the choices of a list that already exists. If the list you need isn't there, ask whoever manages lists to make it. See [Lists](lists.md).
- **Keys:** each row has a key, such as **#ROW-4X9T**, and **Copy link** in its menu. A link to a row opens its details, and only for you. See [Keys and links](keys-and-links.md).

## Main Tasks

### Make a Page

1. Under **Mine**, select **New page**. If **Mine** is folded, select **Mine** first.
1. Type the page's **Name**.
1. Select **Next**. A table of the page's columns shows, headed **Name** and **Type**.
1. In its first row, change the column's name or its **Type** if you like. This column names each row of the page, so it can be **Text**, **Number** or **Date**.
1. Type a new column's name in the empty row at the end. Another empty row shows under it.
1. Choose the column's **Type**.
1. If you chose **Choice from a list**, choose the list under **List**, which shows once a column needs one.
1. If you chose **Record**, choose the table it links to under **Table**, such as **People**, **Features** or **Projects**. Only the tables your role sees are offered. Select **Several records** if a row may name more than one. If a linked record is later removed from Fathom, it's taken off the page too.
1. Press Enter to go to the next row, and add the next column the same way.
1. Select **Add page**.

To take a column away before you add the page, select the **×** at the end of its row. **Back** returns to the page's name, keeping the columns. Each page needs its own name, and each column a name of its own on the page.

You're done when the page opens, and shows last under **Mine**.

### Add and Change Rows

1. Open the page from **Mine**.
1. Type the first column's value in the empty row at the end of the table, and press Enter.

   The row is also saved when you Tab out of its last cell, or select anywhere outside it. Until it's saved, a hollow violet dot before it says it's new.
1. To change a value, select its cell.
1. Start typing, or press Enter to change what's there.
1. Press Enter to keep the change.

Tab moves to the next cell, and the arrow keys move around the table. Space ticks a **Checkbox** cell. You can paste rows from a spreadsheet too.

To undo your last change, press Cmd+Z on a Mac, or Ctrl+Z elsewhere.

You're done when the row shows in the table with the values you typed.

### See a Row's Details

1. Point at the row, and select the details button: the small box at the right of its first cell. Its details open beside the table, with every column's value.
1. To change a value, select its row in the details. Your change is saved at once.

You can also right-click the row and select **Show details**. To close the details, select the same button again.

A **Files** column's files are added and removed only in the details. Select a row's cell in the column and press Enter, or select its pencil, to open the details at the files, or paste a screenshot into the cell to add it. Removing a file saves at once, and it can't be brought back, so it has no **Undo**. Selecting an image's name in the details opens it in a panel under them. See [People](people.md#add-files) for the files a column takes, and for opening and downloading them.

You're done when the details show the row's values.

### Remove a Row

1. Point at the row, and select the **⋯** at the right of its first cell, or right-click the row.
1. Select **Remove row**. It's also in the **⋯** at the top of the row's details.

The row is removed at once. A notification says so, with **Undo** to bring it back.

You're done when the row is gone from the table.

### Add a Column to a Page

1. Select **New column**, at the right of the page's heading.
1. Type the column's **Name**. It can't be the name of another column on the page, or **Key** or **Actions**, which the page uses for its own columns.
1. Choose its **Type**.
1. If you chose **Duration**, choose its **Unit**. A number typed alone is taken in it.
1. If you chose **Choice from a list**, choose the **List**.
1. To let a row hold more than one of the list's choices, tick **Several choices**.
1. If you chose **Record**, choose its **Table**.
1. To let a row name more than one record, tick **Several records**.
1. If you chose **Lookup**, choose the page's **Record column** it follows, and what it **Shows** of the records that column links to. **Lookup** is offered once the page has a **Record** column. See [People](people.md#show-a-linked-records-column).
1. If you chose **Calculated date** or **Calculated duration**, choose what it works out from: the page's own **Date** and **Duration** columns, **A fixed date**, **A fixed duration** or **Today**. See [People](people.md#work-out-a-date-or-length).
1. If you chose **Calculated team size** or **Calculated end date**, choose its **Start**, its **End** or **Team size**, and its **Effort**, from the page's own columns, a lookup's among them, or a fixed value. They're offered once the page has an **Effort** column, and only if your role sees the planning settings. See [Work Out a Team](features.md#work-out-a-team).
1. If **Class** shows, choose the column's class. It shows only if your role can set classes. See [Data classes](data-classes.md).
1. Select **Add column**.

A page with a **Date** or **Month** column, or a **Lookup** column showing a date, a cycle or the day a release ships, can also be shown on a timeline, with **Table** and **Timeline** after its name. See [Timelines](timelines.md).

A calculated column works out each row's value, so you can't type in it. You can't remove a column while a calculated column works out from it, and a calculated column's class can't be less strict than the columns it works out from.

You're done when the column shows at the end of the table.

### Change a Column

1. Select the column's heading.
1. Select **Edit column…**.
1. Change its name or its other settings.
1. Select **Save**.

If your role can set classes, **Change class…** in the same menu changes the column's class. Cmd+Z or Ctrl+Z undoes it. A **Choice from a list** column takes its list's class.

You're done when the table shows the change.

### Remove a Column

1. Select a column's heading, other than the first.
1. Select **Remove column…**.
1. Select **Remove**.

The column and its values are removed. A notification says so, with **Undo** to bring them back, and Cmd+Z or Ctrl+Z undoes it too.

While a calculated column or a lookup uses the column, **Remove column…** is greyed out, naming that column, such as "Chase by uses Raised." Change or remove that column first.

You're done when the column is gone from the table.

### Rename a Page

1. Select the **⋯** at the right of the page's heading.
1. Select **Rename page…**.
1. Type its new **Name**.
1. Select **Rename**.

**Copy link** and **Copy key** in the same menu copy the page's link and key.

You're done when the page shows its new name.

### Move a Page

Pages under **Mine** are in the order you put them in:

- **Drag:** point at a page under **Mine** and drag it by the grip at its right.
- **Keyboard:** with a page's link selected, press Alt (Option on a Mac) with the up or down arrow.
- **Menu:** select the **⋯** at the right of the page's heading, then **Move to top**, **Move up**, **Move down** or **Move to bottom**. On a touch screen, this is the way to move a page.

Each move is saved at once. Cmd+Z or Ctrl+Z puts the page back.

You're done when the page shows in its new place under **Mine**.

### Remove a Page

1. Select the **⋯** at the right of the page's heading.
1. Select **Remove page…**.
1. Select **Remove**.

The page goes with its rows, and the next page under **Mine** opens. A notification says so, with **Undo** to bring the page back.

You're done when the page is gone from **Mine**.

### Find, Group and Export Rows

The bar above the table works as on every table:

- **Search:** type in it to find the rows holding what you typed.
- **Metrics:** counts the rows, broken down by a column.
- **Group by:** puts the rows under a heading for each choice of a **Choice from a list** column. It shows once the page has one.
- **Views:** shows or hides columns, such as **Key**, and saves a view to use again. Only you see the views you save here. See [Saved views](saved-views.md).

To export what the table shows:

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. If the file would hold Personal or Confidential data, select **Export** to go on. The access history then records the export, without the names of your page or its columns.
1. Choose where to save it, if your browser asks.

Your own changes to your pages show in your change history, and nobody else's. See [Change history](change-history.md).

You're done when the table shows the rows you wanted, or the file is saved.
