# Drafts

Most changes you make to the plan and its people are drafts at first. A draft is a change that waits for someone to approve it before it goes live. This page explains what happens to a draft, and the marks you see beside records that have one, such as on **People** and **Lists**.

## What Happens to a Draft

![How a change is approved](diagrams/how-a-change-is-approved.svg)

A draft goes through these stages:

- **Private:** nobody else sees your change yet. **Private** in the top bar says how many changes you have, such as **Private (3)**. Select it to see them on the **Private** tab of the [Drafts page](drafts-page.md#submit-some-of-your-changes), where you submit or discard them, all at once or some.
  - Changes you made under another role that your current role can't make stay private. Switch roles to submit them.
  - Changes waiting for someone else's draft stay private too. **Submit** counts only the changes it submits, and a line says how many wait, such as "1 waits for Ana Brandt's draft." See [When Someone Else Changes It Too](drafts.md#when-someone-else-changes-it-too).
  - To submit or discard one record's change, use the record's [**⋯** menu](drafts.md#submit-or-discard-one-change).
- **Waiting:** once submitted, the draft waits for an approver, someone whose role approves that kind of change. Others can still change it, but can't submit their change to the same value until it's approved, rejected or discarded. Only they see their changes until they submit them.
- **Gone:** if a record is gone before you submit your change to it, such as when its removal is approved, your change is thrown away, and your Change history shows it taken back.
- **Approved:** the change goes live. Any new list, column or choice it depends on is approved with it. Approving can't be undone.
- **Rejected:** the draft goes back to whoever made it, as their private change, with any reason shown beside it. Nobody else sees it any more. They can change it, submit it again, or discard it.
  - When several people changed the draft, each gets back the values they changed. A new record goes back whole to whoever added it, and a removal to whoever removed it.
  - Rejecting a new list, column or choice also rejects the drafts that depend on it.
  - A record whose removal was rejected can't be changed until the draft is discarded. Its details say so first, and so does each of its cells as you point to it.
- **Discarded:** the draft is removed, and the record stays as it was.
  - Discarding a submitted draft takes it away for everyone at once, as approving or rejecting it does. Fathom asks you first. A new record goes, and a changed one is back as it is live.
  - If others changed the draft too, each gets their part back as their own private change, to submit again or discard. Nothing goes back from a new record, what a fill sets, a change of cycles with what it moves, a draft you made no part of, or to someone who can't see the whole draft.
  - If your role can't see when leads change, discarding a feature team's draft gives the others their parts back even if you made no part of it.
  - If someone else filled the hire, and their draft changes more than the fill, you can't discard your part. Ask for their draft to be approved, rejected or discarded first.
  - You can undo discarding a draft of a person, a planned hire, a feature team, a list, a column or the planning settings, from the notice or with Cmd+Z or Ctrl+Z.
  - Undoing it puts the submitted draft back for everyone, and your own change back over it, still private. Once others have their parts back, it can't be undone.
  - Only someone who changed the draft since it was last approved or discarded can discard it. If you disagree with someone else's draft, ask an approver to reject it.
  - A change to a schedule's cycles is the exception, which anyone who changes schedules can discard. Only they can discard a draft that goes with it, such as a release that a change of length moves.
  - Discarding a new record, or removing a project, also discards the new records that go with it, whoever made them, such as a new list's choices or a removed project's new milestones.
  - You can't discard a new list, column or choice while other drafts depend on it. Discard or change those drafts first.

Approvers approve and reject drafts on the [Drafts page](drafts-page.md), under **To decide**, as well as where the records are.

## Submit or Discard One Change

Each record's **⋯** menu acts on its draft. It opens from two places, which offer the same actions. Only the row's menu offers **Show details**, and says what the draft changes, in the [Change history](change-history.md#read-an-entry)'s words, and why it was rejected:

- The **⋯** at the end of the record's row.
- The **⋯** at the top of its details, just before the **×**. A person's details beside the Org chart have none.

Feature teams and allocations have no **Submit for approval…**. Submit a change to one of them from the [Drafts page](drafts-page.md#submit-some-of-your-changes).

To submit your change to one record:

1. Open the record's **⋯** menu.
1. Select **Submit for approval…**. A change that goes alone is submitted at once.
1. If other changes must go with it, such as a new choice it uses, Fathom names them and asks first. Select **Submit** to submit them all.

To throw your change away instead, select **Discard private change** in the same menu. The record goes back to how it was, or to someone else's submitted draft under your change, which stays waiting. A draft that was submitted offers **Discard draft…** instead, which asks first, since others see it go.

The one exception is a feature team, if your role can't see **Feature team dates** and your change does more than set values back: there the menu offers **Discard draft…** over someone else's submitted draft too, and each person who submitted part of it gets that part back as their own private change.

If you had already submitted part of the draft, the menu offers **Discard draft…** instead, which asks first and discards that part too. To keep it, discard your change from the [Drafts page](drafts-page.md#discard-some-of-your-changes).

A rejected draft is your private change again, so the menu offers **Submit for approval…** for it. If your role approves the draft, the menu also offers **Approve draft…** and **Reject draft…**, as a choice's menu and an added column's heading menu do.

A rejected draft that couldn't go back to its maker, such as one whose maker's account was deactivated, stays where everyone who sees the record sees it. Its menu offers **Resubmit**, to send it for approval again unchanged.

You're done when the record's hollow violet dot turns into a yellow dot, once submitted, or is gone, once discarded.

## When Someone Else Changes It Too

Others can change a record while you change it.

**While their draft waits:** if someone else's submitted draft changes the same value as your change, **Submit for approval…** is turned off and says whose draft is waiting, such as "Ana Brandt's draft is waiting." Your change stays private, and you can still change it. Changes to other values still go. Values that go together, such as a manager and the day they start, count as one. Point at the hollow violet dot on your value to see the same line. Setting the value back to the live one waits too.

**Once it's approved:** if the value that went live isn't the one your change started from, submitting asks which to keep before it submits anything. The same happens if their draft was rejected where it stands, such as when its maker's account was deactivated, or for a value approved since for the same later day as yours. For each value, it says what else changed, such as "Someone else also changed Kai Lindqvist's Site.", then shows two sides: yours on the left, marked **Private**, and theirs on the right, marked **Live**, or with who changed it and **rejected**.

Once their draft is rejected or discarded instead, your change submits as any other, and whoever submits first holds the value. A change that only set their value back to live goes, as it has nothing left to do.

To submit once their draft is decided:

1. Submit, from a record's **⋯** menu or the **Private** tab of the **Drafts** page, which **Private** in the top bar opens.
1. For each value, select the one to keep. If one of you removed the record, choose between the removal and the other's change.
1. Select **Submit** again. Your other changes go with it, without asking.

If someone changed a value your role can't see, your change to that value is given up, and Fathom says so. You can't overwrite what you can't see. The rest of your change still goes.

If a change no longer fits, such as one using a choice retired since, nothing is submitted. A message names the record and says why. Change or discard it, then submit again.

You're done when the notification says your changes were submitted.

## Marks

- **A hollow violet dot** marks a change only you see. Nobody else sees it until you submit it.
- **A yellow dot** marks a change waiting for approval. It comes before what changed: at the start of the row, for a record that's added, removed or moved, or before each value that changed. Point at the dot to see what the change is, and what the value was.
- **A name struck through**, after its dot, is removed once the draft is approved.
- **In a list of records**, such as a project's customers, each record is marked on its own: one the draft adds has a dot before it, one it takes away has a dot and is struck through, and the rest have no mark.
- **A red dot in a ring** means your change was rejected. Only you see it. Point at it to see what was rejected, with any reason shown beside it. The menu of its row shows them too.
- **Moved**, **Reordered**, **Retired** or **Restored**, in a yellow box after the name of a draft waiting for approval, says what a dot can't.
- **A grey or red box** after a name is a fact about it, not a draft. It can be **Built in**, **Planned, expected** and a month or **Planned, no target date**, or a warning such as **Left**.
- **Red words** where a value would be, such as **No feature team** or **Not staffed**, are a warning too. They're not a draft either.
- **A date** after the name, such as **from Dec 1, 2026**, says when a change takes effect, where that's not the date shown.
- **A green dot** marks the value or record as it is now, without the draft. It's in the light green row or line under the draft.
- **A dot alone**, with no value after it, means the draft empties the value. Point at it to see what it was. Where the draft fills in an empty value, the green dot under it stands alone instead, or comes before the value Fathom fills in, in grey italics.
- **A faint yellow tint**, while drafts are shown beside live, marks a row, column or card with a submitted draft. It's faintly red once the draft is rejected, and the changed values are in bold. A private change has no tint, even once rejected.

## What the Draft Menu Shows

Each table of records, such as People or Features, has a **Draft** menu, which chooses how drafts show. Its button names the choice, such as **Drafts & Live**:

- **Drafts & Live** shows each draft next to how the record is now. If you changed a record whose submitted draft is waiting or rejected, three rows show: yours, the submitted draft as everyone else sees it, then Live. Your row has a dot only on the values you changed. A value the submitted draft changed, and you left as it is, keeps that draft's dot. On Planning settings and in a column's name, the submitted draft's value has a line of its own between yours and Live, and Edit column names it under Name.
- **Drafts applied** shows everything as it will be once the waiting drafts are approved. You see the drafts' dots, but no tints, bold or Live rows.
- **Live only** shows everything as it is now. A green dot marks each record or value a waiting draft would change. Point at it to see what kind of change is waiting.

On the tables of records, such as People, Features, Projects and Releases, the menu also filters the rows, under **Filter**. Choose **Waiting**, **Rejected** or **No draft** to show only the records with that kind of draft, or none. **Rejected** shows your own rejected changes. The menu stays open as you choose filters. Press Esc to close it.

The menu's button has a dot after its name while the filter is on. The filter works only with drafts shown, so under **Live only** it's greyed out with "Shown with drafts" under it, and **Rejected** is greyed out under **Drafts applied**.

If your role approves drafts, the menu ends with **Approve** and **Reject** for every waiting draft the table shows, such as **Approve 4 drafts…**. When a search, a filter or a hidden column hides some, the menu says so, such as **4 of 6 waiting drafts shown**.

**Approve** leaves some drafts waiting: those someone else must approve, such as drafts you submitted a change to, and those that depend on a rejected draft. The dialog names those for someone else, and counts those it skips.

## Undo

To undo your latest change, press Cmd+Z on a Mac, or Ctrl+Z elsewhere. If you're in a field with something typed in it, that undoes the typing instead.

A change that takes something out of view, such as deleting a saved view, also shows a notice with **Undo** for a few seconds.

You can't undo a change to the plan, such as to a feature, a project or a release, or to an allocation. Discard its draft instead. You can't undo approving or rejecting a draft either.
