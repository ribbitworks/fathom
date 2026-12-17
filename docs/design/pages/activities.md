---
title: "Activities Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/design/pages/features.md", "docs/help/activities.md"]
last_updated: "2026-12-16"
---

# Fathom: Activities Page

Activities lists the work releases and projects need that isn't a feature, such as release testing or data migration, in one table. It sits in the sidebar's Plan section, after Features, for every role that sees features.

[Activities help](../../help/activities.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares, and [Domain Model](../domain-model.md#activity) what an activity is.

## Layout

- **Heading:** the title, with no Board, and Table | Timeline beside it, from Release, Start, Needed by or any other column marking a timeline the reader sees ([A table's timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines)); at the right, New column for those who edit features and see people, then New activity.
- **The table:** the shared table, edited as Features' is, with its search, Draft menu, Group by, Views, Metrics and Export.
- **Remove activity:** turned off while the activity has allocations, with "This activity has allocations, so it can't be removed. Cancel the activity instead.", as [Features](features.md#layout) sets out for a feature.
- **Details:** grouped under Details (Name to Notes, then Release and Project, then Discussion), Planning (Priority to Staffed), then Columns, the added ones. The table starts its columns in the details' order.
  - **Release and Project:** links, with their pencils, as a feature's Release and Projects: the release, named with its schedule, opens its schedule on Releases; the project, its Project ID first and dimmed, opens its details on Projects.
  - **Record columns:** a linked feature opens its details on [Features](features.md), a linked person opens theirs on [People](people.md), and any other record opens on its own page. A column linking to another table is left out, with its values, for roles that don't see that table. [Roles](../../product/roles.md#who-sees-which-people) sets out which linked people each role sees.
- **Built as Features is:** the page is Features' page with another tab of the plan, sharing its record actions, details and New form; activities come with the plan's read.

## Columns

- **Order:** Name, Status, Description, Notes, Release, Project, Priority, Start, Needed by, Effort, Size, Risk, Feature team, Team size, Staffed, then added columns.
- **Added columns:** Activities' own, added with its own New column in the shared column dialog, with New list last in a choice column's List picker, and approved by those who approve features. An added Effort column, and a Calculated team size or end date, are as on [Features](features.md#columns), an activity's Start and Needed by being the months of its own that a calculation can use. At 100 added columns, drafts included, New column is turned off, with "The Activities table holds at most 100 added columns." above the table. It counts only the columns the reader's role sees; the server counts every one, and its refusal shows at the foot of the column dialog.
- **Shared with Features:** every column but Release, Project and Start is Features' own, drawn by the same code, with the same rules, such as No feature team for a Planned or In progress activity with none.
- **Colour:** as a feature's: its square before its name in the table and the details' title, named in the details under Feature team and in New activity, and changed by those who edit activities.
- **Start:** the month work starts, typed and shown as Needed by is, such as Apr 2027, counting from the month's first day. It has no default, since an activity follows no cycle and a default would make up a plan.
- **Team size:** read only, worked out with Features' shared team-size rule from Effort, with the buffer, from the Start month's first day to the activity's end, to one decimal. Empty without Effort, Start or an end.
  - **Its end:** as Allocations reads it, by one shared rule: the end of its Needed by month, else its project's last milestone, else the end of its release's last cycle. Over whole months it counts months at the planning settings' hours a month after focus, and to a milestone's day it counts working days at a day's hours after focus.
  - **Its tip:** the span, which end it is, and the months or working days, hours and buffer, such as "Jan 2027 to May 2027 (Needed by): 5 months at 128 h a month each. Includes a 10% buffer".
  - **Who sees it:** only readers who view the planning settings, as on [Features](features.md#columns).
- **Staffed:** read only, as a feature's is: for Planned or In progress activities, Yes when any allocation gives them a month, a planned hire's included.
- **Release and Project:** exactly one is filled.
  - **Release:** names a release with its schedule, such as Platform: Harbor 1, as a cycle is named.
  - **Project:** names a project with its Project ID first, as Features' Projects does.
  - **Moving:** choosing a value in the empty one moves the activity there, as a draft, and clears the other.
  - **Clearing:** clearing the filled one is refused under the row, as any refused value is: "Choose a release or a project".
- **New activity:** the shared New form, with Release and Project as two pickers, neither marked required. On Activities filtered to one project or one release, it starts with that one, as Add activity in its details does; what it starts with isn't anything entered, so Cancel closes it without asking. Add with neither, or both, is refused under Release, with focus there, and nothing is sent: "Choose a release or a project", or "Choose a release or a project, not both". Add shows the activity's details at once, as [A page's New form](../../standards/ui-conventions/entering-and-saving.md#entering-data) sets out.

## Grouping

Group by offers Needed by and each column of choices: Status, Release, Project, Feature team, Priority, Size, Risk, Staffed and the added choice columns, with Then by. Grouped by Release, a project's activities fall under its empty heading, and the other way round.

## Planned

- **A project's or release's list:** Total effort under it.
- **Duplicate…:** in an activity's row menu and details, with duplicating features.
- **A Board of activities** is later.
