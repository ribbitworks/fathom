# Table Views in the Browser

- **ADR:** 0006
- **Status:** Accepted
- **Date:** 2026-10-31
- **Revised:** 2026-11-02, for the metrics' breakdown, kept in the view; 2026-11-14, for saved views of every table, read apart from its rows; 2026-11-19, to note that TanStack Table is not adopted yet, and to say data classes, as Fathom does, rather than tiers; 2026-11-24, for the column the metrics add up, kept in the view; 2026-12-14, for shared views' names, unique only among those each saver sees

## Context

Every column of the People table needs searching, filtering, and sorting, built so that every table added later, and every kind of column, gets them too. What a table shows this way is its view.

Two earlier decisions constrain it. [ADR 0005](0005-flexible-data-model.md) requires that no one can filter or sort by a value their classes do not cover, since the order of results could reveal it. [ADR 0004](0004-ui-components.md) builds tables edited like a spreadsheet, such as People, on Mantine rather than on a grid or table library.

Each table's read already sends every row the user may see, leaving out every value their classes do not cover.

## Decision

- **In the browser:** Tables are searched, filtered, and sorted, and their metrics counted, in the browser, over the rows and values the user has been sent.
  - **Hidden values:** A value the user may not see is never sent, so it cannot be filtered, sorted, or counted by.
  - **The server:** It needs no query code for views.
- **Column kinds:** Each kind of column, such as text, date, or a choice from a list, says once how its values are searched, sorted, and filtered, and has one filter form and one description of its filter.
  - **A new table:** A table only lists its columns and how to read each one, so a new table needs no other work.
  - **A new kind:** A new kind adds those parts, which TypeScript requires it to.
- **The view in the address:** A table's search, filters, sort, the columns its metrics break down by and the one they add up are kept in the page address, so they survive reloading, Back undoes them, and a view can be shared as a link.
  - **Columns the user does not have:** Filters, sorts, and breakdowns on columns the user does not have, such as in a link from someone who may see more, are ignored.
- **Saved views on the server:** A saved view is kept on the server in the same form as the address, for one of the tables that keep views.
  - **Read apart:** It is read apart from the table's rows, so a change to the views never reloads the rows.
  - **Who receives it:** It is sent only to users who open its table's page and see every column it filters, sorts, breaks down, or groups by, and a personal view only to its maker.
  - **Columns:** Saving one on a column the user may not see is refused. Columns deleted since are ignored, as in the address.
  - **Names:** A shared view's name is unique, ignoring letter case, only among the table's shared views its saver sees, so a refusal never tells a saver that a view kept from them exists. The server checks it, holding a lock on the table's shared names, since the database can't tell which views a saver sees. Personal views' names stay unique for each maker in the database.
  - **In the address:** The address names the saved view the view started from, beside the view itself, so a link still shows what its sender saw.
- **Own code, not TanStack Table's:** [TanStack Table](https://tanstack.com/table), chosen for plain tables in ADR 0002 but not adopted yet, has its own filtering and sorting.
  - **Why Fathom keeps its own:** Tables edited like a spreadsheet are not built on it, and the logic it would replace is small.
  - **Plain tables later:** A plain table built on TanStack Table later can still take its filters and sort from the same view.

## Consequences

- **Fast and private:** Views change at once, without asking the server, and cannot reveal what a user may not see.
- **Every row is sent and drawn:** This suits tables the size the [Product Brief](../product/brief.md) expects. A much larger table would need its rows drawn a page at a time and the same view applied on the server, which is not built.
- **Searches are in the address:** What a user searches for, such as a name, stays in their browser's history and in any link they share. Request logs leave it out, as the [Security Plan](../security/security-plan.md#threats-and-mitigations) sets out.
- **The address is part of the interface:** Changing how a view is written in the address can break saved links, so later changes must still read the old form.
