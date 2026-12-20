# Drafts page

The **Drafts** page, under **History** in the left-hand menu, lists the drafts in a table, newest first. Here approvers approve or reject drafts, and you submit or discard your own changes a few at a time.

## What to Know First

- **Draft:** a change that waits for someone to approve it before it goes live. See [Drafts](drafts.md) for what happens to a draft, and what its marks mean.
- **Who sees what:** you see the drafts of what your role lets you see, such as the plan, features, people or configuration.
- **Tabs:** the page has up to three tabs beside its heading. Each tab shows how many drafts it holds.
  - **To decide** holds the drafts you can approve or reject now. Only roles that approve drafts have it.
  - **Private** holds your own changes that you haven't submitted yet, and your drafts that were rejected, which are back with you. Only roles that make changes have it.
  - **All drafts** holds every submitted draft waiting for approval, and any rejected draft that couldn't go back to its maker. Everyone who opens the page has it, and nothing is decided here.
- **Where it opens:** the page opens on the tab you last left it on, or the first time on the first tab your role has.
- **Rows:** each row is one draft, with these columns:
  - **Record** names what it changes. An allocation is named by its person and work, such as **Casey Fictional on Checkout**.
  - **Change** says whether the draft adds, changes, removes or reorders it. It says **Set back** for your own change that sets a submitted draft's values back to live, and **Discarded** for one that takes away a record a submitted draft adds.
  - **State** reads **Waiting**, **Private**, or **Rejected** for a rejected draft, whether it's back with you or couldn't go back to its maker.
  - **What changes** shows each value, such as a new site. For a record being added, it shows each value it's added with, such as a choice's description, but not its name, which **Record** shows. A column being added shows its class. Files added and removed are named as the [Change history](change-history.md#read-an-entry) names them. Filling a planned hire also says which feature teams the person leads once it's approved, naming the person and each team.
  - **Type** and **Area** say what kind of record it is, and where in Fathom it lives.
    - A draft of an added column names its table after it, such as **Tier on Proposals**. Its area is that of the table's records, such as **The plan** for a column on **Proposals**, and the same approvers decide it.
  - **Made by** names who made the draft. The **Private** tab leaves it out, since those are all yours.
  - **Drafted** is the day the draft was made.
  - **Reason** says why a rejected draft was rejected. On **Private**, it also says whose draft is waiting when someone else's draft holds the value you changed. Point at it to see when that draft was submitted.
- **Tick boxes:** you tick rows to act on several at once. The buttons for them show at the right of the page's heading, only while rows are ticked.

## Main Tasks

### Find a Draft

1. Select the tab that holds it. Your rejected drafts are under **Private**, and drafts you can't decide are under **All drafts**.
1. Type in the search box: a name, a value, who made the draft, or the whole key of its record, such as `#PERSON-12`. To see each record's key, select **Views**, then **Show Key** under **Hidden**.

To see only some drafts, such as your rejected ones, open the **State** column's menu and filter by **Rejected**. As on any table, you can also:

- Group the rows with **Group by**, such as by **Area** or **Made by**.
- Turn the headings round with its second order, such as **Z to A**.
- Count the rows with **Metrics**.

You can save the way you've set up the table as a view, and the view keeps its tab. A shared view saved on a tab your role doesn't have opens on your first tab. See [Saved views](saved-views.md).

You're done when the draft's row shows.

### See a Draft's Details

1. Select the draft's cell in the **Record** column.

The details open beside the table. Under the record's name is its key, if it has one. Select it to copy a link to the record, or the key itself.

The details show the draft's columns, and the other drafts approving or rejecting it takes along, each after its record's key. If you can't decide it now, a line says why, such as that it waits on a rejected draft.

**Show on** and the page's name, such as **Show on People**, opens the record on its own page, if your role opens that page. An allocation's **Show on Capacity** opens its details on **Capacity**'s **People**.

To close the details, select the **×** at their top right, or press Esc.

You're done when the details show the draft's record at their top.

### Approve Drafts

1. Select **To decide**.
1. Tick each draft you want to approve. To tick every draft shown, tick the box before **Record** in the table's header.
1. Select the **Approve** button at the right of the page's heading. It names how many of the drafts you ticked it approves, such as **Approve 3 drafts…**, and a line before it says how many need another approver.
1. Check the dialog. It names the drafts it approves, and any other drafts these depend on, which are approved with them.
1. Select **Approve**.

If someone else must approve some of the drafts you ticked, the dialog names those too. They stay waiting, and the rest are approved.

You can also approve one draft from its row's **⋯** menu, or with **Approve draft…** in its details.

You're done when the drafts leave **To decide**. They're live straight away.

### Reject Drafts

1. Select **To decide**.
1. Tick each draft you want to reject.
1. Select **Reject…** at the right of the page's heading.
1. Type the **Reason**.
1. Select **Reject**.

Drafts that use the ones you rejected are rejected with them. Each one goes back to whoever made it.

You're done when the drafts leave **To decide**. Each is back under its maker's **Private**. A draft that couldn't go back, such as one whose maker's account was deactivated, stays under **All drafts**, with a red dot in a ring and your reason.

### Discard Your Draft

You can discard a draft you changed. See [Drafts](drafts.md#what-happens-to-a-draft) for the exceptions.

1. Select **To decide** or **All drafts**.
1. Open the draft's row's **⋯** menu, or the **⋯** at the top of its details.
1. Select **Discard draft…**.
1. Select **Discard**. The draft goes for everyone at once.

You're done when the draft leaves the table, and its record is back as it was. A notice says so, and offers **Undo** for all but a draft of the plan or of Releases.

A rejected draft is back under **Private**, as your own change. Submit it again, or discard it, as any change of yours: see [Submit Some of Your Changes](drafts-page.md#submit-some-of-your-changes).

A rejected draft that couldn't go back to its maker stays under **All drafts**. Its **⋯** menu offers **Resubmit**, to send it for approval again unchanged. See [Drafts](drafts.md#what-happens-to-a-draft).

### Submit Some of Your Changes

**Private** in the top bar opens the **Private** tab, which lists all your changes. To submit them, all or some:

1. Select **Private** in the top bar, or the **Private** tab.
1. Tick each change you want to submit, or the tick box in the table's heading to tick them all. Changes that must go with it are ticked too. To see which changes a tick box is linked to, point at it.
1. Select the **Submit** button at the right of the page's heading. It names how many of the ticked changes it submits, such as **Submit 2 changes…**, and a line above the table says how many wait for someone else's draft.

Changes are linked when one uses another, such as a new choice in a new list, or when you made them in one step, such as filling a planned hire. If a linked change is hidden by your search or filter, you can't tick the change until you show it.

If someone else's draft of the same value is waiting for approval, your change stays under **Private**, and its **Reason** says whose draft is waiting. Point at the reason to see when that draft was submitted. If every change you ticked waits, **Submit** is turned off. If their change was approved meanwhile, Fathom asks which to keep. See [Drafts](drafts.md#when-someone-else-changes-it-too).

You're done when the changes leave **Private**. They now wait for approval, under **All drafts**, rejected ones included. A change you made under another role that your current role can't make stays under **Private**; switch roles to submit it.

### Discard Some of Your Changes

1. Select **Private** in the top bar, or the **Private** tab.
1. Tick each change you want to discard, or the tick box in the table's heading to tick them all. Changes that must go with it are ticked too.
1. Select the **Discard** button at the right of the page's heading, such as **Discard 2 changes…**.
1. Select **Discard**. Discarding can't be undone.

You're done when the changes leave **Private**. The records are back as they were.

### Export Drafts

Exporting saves the table of drafts as a file you can open in a spreadsheet.

1. Select the **Export** button at the right of the page's heading. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. If your role sees Personal or Confidential data, Fathom asks first, since **What changes** and **Reason** can name any detail a draft changes. Select **Export** to go ahead.
1. Choose where to save it, if your browser asks.

An export Fathom asks about is recorded in the access history. With **What changes** and **Reason** both hidden, the file saves at once. You're done when the file is saved.

The file holds the columns the table shows, in their order, and the rows the search and filters leave.

## Marks and Terms

- **A mark** before a record's name marks its draft: a yellow dot while it waits, a hollow violet dot while it's your own private change, and a red dot in a ring once rejected. A rejected draft back with you has the red dot in a ring, then the hollow violet dot. The rows have no other draft marks. See [Drafts](drafts.md#marks).
- **Waits on a rejected draft**, in a grey box after the name, means the draft depends on one that was rejected. It can't be decided until that one is sent for approval again.
- **Needs another approver**, in a grey box after the name, marks a draft you submitted a change to. Someone else must approve it, though you can still reject it. A private change of yours to the same record doesn't count. A role with **Approve own drafts**, such as the Engineering Director, can approve its own.
- **Needs another approver** can also mark a draft you didn't change, after someone undoes a change to the same record. Another approver can approve it. If there isn't one, ask whoever made the draft to discard it and draft it again, or ask an administrator to give your role **Approve own drafts**.
- **Needs another approver** also marks a draft of a list, or of a list's choices or their order, when your role can't see the list's class, such as a Personal list, a draft of a person holding details your role can't see, such as an end date or a value from a later day, a project's or proposal's draft giving or taking an owner your role can't see, and a feature team's draft holding a day your role can't see, or naming a lead who hasn't started when your role can't see start and end dates. Its details say why, and someone who sees them must decide it.
- **Needs another approver** also marks the drafts of filling a planned hire when your role can't see all the fill holds: the start and end dates of whoever fills it, or the feature teams it moves to them, with their dates. You can't approve or reject them. Their details say why, and someone who sees them must decide them.
- **Needs another approver** also marks a draft whose approval takes along one someone else must approve, such as a feature given a new choice made on **Lists**, when your role can't approve the choice, or filled in a column still drafted to be added that you submitted a change to. It also marks a draft whose approval takes along one holding details your role can't see, such as a project naming a new proposal for an owner your role can't see, or a new feature linking someone your role can't see. It stays on **To decide**, since you can still reject it.
- **A greyed-out tick box** on **Private** is on a change linked to one your search or filter hides.
- **Another approver needed** opens when you can't decide any of the drafts involved: your role doesn't decide their area, or they need another approver. Nothing is approved or rejected.
  - When you approve, the drafts involved are the ones you ticked and those they depend on.
  - When you reject, they're the ones you ticked and those that use them.
  - But if you can approve some of the drafts, you approve those, and the dialog names the ones left for someone else.

## Where Changes Go

Approved drafts go live at once. Approving and rejecting are recorded in the [change history](change-history.md), and so are your changes, once you submit them.
