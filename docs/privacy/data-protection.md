# Fathom: How Data Is Safeguarded

**Last updated:** 2026-12-05

- **Classification:** All data has one of three classifications: General, Personal or Confidential.
- **Permissions:** Permissions control which classifications a user can see and change.
- **Roles:** A role is a set of permissions. Each user is given one or more roles.
- **Enforcement:** The server checks permissions on every request, and never sends data a user's role can't see.
- **Private pages:** A page a person makes for themselves is read only by them, never by anyone else through Fathom, an Administrator included.
- **Files:** A file attached to a record is opened only by those who see it in the record's column, and one on a private page only by its maker. A removed file is deleted from the database once nothing names it, but backups taken before then keep it until they're deleted.
- **Messages:** A record's discussion is read only by those who see the record, and a person's or planned hire's only by those who also see Personal data. Reading a person's discussion is recorded once a day for each user and person, as is listing a mention in one. A mention names an account by its name alone, never its email address.
- **Histories:** The change history records every change, with who made it and when. The access history records sign-ins, changes to accounts and roles, and views of Personal or Confidential data, at most once a day for each user. Opening a person's file is recorded once a day for each user and person. Every message's words stay in the change history. Neither can be changed through Fathom.
- **Approval:** Changes to the plan and to people's details stay drafts until a role allowed to approve them approves them.
- **Exports:** Exporting Personal or Confidential data asks for confirmation, and the export is recorded in the access history. Accounts' names and email addresses are treated as Personal when exported, though every role that sees accounts sees them, and a draft's What changes and Reason as every class the exporting role sees, since they can name any detail a draft changes.
- **Encryption:** Browsers connect to Fathom over HTTPS. The database isn't encrypted at rest, as the [Security Plan](../security/security-plan.md) sets out.
- **Outside services:** Fathom sends no data to outside services, as the [threat model](../security/security-plan.md#information-disclosure) sets out.
- **Development:** Fathom is developed and tested with fictional data only.

The [Security Plan](../security/security-plan.md) and [Roles](../product/roles.md) give the details.
