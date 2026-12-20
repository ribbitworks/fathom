---
title: "Features Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/features.md"]
last_updated: "2026-12-20"
---

# Fathom: Features Page

Features lists the plan's features in one table, with a board as a second way of showing them. It sits in the sidebar's Plan section, after Projects.

[Features help](../../help/features.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Heading:** Table | Board beside the title, kept in the address, with Timeline after Board, from Start cycle, Target cycle, Release, Needed by or any other column marking a timeline the reader sees ([A table's timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines)); at the right, New column for those who edit features and see people, then New feature, whose Add shows the feature's details at once, as [A page's New form](../../standards/ui-conventions/entering-and-saving.md#entering-data) sets out. At 100 added columns, drafts included, New column is turned off, with "The Features table holds at most 100 added columns." above the table. It counts only the columns the reader's role sees; the server counts every one, and its refusal shows at the foot of the column dialog.
- **A customer's features:** a page filter, kept in the view and the address as `customer`, showing the features the customer gets or asks for: those naming it, needed by one of its projects or proposed by one of its proposals, as the Customers tab's Features column lists them.
  - Its pill names it, such as For Bluefin Harbour Authority, before the column filters' pills, which narrow it further. Its × takes it away, as Clear all does.
  - Save view names it under Filter. A customer the reader isn't sent is left out, and the page shows every feature.
  - A customer's Show all features, on Projects' Customers tab, opens it.
- **The table:** edited like People's, as [People](people.md) sets out.
- **Remove feature:** turned off while a project needs the feature or a proposal proposes it, with a line naming the first, such as "P-2001 Crane Control names this feature.", as [Projects § Layout](projects.md#layout) sets out for every record others name.
  - **Allocations:** turned off first while the feature has any, with "This feature has allocations, so it can't be removed. Cancel the feature instead.", as the server checks them first. Staffed, sent to all who see the feature, stands for them.
- **Details:** grouped under Details (Name to Notes, then Discussion), Customers and commitments (Customers, Projects, Proposals), Planning (Priority to Staffed), then Columns, the added ones.
  - The table starts its columns in the details' order, so the two read alike.
  - Customers are the feature's own; its projects' and proposals' customers are reached through their links, not repeated.

## Columns

- **Order:** Name, Status, Description, Notes, Customers, Projects, Proposals, Priority, Needed by, Effort, Size, Risk, Release, Start cycle, Target cycle, Feature team, Team size, Staffed, then added columns.
- **Release:** read only, following from the target cycle; Later is its empty value. In the details, it links to the release's schedule on [Releases](releases.md).
- **Record columns:** an added Record column links to any table the [Domain Model](../domain-model.md#tables-and-columns) lists. In the details, a linked feature, project or proposal opens its details here, beside Features, and any other record opens on its own page, such as a person on [People](people.md). A column linking to another table, such as People, is left out, with its values, for roles that don't see that table, as the [Domain Model](../domain-model.md#configuration-entities) sets out. [Roles](../../product/roles.md#who-sees-which-people) sets out which linked people each role sees.
- **Feature team:** a Planned or In progress feature with none shows No feature team, as a [warning on a value](../../standards/ui-conventions/drafts-and-values.md#values). It is changed only by those who edit feature teams, who alone see it in New feature; the server refuses others' changes and their discarding of such a change.
- **Colour:** no column. A feature's colour, its own or else its feature team's, is the square before its name in the table and in its details' title; in the table, a feature with none keeps the square's place, so names line up. In the details, a Colour row under Feature team names that colour, such as Teal, after its square, however it is set; a feature with no team and no colour shows None. Its menu offers the palette, then the team's colour, named by its colour under a Feature team heading, or No colour for a feature with no team or a team with none. Those who edit feature teams and see features change it from the pencil, with the colour menu a team's Colour row opens, once the feature is approved; it is saved at once with no draft, undone from Undo in its notification or by Cmd+Z or Ctrl+Z. New feature has a Colour field after Feature team for them alone, naming the chosen feature team's colour, or None, until one is chosen; the draft keeps it, and approval gives it to the feature.
- **Start cycle:** the cycle work starts in, chosen from the target cycle's schedule up to the target cycle, or from every schedule while the target is empty. Empty, it is filled in with the target cycle, in grey italics in the cell and the details, as [Values Fathom fills in](../../standards/ui-conventions/drafts-and-values.md#values) sets out: its tip in the table, its value in the details, and a drafted start's Live line say where it comes from, such as Target cycle: Platform: 27.1. Sorting, filtering, searching and exporting take the cycle shown, since a reader can't tell it from one that is set.
  - **Order:** a start after the target is refused, under the column changed: "Target cycle is before the Start cycle." for a target moved before the start, or "Start cycle is after the Target cycle." for a start pasted after it, since the picker doesn't offer one. The server refuses it too, and a start in another schedule than the target's.
  - **Releases:** the feature counts as in every cycle from its start to its target, so a release's rules, such as a retired schedule or a change of cycle length, cover its start as well.
- **Team size:** read only, worked out with the shared team-size rule from Effort, with the buffer, over the whole months from the start cycle's first month to the target cycle's last, each worth the planning settings' hours a month after focus, to one decimal. Empty without Effort or a target cycle.
  - **Its tip:** the span, months, hours and buffer, such as "Apr 2027 to Sep 2027: 6 months at 128 h a month each. Includes a 10% buffer", leaving out the buffer at 0%.
  - **Who sees it:** only readers who view the planning settings, since its figures show them; the plan's choices carry the settings to them alone.
- **Staffed:** read only; for Planned or In progress features, Yes when any allocation gives them a month, a planned hire's included. It is empty for other statuses, so Not staffed is a plain filter. While only allocations' drafts make it differ from live, it has their dot, as [another record's draft](../../standards/ui-conventions/drafts-and-values.md#drafts) does.
- **Customers:** changed only by those who change the plan, who alone see it in New feature; the server refuses others' changes and their discarding of such a change.
- **Projects and Proposals:** changed only by those who change the plan; New feature doesn't offer them.
  - A change drafts the project or proposal, so the feature's row isn't marked.
  - In the cell and in the feature's details, a project or proposal a draft adds has the draft's dot, and one it takes away has the dot and is struck through, as [A part a draft adds or removes](../../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
  - Those drafts are decided on Projects, where they are drafts of the project or proposal, or with the Draft menu's Approve; the cell has no menu of its own, as no table's cell does.
- **Adding from a picker:** For those who change the plan, a feature's Customers, Projects and Proposals pickers offer New customer, New project and New proposal, as [Adding from a picker](../../standards/ui-conventions/entering-and-saving.md#choices) sets out.
  - A new project or proposal names the feature as it opens; a new customer is linked once added.
- **Added columns:** General lists only, with no class choice. A drafted one can be filled straight away, and is approved with the features filled in it, as [Drafts that use drafts](../domain-model.md#drafts-and-approval) sets out.
  - Remove column shows only to those who may also change features.
  - An added Effort column shows and is typed in the units Effort is, as [Units](../visual-design.md#components) sets out. Metrics offers it under Measure, but opens on Effort.
  - A Calculated team size or end date follows the same team-size rule as Team size, and uses Effort or an Effort column, with the feature's Start cycle, Target cycle, Needed by, or its added dates and lookups, as [Calculated columns](../visual-design.md#components) sets out. Like Team size, only readers who view the planning settings are offered them or see them.
- **New list:** last in a new choice column's List picker, under a line, it shows List name and Choices, the rows a list's panel has: each choice typed in the empty row that starts with +, or several pasted one to a line, a description after a tab, and Remove in a choice's ⋯, or Delete on its row, to take it out.
  - Both are needed: Name needed under List name, Choices needed under Choices; and under Choices, a choice typed twice says Another choice has that name.
  - The list is drafted General with the column, in one change, as [Roles](../../product/roles.md#columns-and-saved-views) sets out.

## Grouping

- **Default:** one list, with no grouping.
- **Group by:** None, Cycle, Release, Needed by and every column holding choices, Customers, Projects and Proposals included, with Then by as [Tables](../../standards/ui-conventions/tables.md#tables) sets out.
- **By Cycle:** every schedule together, in their order, each cycle headed with its schedule and name, then Later for features with no cycle.
- **By Release:** each schedule's releases by date, headed with the schedule, release and Ships on, then its cycles in no release, such as Platform: Not released yet, then Later.
  - A heading counts its features, not their effort. A release no feature targets has no heading.
  - A feature whose draft moves its target cycle is grouped by the draft.
- **By Needed by:** earliest first, then No date.
- **Order:** each grouping's headings can run the other way, latest first, Z to A or in reverse list order, with Later or the heading for none first, on the table and the Board alike, as [The groups' order](../../standards/ui-conventions/tables.md#tables) sets out.

## Features Board

- **What it is:** the [Roadmap](../../product/domain.md#planning-terms), drawn as [Boards](../../standards/ui-conventions/dates-timelines-and-boards.md#boards) sets out.
- **Read only:** nothing on the board can be changed.
- **Done and cancelled:** the board leaves out features whose status means Done or Cancelled, by months and by a schedule's cycles alike. **Show done and cancelled** in the Views menu, offered only on the board and counting them, adds them back; the address and a saved view keep it. The table shows every feature.
  - **Metrics and Export:** like Show retired on a table, the choice sets the view's records, so the count, Metrics and Export cover only the features it leaves in. The Columns choice is the Board's layout, so it narrows none of them.
- **One view:** table and board share the page's controls and view. A saved view keeps the Board's columns, card choices and whether it shows done and cancelled features, but not which shows or the month or cycle the Board starts from.
- **Columns:** chosen in a Columns menu of two groups. Under Months: All schedules, the default, or one schedule, whose features alone then show. Under A schedule's cycles: each schedule. The button names the choice, such as Columns: Months, Field Apps or Columns: Platform cycles.
  - **Months:** one column a month, as many as fit, then No date. The months run from 12 months back to the latest month any feature shown is needed by, a year ahead at the least.
    - **One schedule:** only features whose target cycle is in that schedule show, those with no target left out. A feature a draft moves to another schedule shows under the schedule its draft names, with its Live copy where its month differs.
    - **Metrics and Export:** they count the view's features, as its search and filters choose them, not only those the Board shows.
    - **Placing features:** a feature sits in the month it is needed by, including a month that has passed; one needed before the first month is not on the board.
    - **Headers:** a header names the month; this month's is underlined in red.
  - **A schedule's cycles:** as many as fit, then Later with every uncycled feature. A header shows its release in the release's colour, then the cycle and its days; the current cycle's header is underlined in red.
  - Columns show no size totals.
- **Strip:** the Columns and Card buttons start the [timeline strip](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines). By months it names quarters, such as Q1 2027, and ‹ and › step a quarter; by a schedule's cycles it names each cycle, and ‹ and › step a cycle.
  - **Where it opens:** the month or cycle gone to, by opening the board, Today, choosing in the strip, or ‹ or ›, is the second column, so the one before it stays in view; it is the first only where one column fits. The strip's period holding it is filled with the accent colour.
  - **Views menu:** the board's Views menu leaves out the sort, units, and hidden, frozen, moved and widened columns, since the board orders its own cards and lays out no columns; they stay in the shared view.
- **Cards:** name, key, status and priority, [Size and Risk marks](../../standards/ui-conventions/drafts-and-values.md#values), Needed by, and Not staffed, but no customers.
  - **Not staffed:** has its allocations' drafts' dot where they make it, as the table's Staffed does.
  - The Card menu chooses which show.
- **Rows:** Group by offers the table's choices except Cycle, starting at None, with no Then by.
- **Card order:** priority, month needed by, status, customer count, then name, with empty values last.

## Planned

- **Moving cards:** dragging or Alt and arrows drafts a new cycle or row value; Live only stays read only.
  - Refused for multi-value or derived columns, and for features with allocations, Done or Cancelled.
- **Moving a card to another month:** changes its Needed by.
- **On track or Late:** on staffed cards, with forecasting.
