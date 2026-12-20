---
title: "Releases Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/releases.md"]
last_updated: "2026-12-20"
---

# Fathom: Releases Page

The Releases page holds releases, their cycles and the schedules they belong to, drawn on a timeline over a table. It sits in the sidebar's Plan section, after Activities.

[Releases help](../../help/releases.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Tabs:** **Releases**, **Cycles** and **Schedules**, as [The Page Heading](../../standards/ui-conventions/pages-and-panels.md#the-page-heading) sets out, kept in the address.
- **Tables:** Each tab is the shared table, read only, with its own saved views and Export, as [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out. Releases, cycles and schedules are General, so a file is saved at once. Records change only in their side panel.
- **Timeline:** The [shared timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sits above the table and draws the schedules holding what it lists, in its order, apart from retired ones, so a search, filter or saved view narrows both.
  - **No records:** A tab with no records at all has no timeline, since it would show nothing.
  - **Nothing shown:** A view that shows none of the tab's records keeps the timeline, spanning every schedule's days with no rows, so the table doesn't jump.
- **Scrolling:** The timeline and table scroll on their own; the timeline grows to about half the window.

## Timeline

- **Time as the axis:** Each day is the same width, so schedules with different cycle lengths line up.
- **Lanes:** As [the release layer](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out. On the Releases tab, beside live adds a Live lane.
- **Drafted retirements:** A schedule drafted to be retired or restored is drawn as it is live. Its menu says so, such as Retired from No to Yes.
- **Names that don't fit:** Left out rather than cut short; hovering names each mark.
- **A schedule's end:** Its cycle lane stops there, with a short upright grey line.
- **Marks on each tab:** Ended cycles are faded on all three, the one exception to how [the past looks](../../standards/ui-conventions/drafts-and-values.md#values).
  - Releases: each release is a span over its schedule's faint cycles, with its diamond.
  - Cycles: named blocks, the current one bold.
  - Schedules: unnamed blocks, each shaded apart from the one before, and a line at the schedule's end, with no words, as its table and details give the day. An end after the timeline's last day draws no line.
- **Opening a record:** Every mark opens its record, on its own kind's tab.
- **Zoom, axis and scrolling:** as [The shared timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines) sets out.
- **Today:** a red line marks today, in Fathom's time zone, as [Application settings](administration.md#application-settings) sets out.

## Release Colours

- **Palette:** Ten theme colours: indigo, violet, grape, pink, red, orange, yellow, lime, green and teal. Yellow and red stay, since the Draft and Rejected marks always carry their word.
- **No colour:** Drawn in sea, the accent, which the palette leaves out.
- **Names:** Stay in the body's text colour, since some colours' text shades are hard to read on their tint.

## Releases Tab

- **Columns:** Release, Schedule, Ships on, Cycles, Features, Activities and Status. Features and Activities show only to those who see features; Activities names each release's activities on one line, read only, since an activity moves on [Activities](activities.md).
- **Rows:** One list at first, or grouped by schedule; shipped releases show only with **Show shipped**.
- **Added columns:** After the tab's own, as on Features, read only in the table. **New column**, before New release, adds one, for those [Roles](../../product/roles.md#columns-and-saved-views) sets out. At 100 added columns, drafts included, New column is turned off, with the reason, such as "The Releases table holds at most 100 added columns.", above the table. It counts only the columns the reader's role sees; the server counts every one, and its refusal shows at the foot of the column dialog.
- **New release:** For those who change releases. It asks for the schedule first, then the release's own values, then those in added columns, under Columns, and is turned off while no schedule takes new releases, with No schedule takes new releases now as a dimmed line above the table, so the heading stays one line.
- **Make a schedule first:** Under No releases yet in the table, a link opening the Schedules tab, only while there are no schedules, for a role that may add one, and not under Live only.
- **Remove release:** Turned off while an activity names the release, with a line naming the first, as [Projects § Layout](projects.md#layout) sets out for every record others name. Activities come with the plan, sent only to those who see features; for others the server's refusal stays.

## Release Details

- **Activities:** for those who see features, an Activities row after Features lists the release's activities one to a line, each opening on [Activities](activities.md), folded past the first five, or None, as a project's details do on [Projects](projects.md#record-details).
  - **Show on Activities:** whenever the release has an activity, the row's name, Activities, is a link opening Activities filtered to the release, read as "Activities, show on Activities"; the release's ⋯ menu, on its row and in its details, offers Show on Activities too, whenever the link shows.
  - **Add activity:** under the list for those who edit features, opening New activity stacked under the release's details, on Releases, with the release set, as a project's does on [Projects](projects.md#record-details); once added, the details list it, and focus goes back to Add activity; not in the Live view, on a release being removed unless its removal was rejected, or on a retired schedule's release.
- **Pencils:** Release, Ships on, Cycles and Colour, for those who change releases, as [Releases](../../product/roles.md#releases) in Roles sets out.
- **Columns:** Each added column's value has a pencil, and is changed in its place, as on [Projects](projects.md#record-details).
- **No pencils:** On a release in a retired schedule, or drafted to be removed.
- **Note:** Each release has one built-in note, and schedules have none. Those who see releases read it, and those who change releases write it.
  - **Opening:** The note opens in a panel beside the details, from a click anywhere on the Note row, or from **Add note…** in the row's menu while empty.
  - **Kept open:** An open note is kept in the address as [Kept in the address](../../standards/ui-conventions/tables.md#the-address) sets out.
- **Discussion:** A release's and a schedule's details end their Details with the Discussion row, as [A record's discussion](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out.

## Cycles Tab

- **Columns:** Cycle, Schedule, Starts, Ends, Current, Release and Features.
- **Rows:** One list at first, or grouped by schedule; past cycles and those after next quarter are hidden until chosen in **Views**.
- **No New button:** Cycles come only from their schedule.
- **Drafts:** A row is marked by the draft behind it, such as a change to its schedule's cycles.
  - **Two drafts:** Where that change and a draft of the cycle's own release both change a cycle that stays in that release, the menu names both drafts and credits the Release to the release's draft, whose dot, in its own state, marks the Release.
  - **Deciding both:** Approve and Reject decide both for a role that approves both, while the release's draft is waiting, published and needs no other Approver; otherwise they decide the change behind the row alone.
  - **Submit for approval…, Discard and Resubmit:** Act on the change behind the row alone, from its row or its details.
- **Duration:** Its pencil works as on a schedule's [cycles](#schedule-cycles).

## Schedules Tab

- **New schedule:** At the heading's right, for those who change schedules, as [Releases](../../product/roles.md#releases) in Roles sets out.
- **Columns:** Schedule, Current cycle, Cycle starts, Cycle ends, Features this cycle, Next release, Ships on, Cycle length and Schedule ends. Features this cycle shows only to those who see features.
- **Added columns:** After the tab's own, as on the Releases tab, with **New column** before New schedule, which asks for their values too.
- **Row menu:** Only **Retire** or **Restore** and draft actions; all else is in the panel. A schedule only drafted to be added offers **Discard draft…**, or **Discard private change** until it's submitted, in place of **Retire**, as any new record does.
- **Ended:** A schedule past its last day has an **Ended** box.
- **Retired:** Hidden until **Show retired**.
- **Draft marks:** A draft of a schedule's cycles or releases marks only the cells it changes, each in the state of the drafts that change it, whatever the schedule's own draft is.

## Schedule Details

- **Name pattern:** The pattern as typed, such as {YY}.{N}, then the current cycle's name, dimmed. Its pencil changes cycles from the current one, or from the first to come when none is current.
- **Schedule ends:** Its pencil opens the [End dialog](#end-dialog).
- **Columns:** Each added column's value has a pencil, as in a release's details.
- **No pencils:** Under Live only, or while retired; **Restore** is a retired schedule's only change.

### Schedule Cycles

- **Folding:** Starts at the current cycle and shows six, as [A long list](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out.
- **Duration's pencil:** **This cycle only…** or **This and later cycles…**, the second also changing names.

## End Dialog

- **Field:** One field, **Schedule ends**; left empty, the schedule keeps going.
- **Preview:** Once a day is typed, it counts the cycles in all and lists the last ones.
