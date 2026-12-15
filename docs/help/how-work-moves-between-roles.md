# How Work Moves Between Roles

Work in Fathom passes from one role to the next. One person drafts a change, another approves it, and a third acts on it. This page follows a new feature from a Product Manager's draft to the people who build it.

## What to Know First

- **Drafts:** most changes in Fathom start as drafts. Nobody else sees a draft until its maker submits it from **Private** in the top bar.
- **Approval:** a draft goes live once someone whose role approves that kind of change approves it. A yellow dot marks a draft waiting for approval.
- **Features:** a feature is a body of work that one feature team delivers. It targets a cycle, a planning period such as a quarter.
- **Feature teams:** a feature team is a group that works on features together, whoever its members report to.

See [Drafts](drafts.md) for more.

## Draft a Change

A Product Manager adds the feature and plans it, and adds the project that needs it, if it's new.

1. On **Features**, select **New feature**. A panel opens beside the table.
1. Type the feature's **Name**.
1. In **Target cycle**, choose the cycle it's planned to ship in.
1. Select **Add**.
1. If the project is new, add it on **Projects**, with **New project** on its **Projects** tab.
1. On **Projects**, select the **Features** cell of the project that needs it.
1. Press Enter to open the list of features.
1. Type part of the feature's name.
1. Press Enter to pick it.
1. Press Enter again to finish.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

The changes are now drafts that others can see, each with a yellow dot. See [Features](features.md#add-a-feature) and [Projects](projects.md#choose-the-features-a-project-needs) for more.

## Approve the Drafts

The Engineering Director, or another role that approves the plan and features, decides on the drafts.

1. Select the **Drafts** page, under **History**, then its **To decide** tab, the drafts you can decide now.
1. Tick the drafts.
1. Select **Approve 2 drafts…** at the right of the page's heading. The number is how many you ticked that you can approve.
1. Check the dialog. It names the drafts it approves, and any other drafts these depend on, which are approved with them.
1. Select **Approve**.

To reject the drafts instead, select **Reject…**, type the reason, and select **Reject**.

An approved draft goes live straight away. A rejected draft goes back to the person who made it, as their private change, to change and submit again or discard. See [Drafts page](drafts-page.md#approve-drafts) for more. This is every way a draft can go:

![How a change is approved](diagrams/how-a-change-is-approved.svg)

## Staff the Feature

An Engineering Manager gives the feature to the feature team that builds it, and allocates people to it, which puts them on that team. Only a role that edits feature teams, such as the Engineering Manager's or the Feature Lead's, chooses a feature's team.

1. On **Features**, choose the team in the feature's **Feature team**. See [Features](features.md#give-a-feature-to-a-team).
1. Select the **Capacity** page.
1. Choose **People**.
1. Allocate a person to the feature, from the month they start on it. See [Capacity](capacity.md#allocate-someone).
1. Do the same for each person.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.

A Project Manager or the Engineering Director then approves the feature's change and the allocations on the **Drafts** page, the same way as above. See [Capacity](capacity.md#put-someone-on-a-feature-team) for more.

You're done when the feature shows on **Features** with its cycle and team, and the people allocated to it show in its row on **Capacity**'s **Features**.
