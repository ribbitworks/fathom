# Flexible Data Model

- **ADR:** 0005
- **Status:** Accepted
- **Date:** 2026-10-30
- **Revised:** 2026-10-31, to link to [ADR 0006](0006-table-views-in-the-browser.md) for how tables are filtered and sorted; 2026-11-06, to add Note fields; 2026-11-08, to add Number fields; 2026-11-19, to say data classes, as Fathom does, rather than tiers; 2026-11-25, to add the value columns for Checkbox, Text, Date and Link to another table, and Checkbox fields; 2026-11-26, to add Text fields; 2026-11-27, to add Date fields, to name the required setting Required, and to keep Text fields to one line; 2026-11-28, to add Link to another table fields; 2026-12-01, to add proposals' owner column, to rename Link to another table fields Record, and to let a Record field on People, Features or Activities link to People or Features, seen only by roles that see both; 2026-12-02, to add Effort fields, and owner columns for projects, customers, milestones, releases and release streams; 2026-12-03, to add columns to Projects, Customers, Milestones, Releases and Schedules; 2026-12-04, to keep a person's position and manager flag by day, in a store the columns that change over time will share; 2026-12-04, to add the value column and tables for files; 2026-12-04, to add Files fields; 2026-12-05, to add link columns for milestones and release streams, and to hold links to every linkable table while refusing a Record field linking to any but People or Features; 2026-12-07, to take that refusal off, as removing a record of any linked table now takes private pages' links off and is refused while a value links to it; 2026-12-08, to drop the note that New column offers only People or Features; 2026-12-09, to add Lookup fields; 2026-12-11, to keep the values of People columns that change over time in the dated store alone

## Context

The [Domain Model](../design/domain-model.md#configuration-entities) records that Fathom has a fixed core of built-in tables, which users extend with their own fields and tables, and that every change records who made it. This ADR decides how that is stored and enforced.

Two earlier decisions constrain it. Every read goes through one data access layer that applies class checks, as [ADR 0001](0001-tech-stack.md) requires. The application's database role can only read and write data, and only reviewed migrations change the schema, as [ADR 0002](0002-libraries.md) requires, so a custom field can never become a new database column or index.

## Options

- **A JSON column on each table:** Each record holds its custom values in one PostgreSQL `jsonb` column. Simple to read and write, but PostgreSQL's foreign keys work only on columns, so links inside JSON cannot be enforced, and enforcing uniqueness needs an index for each field, which is a schema change.
- **A values table:** One table holds every custom value, one row per record and field.
  - **Columns:** One typed column for each field type, such as text, number, and date, plus foreign key columns for the record a value belongs to and the record it links to.
  - **Enforcement:** Fixed indexes and foreign keys, created by migrations, enforce links and uniqueness for every field.
- **Database tables created by users:** Each custom table and field becomes a real table or column. Ruled out by ADR 0002, since the application cannot change the schema.

## Decision

Custom fields and tables use a values table.

- **Field definitions:** Custom fields and tables are recorded as definitions in the database, as described in the [Domain Model](../design/domain-model.md#configuration-entities).
- **Values:** Each custom value is a row naming its field and holding its value in the column for the field's type.
- **Owner:** Each table that can have custom fields, such as people or features, has its own owner column with a foreign key, and custom records share one. A check makes sure exactly one owner column is set, and a record's values are deleted with it, so no value is left behind or attached to a missing record.
- **Links:** Each table that can be linked to, such as people, teams, or custom records, has its own link column with a foreign key, so a link cannot point to a missing record. A linked record cannot be deleted while links to it remain; people are already made inactive rather than deleted.
- **Uniqueness:** A value row for a field marked unique carries a flag. Each typed value column has a fixed partial unique index on the field and that column, limited to flagged rows, so the database refuses duplicates, including when two people save at the same time. Text is compared ignoring letter case.
- **Checked by the data access layer:** That a required value is present, since a missing value has no row for the database to check; that a value is in the column for its field's type; and that a link to a custom record points to the custom table its field names, since custom records share one column.
- **Access:** The data access layer leaves out every value from a field the user's classes do not cover, and so no one can filter or sort by such a field, since the order of results could reveal its values. Tables are filtered and sorted in the browser, over what each user receives, as [ADR 0006](0006-table-views-in-the-browser.md) decides.
- **Who changed what:** Read from the change history, custom values included, which records each change with the class of the field it changed, so a user sees only changes to data their classes cover. Changes made by setup or seed scripts are recorded as made by Fathom itself, not by a user.

| Setting the user sees | How it is enforced |
| --- | --- |
| Field type: Text, Number, Date, Duration, Effort, Checkbox, Choice from a list, Web link, Note, Person, Record, Calculated date, Calculated duration, or Lookup | A typed value column; Person and Record fields use the foreign key for that table, a Web link two text columns, its address and the text shown for it, and a Note one text column holding the note's Markdown. A calculated field holds no values: the field keeps how it works them out from the record's other fields. A Lookup holds none either: the field keeps the Record field it follows, by foreign key, the column it shows, and its Record field's linked table |
| Required | The data access layer |
| No two records can have the same value | The partial unique indexes |
| Identifier | Not shown; every record gets one automatically, as its primary key |

## What Is Built

Columns on People, planned hires, features, activities, proposals, projects, customers, milestones, releases and schedules can be of the types the [Domain Model](../design/domain-model.md#field-types) lists, stored and checked as follows:

- **Storage:** field definitions, and a values table with an owner column each for people, planned hires, features, activities, proposals, projects, customers, milestones, releases, release streams and private pages' rows, and these value columns:
  - **Built types:** a link column for choices, a typed address column and text column for web links, a text column for a note's Markdown, which is never empty, a numeric column for numbers, which also holds an Effort field's hours, a boolean column for a checkbox, which holds only a ticked box, since an unticked one has no row, a text column, never empty, for Text, and a date column for Date.
  - **Record:** a link column each to people, planned hires, features, projects, proposals, customers, milestones, releases, release streams, feature teams and activities. The server reads and writes them all, and a Record field may link to any of them, as the [Domain Model](../design/domain-model.md#tables-and-columns) sets out. Each table that becomes linkable later, such as private tables, adds its link column in its own migration.
  - **Its settings:** field definitions also hold the table a Record field links to, with its one-or-several kept as a choice field's is.
  - **Cycles:** they have no owner column, since they are worked out rather than stored.
  - **Files:** a value names a file in its own table, `files`, which holds its name, type, size and who uploaded it. Its bytes are kept apart, in 256 KB pieces in `file_parts`, uncompressed, set by hand in the migration since Drizzle can't say so, and checked by `packages/db/src/schema-files.test.ts`, so reading a table never reads a file and a large one is never held whole. A Files column takes several values, has a class of its own, and names no list. Clean-up gives up a file once no value, draft or private change names it, as the [Domain Model](../design/domain-model.md#tables-and-columns) sets out. Like a note, a file is held only by the values table, not by dated values. A Files column is never required, and a save may name only a file already in its cell or one its editor uploaded whole to that column.
- **Checks:**
  - **One owner:** exactly one owner column is set.
  - **One value:** each value row holds exactly one of a choice, a link, a note, a number, a ticked box, a text, a date, one linked record, or one file.
  - **Rows per column:** each chosen choice, each linked record and each file has a row of its own, and an index allows one link, one note, one number, one ticked box, one text, and one date for each record and column.
  - **Indexes:** each owner has a partial unique index for each kind of value, 220 in all, each holding only its own rows. Each table that becomes linkable adds eleven. Fewer, wider indexes would give the same guarantees, but these keep each one simple and small, at two costs that grow with each owner and kind of value: checking each one's condition when a value is saved, and the planner weighing each one's condition whenever it plans a read of the values table.
  - **Deleting:** a list or choice cannot be deleted while a column or value uses it, and a linked record cannot be deleted while a value links to it, so removing a record that others link to is refused as in use until their links are taken off, as a choice in use is. Deleting a Record column frees the records it linked. Private pages' links never stand in the way: they're removed with the record, since only a page's maker could take them off. Removing a record of any linked table does both, as the [Domain Model](../design/domain-model.md#tables-and-columns) sets out.
  - **When links are checked:** each link is checked when its change is saved, not statement by statement, so records that link themselves or each other are deleted with their own values. Drizzle can't say so, so the migration adding the link columns makes their keys deferred by hand; `packages/db/src/field-values.test.ts` fails if a later migration drops it.
  - **Settings:** a choice field names its list; every other field has a class of its own and no list. Only choice and Record fields take several values, and a Record field, and only it, names the table it links to: one of the eleven above, as `fields_type_settings` checks.
- **Dated values:** a person's values that change over time are kept in a table of their own, `dated_values`, one row for each person, column and day, or for each choice or linked record of a column holding several, in force until the next row of the same person and column.
  - **Which:** a person's position and manager flag, and their values in the People columns set to change over time (`fields.dated`), which the values table never holds; a manager's team name later, as [issue #218](https://github.com/ribbitworks/fathom/issues/218) sets out.
  - **The first value:** has no day, and holds from the start.
  - **Its value columns:** typed as the values table's are, with the same keys, so a choice or linked record still can't be deleted while a value uses it, and the links are deferred by hand the same way. A boolean holds No as well as Yes, since unticking from a day is a change, and a row holding no value empties its column from its day.
- **Classes:** every column but a choice column has a class of its own, since it draws on no list.
- **What a Record field links to:** a column on People, Features or Activities may link to any linked table, as the [Domain Model](../design/domain-model.md#tables-and-columns) sets out. Columns on the other tables link to no table yet. One linking to a table other than its own, such as People to Features, is left out, with its values, drafts and changes, for every role that doesn't see that table too, by each table's sight in [Roles](../product/roles.md#data-classes), so a link never names a record a reader may not see. The data access layer decides that where it decides which columns a reader sees, rather than giving such a column a class, since a class says how sensitive values are, not which records they name.
- **Telling values apart:** drafts and the change history keep a value as JSON, where a text and a note would both be a string. So a text is kept as an object holding its text, a date as an object holding its day, such as 2026-03-14, an effort as an object holding its hours, such as `{ "hours": 12.5 }`, so it is never taken for a number, a note as its Markdown, a Record field's records as an object naming their table, such as `{ "people": [id] }`, where choices are an array alone, and a Files field's files as an object holding each file's ID, name, type and size, so history can name a file once it is gone. Each value is read by its shape, which no other type's shares.
- **Links to people and planned hires:** each is a linked table of its own, with its own link column, so a Record field links to people or to planned hires, never both. A link to a planned hire that is filled shows the person who filled it, through the link a filled hire already keeps to its person, so no value moves.
- **Column order:** the order of a table's columns, built-in and added alike, is kept as one list of column keys for each table.

The other field types, uniqueness, and custom tables come later, in the Your Own Fields and Tables stage of the [Roadmap issue](https://github.com/ribbitworks/fathom/issues/398).

## Consequences

- **No schema changes at runtime:** Custom fields and tables need only rows, so the application's database role stays read and write only.
- **The database enforces links, owners, and uniqueness:** Required values, value types, and which custom table a link points to rely on the data access layer, with tests.
- **New built-in tables need a migration:** Adding a built-in table that can have custom fields adds an owner column to the values table, and one that custom fields can link to adds a link column. Custom tables share one column of each.
- **Reading a record takes a join:** Showing custom values means joining the values table, and filtering on several custom fields means one join each, which is acceptable at Fathom's scale.
- **Changing a field definition affects existing values:** Renaming a field is safe, but changing its type, making it required or unique, or deleting it must check or convert existing values first.
- **Snapshots keep values as they were:** A snapshot stores each custom value with the field's name and type at the time, so a later change to the field does not change the snapshot.
