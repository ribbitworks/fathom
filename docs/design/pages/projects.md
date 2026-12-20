---
title: "Projects Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/projects.md"]
last_updated: "2026-12-19"
---

# Fathom: Projects Page

Projects holds the plan's projects, proposals, customers and milestones, each on its own tab. It sits in the sidebar's Plan section, after Overview; those who only see the plan see it read only.

[Projects help](../../help/projects.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Tabs:** Projects, Proposals, Customers and Milestones, on the heading's line and kept in the address. Each tab keeps saved views of its own.
- **Table | Timeline:** after the tabs, on a tab with a column marking a timeline the reader sees, such as a date on Projects and Milestones, as [A table's timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out. Changing tab goes back to the table.
- **Each tab:** a table edited like People's, as [People](people.md) sets out.
- **Names:** projects and proposals follow [Links to Records](../../standards/ui-conventions/pages-and-panels.md#links-to-records).
- **Show on Features:** a project's row menu, and a proposal's while it names a feature, opens [Features](features.md) filtered to its features.
- **Customers' columns:** Name, Description, Notes, then Projects, Proposals and Features, in the order its details run.
  - Projects, Proposals and Features are read only, worked out from the links the other way: the projects and proposals naming the customer, and every feature it gets or asks for, naming it directly, needed by one of its projects or proposed by one of its proposals.
  - Each lists records as [Several records in a cell](../../standards/ui-conventions/pages-and-panels.md#links-to-records) sets out, and is searched, sorted, filtered, broken down by Metrics and exported as any such column, drafts included as the Draft menu shows them.
  - Features shows only to those who see features.
- **Show all features:** a customer's row menu opens [Features](features.md) with its `customer` filter, for those who see features.
- **Remove:** turned off while another record names the one in the row, with a line naming the first and counting the others, such as "P-2001 Crane Control names this customer." or "P-2017 Depot Operations and 1 other name this customer.", as [Controls turned off](../../standards/ui-conventions/entering-and-saving.md#refusals) sets out:
  - **A customer:** while a project, proposal or feature names it.
  - **A proposal:** while a project names it.
  - **A project:** while an activity names it, or while it has a milestone whose removal was rejected, since its Approver kept it: "An Approver kept the milestone Kickoff." Its other milestones are its own, and go with it.
  - **Drafts:** one drafted to be removed no longer counts, unless the removal was rejected, since it stays until its draft is discarded or sent again. The server still refuses a removal another draft makes untrue meanwhile, or one a record the role can't see makes, naming only what the role sees.
- **Show on Milestones:** a project's row menu opens the Milestones tab filtered to it.
- **Activities column:** for those who see features, names each project's activities on one line, cut short, every name in its tip; read only, since an activity moves on [Activities](activities.md).
- **New:** a form in the side panel; Project starts as the one the table is filtered to. Add shows the record's details at once, as [A page's New form](../../standards/ui-conventions/entering-and-saving.md#entering-data) sets out.
- **Added columns:** each tab's own, after its built-in columns, added with New column at the right of the heading, for those who edit the plan and see people, in the shared column dialog, with New list last in a choice column's List picker. At 100 added columns, drafts included, New column is turned off, with the reason naming the tab's table, such as "The Projects table holds at most 100 added columns.", above the table. It counts only the columns the reader's role sees; the server counts every one, and its refusal shows at the foot of the column dialog.
  - **Like Features' and Activities':** searched, sorted, filtered, broken down by Metrics, exported and drafted as any added column, and filled in each New form.
  - **Effort columns:** shown in the units Effort is, as [Units](../visual-design.md#components) sets out. A tab reads the conversions only once its table, or one its forms add to, has one.
  - **Team size and end date:** a Calculated team size or end date is offered on Proposals, which has an Effort of its own, and on Projects once its table has an Effort column, and only to readers who view the planning settings, who alone see them, as [Calculated columns](../visual-design.md#components) sets out. Customers and Milestones have no Effort to use, so never offer them.
  - **Approval:** by those who approve the plan, with any list made with New list; approving a record with a value in a column only drafted to be added approves the column too.
  - **Links:** a column's link opens its tab with the column's menu open.

## Record Details

- **Milestones:** each has a panel of its own: Name, Project, Due and Customer delivery, then Discussion, under Details, then Columns, the added ones. A project's panel lists its milestones, each a link to its panel, with Add milestone and Show milestones under them. Show milestones opens Projects' Milestones tab with the project's alone, from beside Features too, for a role that opens Projects. For any other, Show milestones isn't offered and each milestone is named without a link.
  - **The dialog:** Add milestone and a milestone's Edit… open one dialog: Name, Due and Customer delivery, then, under Columns, those added to Milestones, drawn as the dialog's own fields. Where they don't fit the window, they scroll and the buttons stay in view. Leaving it with anything changed asks first.
  - **Notes:** a Note column isn't in the dialog, since a note opens in a side panel. While a required one is empty, the dialog's main button is turned off, saying notes are added on the Milestones tab.
- **A new milestone's project:** the Milestones table's empty row's Project picker offers New project, which fills the row with the project once added, as [Adding from a picker](../../standards/ui-conventions/entering-and-saving.md#choices) sets out. A saved milestone's project can't change.
- **A project:** Name to Next delivery, then Discussion, under Details, then Columns, the added ones, then Milestones and its scope history.
- **A project's dates:** come from its milestones, so they have no pencil.
- **Linked records:** customers, proposals and milestones open in their own tab's panel; features open on [Features](features.md).
- **A customer:** Name, Description, Notes and Discussion under Details, then Projects, Proposals and Features under Commitments, drawn as a feature's details draw its customers and commitments: links one to a line, ID first, None when empty; then Columns, the added ones. Features shows only to those who see features. The owner chose this on 2026-11-24 over a customer-only layout with each project's next delivery and features nested under it, which an earlier mockup showed.
- **Adding a customer from Customers:** a project's and a proposal's Customers picker offers New customer, in its panel and in its table's cell, as [Adding from a picker](../../standards/ui-conventions/entering-and-saving.md#choices) sets out. A feature's pickers on [Features](features.md) do the same.
- **Activities:** for those who see features, a project's Activities row lists them one to a line, folded past the first five, each opening on [Activities](activities.md), or None. An activity a draft adds to the project, or takes from it, carries that draft's mark, as the Draft view shows it, as a milestone does in Milestones.
  - **Show on Activities:** whenever the project has an activity, the row's name, Activities, is a link opening Activities filtered to the project, read as "Activities, show on Activities"; the project's ⋯ menu, on its row and in its details, offers Show on Activities too, whenever the link shows.
  - **Add activity:** under the list for those who edit features, opening New activity stacked under the project's details, on Projects, with the project set, as [Adding from a record's details](../../standards/ui-conventions/entering-and-saving.md#choices) sets out; once added, the details list it, and focus goes back to Add activity.
- **A proposal:** Name to Effort, then Discussion, under Details, then Columns, the added ones.
- **A proposal's Effort:** after Features, in its table and its details, shown to all who see the plan. Left empty, its features' total stands in, in grey italics, as [Values Fathom fills in](../../standards/ui-conventions/drafts-and-values.md#values) sets out: sorted, filtered, found, added up by Metrics and used by a team size or end date as one typed. Features with no effort aren't counted, and with none, Effort is empty.
  - **Filled in:** its tip in the table, and its value in the details, say where it comes from, as the line under a typed one does, such as Features: 2,000 hours. The table's tip names each feature's effort on the line after; the details' value names them in its own tip.
  - **Typed:** shown plainly, with the features' total in grey under it in the details, such as Features: 222.5 person-days, its tip naming each feature's effort in the same unit, such as Mobile Approvals 70, Voice Notes 152.5. The field's × clears it back to the total.
  - **Drafted over the total:** where a draft types one over an empty live Effort, the details' Live line shows the features' live total in its place, in the same words and tip, with no line under it.
  - **Drafted over a typed one:** the Live line shows the live typed Effort, with no features' total.
  - **Metrics:** counts proposals at first, rather than adding up Effort as Features does.
- **A proposal's Features:** in its details, Choose features and New feature sit under the list, in place of the row's pencil, as [Actions on a list in a panel](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out. Choose features opens the picker the pencil opened. New feature, shown only to a role that may add features, opens the New feature form stacked under the details; the feature is added as a draft and linked as a draft of the proposal that uses it, so the two are approved together. The proposal's Features cell offers New feature in its picker too.
  - **Show on Features:** whenever the proposal names a feature, the row's name, Features, is a link opening Features filtered to the proposal, read as "Features, show on Features", as the proposal's ⋯ menu's Show on Features does.

### Scope History

- **Where:** at the end of a project's and a proposal's panel, as [History](../../standards/ui-conventions/pages-and-panels.md#history) sets out.
- **Who sees it:** roles that see features, since it lists them; the server gives any other role none.
- **A row:** the feature, Added or Removed with the day drafted, and a proposal removal's reason.
- **The day drafted:** the day that feature's own change was last drafted for others to see, or saved privately by the reader, so other changes in the same draft don't move it, and it stays the same once approved.
- **Never undone:** a row is never struck through or removed.
- **Reason:** nothing asks for one on removal; a drafted removal has a pencil to add it in place.

## Planned

- **Projects timeline:** each project on the [shared timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines), from first to last milestone.
  - Milestones are diamonds, hollow while to come; the last is red when its work ends later or isn't staffed.
  - Its features and activities show under it, as in Capacity's Work.
