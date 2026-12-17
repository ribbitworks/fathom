# Setting Up Fathom

This page takes your organization from a brand-new Fathom to one everyone plans with. Several roles each do their part, in turn, since most parts build on earlier ones that have been approved. Each section says who does it, and what it lets the next role do.

## What to Know First

A few ideas come up on every step.

- **Tables:** the **People** page is a table, much like a spreadsheet. Each row is a person, and each column is one thing about them, such as their position or their manager.
- **Lists:** many columns don't take free text. You pick the value from a list instead, such as a position from the list of positions, so everyone's values are spelled the same way.
- **Classes:** each list and column has a class, which decides who sees it. **General** is seen by everyone who can open the page. **Personal** is for people's private and HR details, and **Confidential** is for business data not yet announced; only roles allowed to see them do.
- **Details:** to open something in a table, such as a list, a person or a schedule, select its name. Its details open beside the table. From the keyboard, press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere, on the name.
- **Drafts:** most changes you make are drafts. Nobody else sees them until you submit them from **Private** in the top bar, and they go live once someone approves them. A hollow violet dot marks a change only you see, and a yellow dot one that's waiting for approval.
- **Approvers:** a Project Manager or the Engineering Director approves most changes. Only the Engineering Director approves their own, so a Project Manager's changes go to the Engineering Director, or to another Project Manager.
- **Building on changes:** a role builds on what's been approved, so some parts wait for others.
- **Feature teams:** a feature team is a group that works on features together, whoever its members report to. Someone is on a team while they're allocated to one of its features or activities.

## Who Does What, in Order

![Who sets up Fathom, in order](diagrams/who-sets-up-fathom.svg)

1. An Administrator makes everyone's account. Then everyone can sign in.
1. The Workforce Administrator sets up the choices people pick from, such as positions, then the people and their managers, the working time, and the schedules with their cycles. Then the people show on **People** and the **Org chart**, and the plan has cycles to aim for.
1. A Product Manager adds the customers and the features wanted, with who each is for and when it's needed. Then **Features** shows what to plan.
1. A Project Manager adds the projects and releases, chooses the features each project needs, and chooses each feature's target cycle. Then the plan shows on **Projects**, **Features** and **Releases**.
1. The Workforce Administrator, an Engineering Manager or a Feature Lead adds the feature teams and their leads. Then features can be given to the teams.
1. A Feature Lead or an Engineering Manager gives each feature its team and estimate. Then features show who builds them, and how much work they need.
1. An Engineering Manager allocates people to the features. Then the teams have members, and **Capacity** shows who works on what.

Each part's changes are approved before the next part needs them.

## Make the Accounts

**Who:** an Administrator, signed in as Fathom Administrator, the account Fathom makes when it's installed. Accounts take effect straight away, with no approval.

Make an account for each person who'll use Fathom. Setting up needs at least a Workforce Administrator, a Product Manager, a Project Manager, an Engineering Manager, and the Engineering Director or a second Project Manager, to approve the first one's plan.

1. On **Accounts**, select **New account**.
1. Type the person's **Name**.
1. Type their **Email address**.
1. Tick each role the account holds. **Team Member** starts ticked: untick it if the account doesn't need it.
1. If more than one is ticked, choose the **Default role**.
1. Select **Create account**.
1. Select **Copy**, and give the password to its holder.
1. Select **Done**.
1. Make the next account the same way.
1. On **Application settings**, choose Fathom's **Time zone**.
1. Select **Save**.

See [Working as an Administrator](working-as-an-administrator.md#make-an-account) for more.

You're done when everyone can sign in. Until the next parts are done, their pages are empty.

## Set Up the Records

**Who:** the Workforce Administrator. A Project Manager or the Engineering Director approves.

Because columns pick from lists, you set things up in this order: the lists, then the columns that use them, then the people. New positions and hiring states need approving before anyone can be given them.

### Fill In the Lists

A new Fathom comes with only the lists it can't work without, such as **Positions** and **Hiring states**.

1. Select the **Lists** page.
1. Open **Positions**.
1. Add the positions.
1. Open **Hiring states**. It starts with **Request to hire**, **Approved to hire**, **Hired** and **Left**.
1. Rename those to the words you use, if they differ. You can add more too, choosing a meaning for each, but keep at least one for each meaning shown beside them.
1. Make a list for anything else you'll describe people by, such as their site or their level. Select **New list**.
1. Type the list's **Name**.
1. If its values are private, choose **Personal** or **Confidential** as its **Class**.
1. Select **Create list**.
1. Add its choices.

See [Lists](lists.md) for more.

### Add Columns to People

**People** starts with the columns Fathom needs, such as **Position**, **Reports to** and **Reporting team**. Add a column for each list you made.

You can also add a column of another type: **Text**, **Number**, **Date**, **Duration**, **Effort**, **Checkbox**, **Record**, **Web link**, **Note**, **Files**, **Calculated date**, **Calculated duration** or **Lookup**.

A calculated column works out each person's value from their other columns, such as the day a probation ends from their **Start**. A lookup shows a column of a record a **Record** column links to, such as a mentor's **Site**.

1. Select the **People** page, then **New column**.
1. Type the column's name, and choose its type. If the column uses one of your lists, choose **Choice from a list**, then the list.
1. Select **Add column**.

A column that uses a list takes the list's class. A calculated column's class starts at the strictest of the columns it works out from, since it shows their values.

Any other new column starts as **General**, and you can choose another class as you add it. See [People](people.md#add-a-column).

### Get the Lists Approved

A person's **Position** and **State** can only be choices that are approved. So if you added positions or hiring states, get them approved before you add anyone:

1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

### Add the People

The quickest way to add everyone is to paste them in from a spreadsheet.

1. Put your spreadsheet's columns in the same order as the table's, from **Name** across.
1. Make each value that comes from a list match a choice's name. Capitals and spaces at either end don't matter.
1. On **People**, select the **Name** cell of the empty row at the end of the table, and paste the rows there.
1. Tick **Has reports** for everyone who manages others.
1. Add your planned hires: the jobs you plan to fill. Give each one a hiring state in **State**, such as **Request to hire**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

Fathom only lets you choose a manager once their **Has reports** tick is approved. So once it is:

1. Choose the manager of each person and each planned hire in **Reports to**.
1. Open each manager's details, and type their team's name in **Team name**, under **Reporting**. Everyone who reports to them then shows that team in **Reporting team**.

### Set Up Planning

Plans in Fathom are built on releases and on who's available to do the work.

1. Open **Planning settings**, under **Administration**.
1. Set the **Working time**, including which days are **Working days**, so Fathom can work out how much work people can deliver.
1. On **Releases**, open the **Schedules** tab, and add a schedule for each product line. A schedule is a repeating set of cycles, such as one product line's quarters, and its releases ship the work planned in them.
1. In each schedule's details, set up its cycles.

See [Planning settings](planning-settings.md) and [Releases](releases.md) for more on each.

### Get the Changes Approved

1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver, such as a Project Manager or the Engineering Director, to approve them on the **Drafts** page. See [Drafts page](drafts-page.md#approve-drafts).

Some changes skip the draft and take effect straight away: the colour of a team, a feature or an activity, and a change of class.

You're done when **People** shows everyone with their manager and team, and the **Org chart** shows how they report. **Features** and **Projects** stay empty until the next two parts are done.

## Add the Customers and Features

**Who:** a Product Manager. A Project Manager or the Engineering Director approves.

1. On **Projects**, select the **Customers** tab.
1. Select **New customer**.
1. Fill in the form.
1. Select **Add**.
1. Add the other customers the same way.
1. On **Features**, select **New feature**.
1. Type the feature's **Name**.
1. Choose who it's for in **Customers**.
1. Type the month it's wanted in **Needed by**, as digits, such as `2027-03`.
1. Select **Add**.
1. Add the other features the same way.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

See [Working as a Product Manager](working-as-a-product-manager.md) for more on each step.

You're done when the approved features show on **Features**, each with its customers and the month it's needed by.

## Plan the Work

**Who:** a Project Manager. The Engineering Director, or another Project Manager, approves.

Start once the features and the schedules' cycles are approved, since projects and releases choose from them.

1. On **Projects**, on the **Projects** tab, select **New project**.
1. Fill in the form.
1. Select **Add**.
1. Add the other projects the same way.
1. Select a project's **Features** cell, and press Enter.
1. Pick each feature the project needs.
1. Press Enter again to finish.
1. Choose the other projects' features the same way.
1. On **Releases**, on the **Releases** tab, select **New release**.
1. Choose the release's **Schedule**.
1. Type its name in **Name**.
1. Choose its **First cycle**.
1. Choose its **Last cycle**.
1. Select **Make release**.
1. Make the other releases the same way.
1. On **Features**, choose each feature's **Target cycle**, the cycle it's planned to ship in.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

See [Working as a Project Manager](working-as-a-project-manager.md) for more on each step.

You're done when the approved projects show the features they need, and each feature shows its cycle. The features have no team until the next two parts are done.

## Add the Feature Teams

**Who:** the Workforce Administrator, an Engineering Manager or a Feature Lead. A Project Manager or the Engineering Director approves.

A team's lead has to be someone already approved on **People**.

1. On the **Org chart**, choose **Feature teams** in the switch beside the heading.
1. Open the **Feature teams** button's menu.
1. Select **New feature team**.
1. Type the team's **Name**.
1. Choose its **Feature lead**.
1. Select **Add**.
1. Add the other teams the same way.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

See [Org chart](org-chart.md#change-a-feature-team) for more.

You're done when the approved teams show under the **Feature teams** button. They have no members until people are allocated to their features.

## Give the Features Their Teams and Estimates

**Who:** a Feature Lead or an Engineering Manager. A Project Manager or the Engineering Director approves.

A feature can only be given an approved team.

1. On **Features**, choose a team in each feature's **Feature team**.
1. Type each feature's estimate in **Effort**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

See [Features](features.md#give-a-feature-to-a-team) for more.

You're done when each approved feature shows its team and its estimate. Until people are allocated, each month on **Capacity**'s **People**, from the current month on, reads **Not allocated**.

## Allocate the People

**Who:** an Engineering Manager. A Project Manager or the Engineering Director approves.

Someone can only be allocated to an approved feature or activity. Allocating them puts them on its team for those months, once it has one.

1. On **Capacity**, in **People**, select a person's **⋯**, then **New allocation**.
1. Under **Work**, choose a feature.
1. Under **Percentage**, choose the share of each month it takes.
1. Type its first month in **From**.
1. Type its last month in **To (optional)**, or leave it empty for no end.
1. Select **Add**.
1. Allocate the other people the same way.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve the changes on the **Drafts** page.

See [Capacity](capacity.md#allocate-someone) for more.

You're done when the approved allocations show on **Capacity**, and each team's **Members** show in its panel on the **Org chart**. From then on, each role's own page in Help says what it does next.
