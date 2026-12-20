---
title: "Org Chart Page"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/help/org-chart.md"]
last_updated: "2026-12-20"
---

# Fathom: Org Chart Page

The Org chart draws the organization as cards, by reporting teams or by feature teams. It sits in the sidebar's People section, after People.

[Org chart help](../../help/org-chart.md) describes it for the people who use it. [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Heading:** A switch beside the title chooses Reporting teams or Feature teams, only for roles that see feature teams; others see Reporting teams, and a person's details have no Feature teams section. The person found stays centred across it.
- **Controls on the left:** Search, the Draft menu, Teams, then the Views menu.
  - The Draft menu only chooses the view, for every reader: it has no filter and decides no drafts.
  - Teams shows only to those who change people, as [Roles](../../product/roles.md#what-each-role-can-do) sets out.
- **Controls on the right:** Show levels, zoom, and Fit to screen.
- **Views:** A saved view keeps the Draft choice, Reporting or Feature teams, Show departed, the levels shown and the team shown alone, by Fathom's own ID rather than an Employee ID. It keeps the day only when Keep this day is ticked, for a role that sees other dates, as [Tables § A view's day](../../standards/ui-conventions/tables.md#tables) sets out, and never the person found.
- **Date row:** As [People's date row](people.md#date-row) sets out.
- **The chart:** Fills a panel to the foot of the window, drawn top to bottom.

## The Chart

- **Finder:** Lists people, then teams; choosing a team finds its manager. A key such as #TEAM-2 finds only its record.
- **Shape:** Reports who manage nobody stack under the manager's left edge, with managers side by side to their right, so a large organization grows down.
- **Opening:** On the top two levels, unless [the last view](../../standards/ui-conventions/tables.md#tables) holds others or a team shown alone, fitted, but never enlarged past the cards' own size.

## Cards

- **A person's card:** The name in semibold, the position dimmed, and the name of any team they lead, after its colour's square, so a team's name appears once.
  - The position shows only to readers who see the Positions list's class.
- **Team band:** A card on a coloured team is topped by an 8-pixel band of its colour, and its line takes the colour. The band and lines carry the colour, and the square before the team's name repeats it.
  - A colour reaches down through the teams below until one has its own. The top card of a team shown alone has none, since the team above isn't drawn.
- **A manager's card:** Has Show only this team, and Hide or Show and its count of reports.
- **People who have left:** Left off the reporting chart, as People leaves them out, and shown with **Show departed**, last in the Views menu, each under the manager they last reported to, with a red Left box ([What the Views menu holds](../../standards/ui-conventions/tables.md#tables)). Only readers who see Personal details are offered it.
  - The server sends them only while Show departed is on, and otherwise only how many it would add, for the menu's count, so the access history records seeing them only then.
- **A manager who has left:** Stays on the chart while anyone current reports to them, up the chain, with a red Left box, for readers who see Personal details. The chart draws whom People lists, so for others the card is left out and its reports are drawn at the top, as anyone with no manager is. `hiddenWithoutDates` in `apps/server/src/data/listed-people.ts` holds the rule for both.
- **A person found:** Centred with a sea-blue ring, with hidden managers above opened.
- **Clicking a person:** Opens [Person details](people.md#person-details), with **Show timeline** as on People, keeping the card centred until the reader moves the chart. The timeline closes when another person's details open.
  - **A planned hire's card:** Opens the hire's details, the panel its People row opens, on both charts. It opens from its name, Enter on its name, or anywhere else on the card, the same ways a person's card does.
  - **A filled hire's card:** On a feature team, it opens the details of the person who filled it, for readers shown who that is. A filled planned hire's link does the same, as [A record's link](../../standards/ui-conventions/tables.md#the-address) sets out. Any other reader sees the hire as not yet filled, so its card opens the hire's details.

## Teams

- **Colour and name:** For those who change people, a team's dot opens its colours and its name opens a field. A name is a draft. One holding a hidden character is refused under the field as Plain text needed, without hidden characters, before anything is sent.
- **Colour:** From the palette releases use, once the team's name is approved. It is how the chart is drawn, not a detail of anyone, so it is no draft: it saves at once for everyone, is undone from its notification or by Cmd+Z or Ctrl+Z, and isn't in the change history.
  - A renamed team keeps its colour; one whose name is removed loses it.
- **Teams panel:** Lists every manager's team, named ones first.

## Drafts on the Chart

The views follow [The three Draft views](../../standards/ui-conventions/drafts-and-values.md#drafts), with marks of the chart's own.

- **A move:** Drawn under the new manager, with a light green, dashed copy in grey words left under the current one.
- **A draft from another day:** The card adds a From line, such as From Oct 1, 2026.
- **Live only:** Read only, without naming or colouring teams.
- **Drafted names and positions:** Drawn over the live one, dimmed and marked Live. Positions only for readers who see the Positions list.
- **Who sees which drafts:** Manager changes show only to readers who see Personal details. A planned hire's drafts, its drafted manager included, show only to readers who see the hiring plan.

## Planned Hires

- **Who is drawn:** Every hire not yet filled, for every reader, and each filled one whose person hasn't started, for readers who don't see Personal details. On Feature teams, a filled hire stays on the teams its allocations put it on until its person starts, for readers who don't see Personal details, as [Feature Teams](#feature-teams) sets out.
- **Card:** A placeholder with a grey dashed edge, after the people under its manager, named as its People row is, opening its details as [A planned hire's card](#cards) sets out. One with no name of its own goes by its position and ID, in grey italics, so it has no line for its position, unless a draft changes it. Where the name doesn't fit, the position is cut short, never the ID, with the whole name in a tip while it is cut.
- **Status:** A grey Planned, expected box with its month, never the day, except for a filled hire on Feature teams, as [Feature Teams](#feature-teams) sets out.
- **A hire whose manager hasn't started:** Drawn at the top until the manager starts, since the chart draws today.
- **A planned manager:** Heads their planned hires, a team that can be shown alone, but isn't in Teams until filled.

## Feature Teams

- **Where they're kept:** Here, rather than a page of their own or People, so team upkeep stays in one place.
- **Chart:** Each team hangs under its lead's card, or a card reading No feature lead, with those allocated to its work on the date shown under it, as [Feature team membership](../domain-model.md#feature-teams) sets out. Someone on two teams has two cards.
- **Drafts:** Each team is as the Draft view shows it, from one rule (`teamAsShown` in `apps/web/src/feature-teams.ts`) that the chart, the team's panel, the Feature teams menu, a person's Leads and the lead on Capacity's Features heading share. A drafted lead's card is marked added, and beside live the live lead it replaces hangs under it, struck through, unless still a member; each gives the day the change takes effect where that is not the date shown. A team a draft adds or removes is marked so on its lead's card, or its own. With drafts applied, a rejected draft is taken back, so the team shows as it is live. Live only marks no lead's card, since Live's dot on a person's name would read as their own removal waiting; a team's draft shows there on its name, whatever it changes, and in the Feature teams menu.
- **Planned hires on a team:** A hire's placeholder card, as under its manager, after the team's people. A hire leading a team heads it, its card a line taller for the team's name, and the team is drawn after those people lead, as a planned manager's team is on Reporting teams.
  - **Filled:** Approving a fill puts its person on the hire's teams. Until the person starts, a reader who doesn't see Personal details sees the hire's card there in their place, with its own Expected month, and its lead's card counts it among the members. For readers who see Personal details, the person's own card is on those teams; a filled hire still on a team, such as one leading it, has a grey box that reads Filled by and its person, then starts and their start date, in place of Planned, expected and its month, the same words as its line under Planned hires. The box takes at most two lines, and the card is a line taller for it: Filled by and the person on one line, a name too long for it cut short with an ellipsis before its comma, with the whole name in its tip; then starts and the day, kept whole, after it or on the second line where they don't fit. Any other reader sees the card as not yet filled, with its Planned, expected box.
  - **An earlier day:** The chart draws placeholders today and later only, since past plans aren't kept, so on an earlier day it leaves out a hire on a team, and draws a team a hire led then under a card reading No feature lead. The team's panel still lists the hire under Planned hires, as on any day.
- **Colours:** Chosen for each feature team from the same palette, and shown only on this chart, so they never meet reporting teams' colours.
- **Cards:** No Show only this team, and no naming or colouring of reporting teams.
- **Feature teams menu:** Replaces Teams, ending with New feature team. Each team is its draft's dot, then its colour's square, then its name, as [A coloured name](../../standards/ui-conventions/drafts-and-values.md#values) sets out.
- **Team panel:** Opens beside the chart, with Name, Colour, Feature lead, Members and, for a team with any, Planned hires. A change of lead is a draft from the date shown.
  - **Its ⋯:** at its top, as [A panel's menu](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out: Copy link, then, for those who change teams, Resubmit, the draft's Discard, and Remove feature team in red. The team has no row or card menu for it to repeat, so it offers what those would.
  - **Members:** read only, since allocations decide it: the people on the team on the date shown, by name. Planned hires, a row under it, lists the team's planned hires, each on two lines, with no Planned box, since the row's label says it; the card keeps its box.
    - **First line:** its name, or its position and ID in grey italics when it has no name of its own, then its key, such as #HIRE-12. Names and keys are plain text.
    - **Second line, small and dimmed:** Expected and its month, such as Expected Oct 2026; No target date; or, once filled, Filled by and its person, then starts and their start date, such as Filled by Fictional joiner, starts Feb 1, 2027.
    - **Order:** filled hires first, then by expected month, with no target date last.
    - **Filled:** who fills a hire, and the day they start, is named only to readers who see Personal details, since it reveals a reporting line to come; one with no start date reads Filled by and the person alone. Any other reader sees the hire as not yet filled, with its Expected month, as its card shows it.
  - **Feature lead:** a hire leading the team takes the same two lines there. The lead need not be among the members.
  - Feature lead's picker describes each person as People's Manager picker does, as [A choice with a description](../../standards/ui-conventions/entering-and-saving.md#choices) sets out.
  - Feature lead's picker, here and in New feature team, offers the planned hires the chart draws after people, under no heading of their own, one named by its position and ID in grey italics as everywhere else, each described by when it's expected, after its position, such as Software Engineer, expected Mar 2027, or, where its name is made from its position, by when alone, such as Expected Mar 2027 or No target date.
  - A hire the server would refuse on the date shown is turned off in the picker, greyed, with why in place of its description, as [Controls turned off](../../standards/ui-conventions/entering-and-saving.md#refusals) sets out: Can't lead before May 2027 for one not yet expected, and Drafted to be removed. The arrow keys still reach it, so a screen reader hears why, but it can't be picked.
  - Drafted to be removed comes from the hire's own removal draft, unless that removal was rejected, which keeps the hire, which only readers who see the hiring plan are sent, and only on today's chart, where hire drafts are read. On another date, or to another reader, such a hire is offered and refused, its refusal naming no draft: This planned hire can't lead a team.
  - A filled hire whose person hasn't started is still offered to a role that doesn't see Personal details, since the chart draws it, and taken as an unfilled hire is, from its own Expected month. Approving it has the hire lead until its person starts and the person from then, as approving a fill does, so nothing that role sees tells of the fill. A role that sees the fill is told to choose the person who filled it.
  - The server's refusal of a change to Feature lead opens its picker again on what was chosen, outlined in red, the choice in red in its box with the list finding it, and the reason under the row and at the head of the list, which covers the row's line; nothing is saved, as [A value refused](../../standards/ui-conventions/entering-and-saving.md#refusals) sets out. Esc puts the row back.
  - A draft making someone the lead gives the day they start to lead, where that is not the date shown.
  - On any date but today, Name and Colour can't change and the team can't be removed, since they take no date.
  - A lead is chosen from anyone who hasn't left, a planned hire included.
  - Readers without Personal details plan by month, from its first day, and aren't told when that day falls outside someone's employment. The Approver is told.
- **New feature team:** a panel with Name and Feature lead alone; the team's members come from allocating people to its features and activities.
- **Who sees what:** Those who only see feature teams can't change anything. Those who see the chart but not people see teams as approved.

## Other Dates

The [date row](people.md#date-row) sets which dates each role reaches.

- **Who changes what:** Feature teams change on a later date for those who edit them, and on an earlier one only for those who may change Personal details. Managers change on an earlier date for those who may change Past managers, and on a later one, as a planned reorganization, for those who may change Future reorganizations too. Others see the date read only, as approved.
- **Managers on an earlier date:** A change replaces the person's current line, so it works only while that line was in force then ([issue #120](https://github.com/ribbitworks/fathom/issues/120)). Drafted managers are drawn as they would be then. The change history and Drafts give the earlier date as the line's new date.
- **Without Personal details:** Teams show neither members yet to start nor those who have left, and no disband date.
