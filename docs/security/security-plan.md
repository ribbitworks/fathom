# Fathom: Security Plan

**Last updated:** 2026-12-06

How Fathom guards against threats as it ships: its code, its container images and its Compose configuration. The machine, network, certificates, secrets and backups around it come from whoever runs it, as [Securing Your Environment](../operations/securing-your-environment.md) sets out. [How Data Is Safeguarded](../privacy/data-protection.md) covers who sees which data, and the [Security Policy](../../SECURITY.md) how to report a vulnerability.

## Threats and Mitigations

The threat model groups threats by STRIDE: spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege. It covers Fathom as it ships. Threats to the machine and network around it are for whoever runs Fathom.

### Trust Boundaries

The diagram shows where data crosses a trust boundary, each dashed box a boundary, and which groups of threats apply at each crossing.

```mermaid
flowchart LR
  user["User's browser"]
  admin["Whoever administers the machine"]
  subgraph windows["Windows 11, on a WSL2 host only"]
    subgraph machine["The machine: a Linux host, or a WSL2 distro"]
      subgraph edge["Edge network"]
        proxy["Proxy"]
      end
      subgraph appnet["Proxy to application network, no route out"]
        app["Application: access checks, sessions, change and access history"]
      end
      subgraph dbnet["Application to database network, no route out"]
        db[("Database")]
        migrate["Migration run"]
      end
      secrets[["Secrets and certificate files"]]
    end
  end

  user -- "HTTPS: spoofing, tampering, information disclosure, denial of service" --> proxy
  proxy -- "HTTPS passed through: spoofing the user's address" --> app
  app -- "Application role: elevation of privilege, tampering, repudiation" --> db
  migrate -- "Migration role, at start-up" --> db
  secrets --> app
  secrets --> migrate
  secrets --> db
  admin -. "Outside Fathom's control: reads data and secrets" .-> machine

  style windows stroke-dasharray: 5 5
  style machine stroke-dasharray: 5 5
  style edge stroke-dasharray: 5 5
  style appnet stroke-dasharray: 5 5
  style dbnet stroke-dasharray: 5 5
```

- **Browser to proxy:** HTTPS, over a network Fathom doesn't control. In Fathom's Compose configuration, only the proxy publishes a port.
- **Proxy to application:** The proxy passes HTTPS traffic on without decrypting it, and holds no certificate.
- **Application to database:** An internal network with no route out, which the proxy isn't on.
- **The machine:** Anyone with administrator access to the machine Fathom runs on can reach its data and secrets. Fathom can't prevent that.
- **Windows 11 with WSL2:** The distro runs in a virtual machine on Windows, which adds a boundary between Windows and the distro:
  - **Who can reach the data:** anyone who can sign in as the Windows user that owns the distro can open it as root with `wsl`, and Windows administrators can mount its virtual disk, which holds the database and secrets.
  - **How the port is reached:** WSL2's mirrored networking shares Windows' interfaces, so the proxy sees each user's own address, and the Hyper-V firewall decides which connections reach the distro. WSL2's NAT networking, whose port proxy would give every user Windows' address, isn't supported for running Fathom.
  - [Securing Your Environment](../operations/securing-your-environment.md#on-windows-11-with-wsl2) sets out what whoever runs Fathom must do about each.

### Spoofing

- **Signing in as someone else:** Passwords must meet the rules set in Application settings, and are hashed with scrypt, Better Auth's default. Each client address may try to sign in 5 times a minute, apart from in [development mode](#denial-of-service), and every refused sign-in gets the same answer. Accepted: there is no lockout for an account, and failed sign-ins aren't recorded.
- **Stolen or forged sessions:** Session cookies are Secure, HttpOnly and SameSite, and requests are checked against cross-site forgery.
  - **Session life:** each sign-in gets a new session, and a session ends after 30 minutes without use. A password change, an administrator's reset or a deactivation ends the account's other sessions.
  - **Accepted:** a session in use has no absolute end.
- **Guessable passwords:** Every password a person sets is refused if it is common or easy to guess, whatever Application settings say; this is not a setting.
  - **How it is checked:** zxcvbn-ts checks it against common passwords, words, names, keyboard patterns, and the person's own name and email address, and one scoring below 3, on its scale of 0 to 4, is refused.
  - **Generated passwords:** passwords Fathom generates aren't checked, since they're random; one from the default recipe scores at least 3.
- **First passwords and resets:** Whoever creates an account, or resets another's password, never chooses it: Fathom generates one from the recipe in Application settings and shows it once, so nobody knows another's working password. Until its user changes it, the server refuses every request but that change and signing out, and the new password must differ from the generated one.
- **Resetting a password:** There is no self-service reset; only administrators reset passwords, and each reset is recorded in the access history.
- **Posing as the proxy:** The application accepts connections, and the user addresses they name, only from the proxy.
- **Taking a colleague's name:** A user renaming themselves can't take a name another account has, ignoring letter case, and some invisible characters are refused. The access history shows each account's email address beside its name.

### Tampering

- **Injection:** Database queries are parameterized, output is encoded, and input is checked by shared schemas, which drop fields they don't name. A content security policy allows scripts only from Fathom's own files.
- **Stored content:** Web links accept only http and https addresses, never file or folder paths, and notes only an allowlist of formats, whose links lead only to such addresses or, by file name alone, to Help pages, which open inside Fathom.
- **Help's diagrams:** They are the one markup Fathom draws without sanitising it. They come only from SVG files in the repository, reviewed like any change, never from a user, and a test refuses a drawing holding a script, embedded HTML or an event attribute.
- **Misleading links:** Web link addresses holding sign-in details are refused, and so is link text holding control characters or marks that change which way text runs, since either could make a link seem to lead somewhere it doesn't. A Text column's values are refused for the same characters, so what is shown beside them can't be made to read as something else. A link opens in a new tab without telling the linked site which Fathom page it came from.
- **Formulas in exported files:** A value starting with =, +, -, @, a tab or a carriage return, other than a number, gets an apostrophe before it, so a spreadsheet shows it rather than running it as a formula, as [UI Conventions § Exporting](../standards/ui-conventions/tables.md#exporting) sets out for the file.
- **Uploaded files:** A file's ending picks its type, from images, PDFs and documents only, and its first bytes must match that type. Folders, control characters and marks that change which way text runs are taken out of its name.
  - **Downloads:** a file is always sent as an attachment: images with their image type, and everything else as plain bytes, with `nosniff`, no caching, and a content security policy that sandboxes it and runs nothing. Its name is sent encoded, so no character in it can end the header. Every file but an image is only ever downloaded.
  - **Image previews:** a PNG, JPEG, GIF or WebP file is drawn in Fathom's page by an `<img>` from that same address, so the same access check and `nosniff` apply, and the browser's image decoder draws it, which runs no script. Only those four types are drawn; SVG isn't a type Fathom takes. The server never decodes an image.
  - **Accepted:**
    - **No scanning:** Fathom doesn't scan files for malware, since a scanner needs updates from the internet, which its containers can't reach. A downloaded file is as risky as one sent by email.
    - **Office files:** Word, Excel and PowerPoint files are recognized only as zip files, so a renamed zip passes, though it is only ever downloaded.
    - **Photos:** they keep hidden details, such as where they were taken, as they were uploaded.
  - **Tests:** in `apps/server/src/file-uploads.test.ts` and `apps/server/src/file-downloads.test.ts`.
- **Framing and redirects:** Other sites can't frame Fathom's pages, and sign-in takes no address to send the user on to.
- **The audit log:** The database refuses the application's role any change to or deletion of the access history. The change history can only be added to, apart from marking a change published. The migration role, used only for upgrades, owns both.
- **The schema:** The application's database role can only read and write data, and a separate role changes the schema.
- **Record keys:** The database numbers each record itself, as it's added or drafted, and the application's role can only read key numbers, so a key is never changed or given again.
- **Random keys:** A private page's and a private row's keys are made only by a database function, as [ADR 0014](../adr/0014-random-keys.md) sets out. The application's role may call it but can't write, change or remove a key, so a key is never changed or given again.
- **Undoing:** Only the user who made a change can undo it, and not once anything it would change has changed again.
- **Dependencies:** Packages are installed from the lockfile exactly, and base images are pinned by digest and GitHub Actions by commit.
  - **Security fixes in images:** image builds also install the operating system's security fixes released by `FATHOM_SECURITY_FIXES_DATE`.
  - **Renovate:** Renovate, as a GitHub App, may only open pull requests on branches of its own, which are reviewed and merged like any change.
  - **Prebuilt tools:** some development tools, such as jscpd and esbuild, install a native program built by their makers, from npm and the lockfile like any package, and scanned with them. Accepted: it runs only on contributors' computers and in the Check and Speed workflows, never in an image.
  - **Published images only:** a server runs a release's published images, which were scanned before publishing, and never builds; it holds only the release's two settings files and its backup script, not the source, as [Installing Fathom](../operations/installing-fathom.md) sets out. Development, scan and container-test builds are named without a registry, so they can't take a release's name. Checked by `scripts/compose-settings.test.mjs`, `scripts/image-scans.test.mjs` and the [Installing Fathom acceptance test](../testing/acceptance/acceptance-installing-fathom-manual-test.md).
  - **pgBackRest:** an organization may choose to run pgBackRest, from Alpine Linux, inside the database's container for its backups, as [Backing Up Fathom](../operations/backing-up-fathom.md#setting-up-pgbackrest) sets out. Accepted: it isn't part of the release or its scans, and it reads the superuser's password; the page says so, and the other ways to back up need none of it.
  - **Accepted:** release images aren't signed and come with no list of their components, and a server pulls them by their version tag, which the registry could let be pushed again, not by digest.
- **The UI tests' browser:** `pnpm test:ui` downloads Chromium from Playwright's servers, at the version its pinned package names, outside the lockfile and the scans. Accepted: it runs only on a contributor's computer, against fictional data, and never reaches an image.
- **Workflows:** The Check and Speed workflows run pull requests' code, including a fork's, with a read-only token and no secrets, on the `pull_request` event, never `pull_request_target`.
  - **Least access:** each job is given the least it needs, and values a person can choose, such as a tag's name, reach a command only as quoted settings.
  - **Release tags:** only the maintainer may push or change release tags, as a tag ruleset on the repository sets out, since a published release runs its workflow from its tag.
  - **The merge queue:** a queued pull request's code runs again on the `merge_group` event, in the repository's own context, with the same read-only token and no secrets, once the maintainer queues it.
- **The default branch:** Changes reach `main` only through a pull request that passes the check, as a ruleset on the repository enforces, set out with the repository's other settings in [Development Setup](../design/development-setup.md#the-repository-on-github). Accepted: commits aren't signed.

### Repudiation

- **Changes:** The change history records every change, with who made it, the role they acted as, and when.
- **Access:** The access history records:
  - each sign-in and the role it starts as, and each switch of role;
  - every change to accounts, roles and classifications, and users' changes to their own name or password, without the values;
  - every change to Fathom's settings, with the setting before and after;
  - views of Personal and Confidential data, at most once a day for each user, without what was seen, so frequent use doesn't bury other entries;
  - reading a person's discussion kept in a class beyond General, at most once a day for each user and person, naming the person;
  - changes to Personal and Confidential data, without the values;
  - changes to the hiring plan without naming the planned hire, and views of planned hires' details, or of a Next change on the day a hire was filled, at most once a day, apart from views of people's;
  - views of planned reorganizations, Confidential, at most once a day, apart from views of people's: People or the Org chart on a later day, people's coming managers on today, a person's timeline with a planned manager, approved or drafted, or a report's planned move, a Next change on People whose day holds one, or later months' managers on Capacity;
  - views of planned values, Confidential, such as a planned promotion, at most once a day, apart from views of people's: People or the Org chart on a later day, people's coming Position or Has reports, or a person's timeline or Next change with a planned value, approved or drafted;
  - exports holding Personal or Confidential data, naming the table and its classified columns, or for a private page only the classes and how many columns hold each.
- **Telling accounts apart:** Entries are kept by account, not by name, and show each account's email address beside its name. Whose details changed is shown only to readers who may see people; others see that a change was made, and by whom.
- **Worth checking:** Accounts created, changes to an account's roles, changes to a role, deactivations, password resets, users' changes to their own name, changes to the password settings and moves between classes are marked worth checking. Reactivating an account isn't, since deactivating it was, nor is an export, as viewing Personal details isn't.
- **Requests:** Requests are logged by method, path and network address, unless whoever runs Fathom sets `FATHOM_LOG_LEVEL` below `info`. Accepted: at `warn` or `error`, there's no record of requests to investigate.

### Information Disclosure

- **Before sign-in:** Only the front end's files, sign-in, sign-out, changing a password and the session checks are served without a signed-in account. The front end's script names Fathom's release, and holds every Help page.
  - **Accepted:** anyone who reaches it can look up the release's known weaknesses, which are fixed by updating, not hidden, and the Help pages are public with Fathom's source, holding no organization's data.
- **Data beyond a role:** One shared data access layer checks permissions and classifications for every page, export and search.
  - **A change's answer:** a change answers with the records as the role's read would show them, never more; the plan's records pass through one filter on every read and every answer, which tests check for each way a role may hold only part of the plan.
  - **A record named with another:** a record named with one it belongs to, such as an allocation by its feature or activity, or an activity by its project or release, names that one only to a role that reads its kind, and to any other only by its kind, as "a feature", "an activity" or "a project", in reads, drafts, unpublished changes, the change history and refusals. An activity is read with View Features, and its project named only with View Plan. Accepted: a feature or activity hidden so still sends its status's meaning, which Capacity's totals need, and its identifier, so the role sees which people share one it can't read; its colour, its own or its team's, is withheld.
  - **Pages, views and columns:** a page, view or column is shown only to roles that see every classification it needs, and a column that needs a permission as well, such as People's Feature teams, which needs View on Feature teams, only to roles that hold it. A Record column linking to a table other than its own table's, such as People to Features, is shown, with its values, drafts, changes, views and exports, only to roles that see both tables, by each table's sight as [Roles](../product/roles.md#data-classes) sets out, the hiring plan's class as the organization sets it included. Only an editor who sees the linked table adds it or gives it values, so a link never names a record a reader may not see. People a Record column links to are hidden from some roles, and their links kept when those roles save, as [Roles](../product/roles.md#who-sees-which-people) sets out; they are sent in no value or draft. Accepted: a required column that looks empty to a role tells it that someone hidden is linked, and a role that already has the identifier of someone hidden can tell whether a record it edits links to them. Only columns on People, Features and Activities link to a table, and only to People or Features: the server refuses a column linking to any other, as the [Domain Model](../design/domain-model.md#tables-and-columns) sets out, so no link it can't take off blocks a removal or hints at a hidden one. A refusal to remove a record still linked to names the column only to an approver who sees it. Tests in `apps/server/src/linked-tables.test.ts` and `packages/shared/src/column-policies.test.ts` prove each way it is read, each table's sight, and the refusals.
  - **Lists:** whoever opens Lists is sent every list. A role that sees people without opening Lists is sent only the lists whose class it sees.
  - **Calculated columns:** a Calculated date or Calculated duration shows a day or length worked out from other columns, so its class is never less strict than theirs: adding or changing one, or moving one of its columns, or People's own Start or End date it works out from, to a stricter class, is refused while it would be, and an export of it asks and records as for those columns' class. It works out each value only from the columns the reader is sent, so a reader who can't see one sees no value.
- **Drafts and history:** Drafts, unpublished changes and the change history go through the same checks.
  - **A change's class:** a change is shown only to readers who see its data, at its class then or now, whichever is more sensitive, so its timing doesn't reveal a Personal change.
    - **A rejection's reason:** a rejection's reason is as sensitive as the changes its draft held when rejected, at their class then or now, since a reason often repeats them; a hire's own details in it need the hiring plan, as they do on their own. Every draft change to a field since the field was last changed live counts, discarded and earlier rejected drafts included, so a reason is never judged less sensitive than its draft. A reason is hidden from a reader too when any of those changes adds, removes, replaces or dates someone they don't see, not yet started or left; a team member or a linked person a change keeps doesn't count, as the draft's own change shows them taken out.
    - **Planned hires' team days:** the days a change dating only planned hires gives are held apart from people's and are General, since they reveal no person's details; they never come from a hire's target date, which stays in the hiring plan's class, and a refusal names only its Expected month.
    - **A filled hire on a team:** a team's details, and the hire's card on the Org chart's Feature teams, name who fills a hire, and the day they start, only to a reader who sees Personal details, since that reveals a reporting line to come; to any other reader the hire is not yet filled, as its placeholder is. Either read showing a filled hire whose person hasn't started records a view of Personal details while Start date's class is above General, so the access history doesn't depend on the page used.
    - **A change dating a person too:** one rule decides both who may choose a change's day and the class its days are held in. A change that also dates a person, including a hire taking over from a person as the lead, judged by the live lead and the new one, keeps every day it gives in Feature team dates' class and needs Personal data, so no hire's day says when a person joined, left or stopped leading. For the same reason, the day a hire leading a team started to, which a team's details give, is shown only to a reader who sees Feature team dates' class when the hire took over from a person, since it is also the day the person stopped leading; a hire that took over from no lead, or from another hire, has a General day.
    - **A fill's feature teams:** approving a fill gives its person the hire's feature teams from the latest of the hire's own day, their start date and the day of approval, days in Feature team dates' class that can reveal the start date, so only an Approver who sees feature teams, Personal data and that class decides a fill carrying teams. No day before approval changes, so a fill never makes an earlier-day change that would need Edit on that class. Its lead passes only while the person is on the team, by days that are already theirs or carried. A fill whose person would join a team after their end date is refused at drafting only to a drafter who sees end dates, so the refusal reveals no end date. The change history holds those days at that class, as any team change dating a person does.
      - **What People sends for a fill:** each planned hire's row on today carries the teams filling it would carry, with the hire's own days on them, to readers who see feature teams, and start and end dates, since approving a fill changes it from the day its person starts. A team's lead days stop at the first held by a person or taking over from one, unless the reader sees Feature team dates' class, so no day says when a person started or stopped leading.
    - **A later change of people:** who joins, leaves or starts to lead a team from a later day is told by the change history and on publishing only to a reader who sees Feature team dates' class, until the day comes.
      - **In the change history:** each change to a team's members or lead keeps the days it gives people beside it, and is read as the team stands today. A drafted change is told only to a reader who sees the days, since its day may still move. So it follows where that class is now, whichever class it was in when the change was made.
      - **On publishing:** a change by someone who doesn't see the days takes in those a published draft dates, so publishing it neither names nor loses them. Anyone they added, took out or chose as lead themselves is theirs, from today. Their choice of lead is given up for one who leads later, as any change is whose other side the role can't see.
      - **In refusals:** a lead's day is checked only against changes of lead already made, and choosing someone a later draft adds has them join today, so neither refusal tells of them. Approving refuses a lead from the day another is already approved to take over.
      - **In what a change answers:** someone who doesn't see the days and asks for a team as it is today changes nothing, whatever a draft has later. Undoing their own change isn't refused for the days it puts back.
      - **In who changed a draft:** a draft names nobody whose only changes to it the reader isn't told of, such as one adding someone not yet started.
      - **Discarding:** someone who doesn't see the days and discards a live team's draft leaves in it whoever the published draft dates, but not a later lead who joins in the part discarded. A rejected draft goes whole, since what was left would be sent for approval again by someone who can't see it.
    - **A planned reorganization:** a change of manager from a later day is in future reorganizations' class, Confidential unless moved, from its draft to its day.
      - **Who:** only a role that changes past managers and future reorganizations drafts one, and only an approver who sees that class decides it.
      - **Where it's left out:** People's and the Org chart's drafts leave it out for a reader who doesn't see the class, a person drafted to be added with one included, and the change history records it in that class.
      - **Accepted:** refusals that keep reporting lines whole, such as unmarking a manager whom a plan names, count plans, so they tell an editor who doesn't see the class that one exists. Of the starting roles, only those who see the class change people.
      - **Proved by:** `apps/server/src/reporting-planned.test.ts`, `apps/server/src/data/planned-lines.test.ts` and `apps/server/src/data/person-fields.test.ts`.
    - **A dated Position or Has reports:** a change of either from a later day is in planned values' class, Confidential unless moved, and from an earlier day in past values', Personal unless moved, from its draft to its day.
      - **Who:** only a role that changes people and past values drafts one from an earlier day, and one that changes planned values too from a later day; only an approver who sees that class decides it.
      - **Where it's left out:** People's and the Org chart's drafts leave a dated one out for a reader who doesn't see its day's class, a past-dated change of manager included, and with it the draft's rejection reason; the change history records it in its class.
      - **Accepted:** refusals that keep Has reports whole are judged by today's mark, so they may count a planned change; of the starting roles, only those who see the class change people.
      - **Proved by:** `apps/server/src/dated-changes.test.ts` and `apps/server/src/data/planned-lines.test.ts`.
    - **Accepted:** a role that approves people's drafts is told when one holds details it can't see, so it leaves the draft to another approver. Trying to decide the draft would tell it as much.
  - **Records a change links to:** named only to a role that reads their kind, as [Roles](../product/roles.md#what-each-role-can-do) sets out; a scope history, which lists only features, is empty to a role that doesn't see features.
  - **Who sees which changes:** changes to configuration, its lists, their choices and order, are seen by those who may open its pages, whether or not they see people; a table's columns go with its records, so changes to them are seen by those who see that table's records, People's with View People, Features', Activities' and Releases' with View Features, Schedules' with View Features or View Configuration, and Projects', Proposals', Customers' and Milestones' with View Plan, whether or not they see configuration; changes to people by those who see people, a shared view's by those who open its table's page, and a personal saved view's by its maker alone. Something saved with no change a reader may see is left out for them.
    - **Tests:** configuration seen with View Configuration alone, and People's columns with View People alone, in `apps/server/src/change-history-access.test.ts`; the kinds, tables and classes shown, in `apps/server/src/data/history-visibility.test.ts`.
  - **Unpublished changes:** seen only by their maker, who alone publishes or discards them, but for changes to a record that goes away.
    - **A record gone:** when an approval removes a record, or publishing a discard or an undo removes the draft that added it, everyone's unpublished changes to it are discarded. Each is recorded as its maker's own withdrawal, with its access history under the maker, though another user's decision caused it, and the changes withdrawn and their withdrawal are seen by nobody else.
      - **Tests:** what goes and what stays, and who sees the withdrawal, in `apps/server/src/unpublished-gone.test.ts`; change sets parted into copies seen only by their maker, in `apps/server/src/unpublished-gone-split.test.ts`.
    - **Others' changes:** asking to publish or discard someone else's is answered as if the change doesn't exist, and a change is linked only to its maker's other changes.
    - **No trace in checks:** another user's unpublished change counts in no check, such as whether a value is taken or a choice in use.
      - **Tests:** values taken and choices, columns and lists in use for one user but not another, in `apps/server/src/unpublished-people.test.ts` and `apps/server/src/unpublished-lists.test.ts`; two people changing one record, in `apps/server/src/private-own-fields.test.ts`.
    - **Publishing:** publishing applies the role in use alone, as [Roles](../product/roles.md#accounts-and-the-acting-role) sets out, so a change made under another role waits until a role that may make its kind of change publishes it.
    - **Clashes on publishing:** publishing compares a user's changes only with the published drafts and live records, never with another user's unpublished changes, and names who made the other value only from published changes.
      - **What the answer shows:** both values are shown, as the change history shows them, by its rules for kinds, columns' tables and classes, and who made the other only with them; for a removal of the user's, only someone whose change came after it began. A field, or a whole record, the role in use doesn't see is given up, keeping the other side, and named alone, as the role names it, whatever side is sent for it; so is the user's own removal of a record when any field changed since it began is one the role doesn't see, and keeping the user's own change over a removal gives up the fields the role doesn't see. Where either side of a Record column's links holds someone the role doesn't see, a column that takes several publishes the user's own additions and removals over the other side's links, without asking, and in a column that takes one the user's change is given up if it would take away, or bring back, someone hidden. A removal of a record is given up if someone hidden has been linked to it since it began. So nobody sees or overwrites what they may not see.
      - **The token:** each clash carries a token for the other side as shown: the change set that last made that side, of the published changes the role sees by the history's kinds, tables and classes, before the history's finer checks, such as a feature team's members. It is no value, nor made from one, so it reveals nothing, and a change to a field the role doesn't see leaves it as it is. A side sent for a clash the role doesn't see is ignored, so no token can keep it.
      - **Accepted:** a role is told that a field it can't see, of a record it changed, was changed by someone else since, though not to what or by whom.
      - **Tests:** another user's unpublished change causes no clash and is never named, in `apps/server/src/private-conflicts.test.ts`; the values shown to a role that sees configuration without people, and to one that sees a column's table without configuration, a field or record given up for a role that no longer sees its kind, table or class, columns named as their table's records are seen, a token that a hidden field's change leaves as it is, a side sent for a clash the role doesn't see ignored, and a removal over a field the role doesn't see given up, in `apps/server/src/private-conflicts-access.test.ts`. Linked people hidden from a role, read, saved and published, in `apps/server/src/hidden-linked-people.test.ts`.
- **Shared views of Drafts:** Drafts shows each role the drafts of the areas it sees, but its shared views open to every role that opens Drafts.
  - **Sharing:** only roles with Edit Configuration can share a Drafts view.
  - **Accepted:** a shared view's filters show what its maker typed or chose, such as a person's name in a Record filter, to readers who don't see that area, though never a row they may not see.
- **Last views:** Each account's last view of each page is read and written only by that account.
  - **Saving:** saving one refuses a column or grouping the role can't see, as saving a view does. It leaves out one the table no longer has, such as a column removed since, and takes a drafted column the account sees: its own, or one published for approval, at the class its draft gives it.
  - **Reading:** reading it leaves out the filters, sorts, breakdowns, groupings and columns on what the role can no longer see, the whole view once the role no longer opens its page, and a saved view the account may no longer apply.
  - **History:** neither history records it.
  - **Accepted:** its search is kept as typed, so it may name something the role no longer sees, though only to the account that typed it.
- **Account settings:** Each account's own settings, such as the sidebar's folded sections and the last page opened in each, are read and changed only by that account, any signed-in role alike. The route names no account, so it can reach no other's.
  - **Changing:** a change refuses anything but the settings' own fields and values, such as a section the sidebar doesn't have.
  - **Accepted:** a last page is any key of up to 200 characters, never checked against the section's pages, since it reaches only the account that sent it, and a key the sidebar doesn't have shows nothing. Each change names only the sections it folds or opens, and their last pages, and is applied to those kept, so one browser never undoes another's changes.
  - **Data:** General; which sections an account folds, and which page it opened last in each, tell nothing of the organization's data.
  - **History:** neither history records them. They go with the account.
- **Private pages:** A page a person makes, with its columns, rows and values, is read and changed only by its maker, while their role holds Make private pages.
  - **Anyone else:** another user, an Administrator included, is answered "There is no such page", exactly as for a page nobody made, whether reading the page or renaming, moving or removing it, or adding, changing or removing a column or a row. So a page's existence never shows. A maker who loses the permission is answered the same, and their pages come back with it.
  - **Rows and columns of another page:** a row or column named from another page is answered as not there, so a change never reaches past the page it names.
  - **Classes when changing:** a column may be given only a list or visibility whose class the role sees, and a value is refused in a column of a class the role doesn't see. A new row is refused, without naming the column, while the role doesn't see the first column's class.
  - **Elsewhere in Fathom:** a private column is never named outside its page. Moving a column's class answers that it isn't there, a list's refusals count private columns without naming them, and the other tables' columns leave them out.
  - **Classes:** a column of a class the maker's role no longer sees is left out, with its values, and seeing one beyond General, in a read or in the page a change answers with, is recorded in the access history. The change history and Undo judge a value by its column's class, and its list's, as they are now, so a value moved since to a class the role doesn't see is neither shown nor undone.
  - **History:** every change is recorded in the change history with each field's class, and shown to the page's maker alone, while their role may make private pages. Nobody else, whatever their permissions, sees a change to someone's page, or that one was removed.
  - **Undo:** only the maker, while their role may make private pages, undoes a change to their page; anyone else is answered as for a change nobody made. An undo waits for any change to the page saved at the same moment, and is refused once a column whose values it puts back has changed since, or a list it puts a column back on is retired.
  - **Views:** a page's saved views and last view are read and changed only by its maker, while their role may make private pages, and can't be shared. Anyone else is answered as for a page nobody made.
  - **Exports:** one holding Personal or Confidential data is recorded in the access history without naming the page or its columns.
  - **Keys:** a page's and a row's keys are random, not counted, so they don't show how many pages or rows exist. A link by one finds its page or row only for the maker; for anyone else, for a removed page and for a key nobody made, it answers "Nothing found" alike, from one query whatever the key names, so neither the answer nor its time shows that a record exists.
  - **Accepted:** anyone with direct access to the database can read every page, as with every table; [Securing Your Environment](../operations/securing-your-environment.md) covers that access.
- **Files:** A file is opened only through the read of the page that shows its record, so it is opened by exactly the readers who see it in its cell, live, in a published draft, or in their own unpublished change.
  - **Otherwise:** anything not shown, such as another user's private row, a file in another record, column or kind of record, or a malformed address, is answered "There is no such file", the same as for a file that doesn't exist. Only a reader who could have opened a file is told it has been deleted.
  - **Uploading:** a file is taken only for a Files column the uploader sees and may change, at its class; another user's private column is answered "There is no such column", as one that doesn't exist is, without its name. Nobody can open an upload until a save names it.
  - **Naming a file:** a save may name only a file already in the cell, or one the editor uploaded whole to that column. Every other file is refused in the same words, so a refusal never tells of someone else's file.
  - **Recording:** opening a file from a Personal or Confidential column is recorded in the access history once a day for each reader and person; a planned hire's or a private page's names nobody. A download another site's page starts is answered as an unknown file, so no site can make a reader open one, or add to the history in their name.
  - **Tests:** every starting role, and each refusal, in `apps/server/src/file-transfer-roles.test.ts`; naming files, in `apps/server/src/files-columns.test.ts`.
- **Discussions:** A record's discussion is read and written only by readers the page that shows the record shows it to, and a person's or planned hire's only with the class Person discussions are kept in, a planned hire's with the hiring plan too. The rule is checked on every request, so a role or class change takes effect on the next.
  - **Otherwise:** a discussion the reader may not read, one of a record that doesn't exist, an unknown kind and an ID that isn't one are answered "There is no such discussion" alike, and a read another site's page starts is answered the same, so no site can add to the history in a reader's name. Messages name their authors, never their email addresses, and counts list only records the reader is shown.
  - **Changing:** only a message's author edits, deletes or undoes it, and only while they still read its discussion; another's message, or one deleted, is answered "There is no such message".
  - **Recording:** each post, edit and deletion is recorded in the change history, with its words, at its discussion's class, and shown only to readers of its discussion, at the class it needs now; a message on a record removed since, only to readers still shown that record's own entries. A deleted message's words stay in the history, which can't be changed. Reading a person's discussion is recorded in the access history once a day for each reader and person, and a planned hire's as viewing the hiring plan. The browser reads a discussion ahead, as the pointer comes over its row, only when it is General, so only opening a recorded one records it.
  - **Mentions:** a message mentions only accounts holding a role that reads its discussion, worked out for each role as a reader holding no one's unpublished changes, so a record shown only through the writer's own draft can't be mentioned in until it is published. The picker offers only those accounts, by name and role, matching a sign-in only as the whole address and never showing it; naming a discussion's mentions answers names alone, only of accounts that read it or that its messages mention, and whether each still reads it. An account's own list and count show only mentions in discussions its active role reads now, and listing a person's or planned hire's records the read as reading the discussion does. A note never keeps a mention, and a message's mention is a link the screens show by the account's current name, never by its words.
  - **Tests:** every starting role, the refusals, the access history and the log, in `apps/server/src/discussions.test.ts`; mentions, in `apps/server/src/mentions.test.ts` and `packages/shared/src/mentions.test.ts`; editing, deleting, Undo, the day's limit on each, and changes made at once or while another waits, in `apps/server/src/discussion-changes.test.ts`; the change history, a person who has left, a removed record and a class made stricter, in `apps/server/src/discussion-history.test.ts`; a filled hire's, in `apps/server/src/discussion-fills.test.ts`; the rule, in `packages/shared/src/discussions.test.ts`, and the history's, in `apps/server/src/data/message-history.test.ts`.
- **Links to records:** A link by a record's key finds the record only through the read of the page that shows it, for a role that opens that page, and says it was removed only to a role whose History shows the removal.
  - **Otherwise:** it answers "Nothing found", the same whether no record has the key or the role may not see it.
  - **Accepted:** key numbers count up, so their gaps show that records exist that a role doesn't see, such as drafts and removed records, though nothing about them.
  - **Keys in notes and messages:** a key, or a link to a record, in a note's or message's words is named, up to 200 at once, through the same reads, and only where the role opens the record's page. Any other is answered by the kind its key spells out alone, the same for a record not shown, one removed and a key naming nothing, and naming records nothing in the access history but a read of the hiring plan, as People records one, when it names a planned hire: an account is named only with View on Administration, a private page or row only to its maker, and a row only by a General column. Tests in `apps/server/src/record-names.test.ts` prove each starting role's answers.
- **Exports:** An exported file holds only what the role was sent.
  - **Recording:** the browser asks the server to record an export of Personal or Confidential data once it is confirmed and a place to save it chosen, then writes the file.
  - **Checked by the server:** it finds each column's class and name itself, and refuses an export naming a column the role can't see.
  - **Classified rows:** rows hold classified data apart from their columns: planned hires are recorded as the Hiring plan, and a drafted change of manager as Past managers. A planned hire's drafted manager is the hiring plan's, not Past managers. A role not sent the hiring plan is sent only approved hires, whose columns carry their own classes, so its export holds no Hiring plan. A role sent the plan but not people's dates is sent a Start column holding only planned hires' target dates, recorded under the plan's class.
  - **Accounts:** an account's name and email address are Personal in an export, whose classes the server holds fixed, so it is recorded. It isn't refused for the class, since every role that sees accounts sees them.
  - **Accepted:** a changed browser or a script can save the data without the record, as it could copy it from the screen.
- **Logs and errors:** Logs leave out database error messages and known sensitive fields, though a path can name a record's ID. A file's name travels in a header, never in the path, so it is never logged. Server errors shown to users are generic.
- **Outside services:** Fathom calls no outside service and loads nothing from the internet, such as fonts or scripts, so it needs no internet access to run. The application and database containers have no route out.
- **At rest:** The database isn't encrypted at rest; [ADR 0012](../adr/0012-encryption-at-rest.md) leaves that to the disk. Accepted: traffic between the application and the database isn't encrypted, since it stays on an internal network, and session tokens are stored as they are, along with each session's address and browser.
- **Secrets:** Secrets are kept out of the repository and container images.
- **Development:** Development uses fictional data only. Its accounts are on the reserved `fathom.test` domain, and the release images don't hold them. Nor does the application image hold the tests or the files only they use, which a container test checks.

### Denial of Service

- **Too many requests:** The proxy limits connections in total. The server allows each client address 1,500 requests a minute, enough for tens of people behind one office address, and limits how long a request may take. Sign-in attempts have [their own, stricter limit](#spoofing).
  - **Changing a password:** each address may guess a current password 3 times in 10 seconds, and each user may have a new one checked for being easy to guess 20 times a minute, since that check takes the server a while.
  - **Development mode:** `pnpm dev` raises the limits to 3,000 requests and 100 sign-ins a minute, since every browser tab and UI test reaches the development server from one address, through Vite. These higher limits are for development and the UI tests only.
  - **Kept from production:** The server refuses to start with them when it serves the built front end, sits behind the proxy, or runs with `NODE_ENV` set to `production`, as the application image sets it, so a production server can't pick them up. A test proves each.
- **Files:** a file may be up to 10 MB, refused by its declared size before any of it is read, and every file together up to 5 GB, or the room whoever runs Fathom sets. Each user may add 500 MB, or 500 files, a day, failed uploads included, whose rows clean-up keeps for a day to count them, and have 10 uploads and downloads under way at once. A file is stored and sent a piece at a time, never held whole.
- **Private pages:** each user may have 50 pages, each with 100 columns and 5,000 rows, so no one user's own pages can grow without end.
- **Messages:** a message may be up to 10,000 characters and mention 20 accounts, and each account may make 1,000 changes to messages a day, counted under a lock on the account, so two at once can't pass the limit.
- **Added columns:** each table may have 100 added columns, drafts included, so no table's columns can grow without end. **New column** counts only the columns the reader's role sees, while the server counts every one, so a refusal at the cap can show that columns the reader can't see exist; their names, classes and values stay hidden, so this is accepted.
- **Resource exhaustion:** Every container has memory and process limits, and Docker keeps only its latest logs, so they can't fill the host's disk. Accepted: there are no processor limits.
- **Locking out administrators:** At least one active account can always administer accounts.

### Elevation of Privilege

- **Granting oneself access:** Anyone who manages accounts could give themselves any role, or reset a user's password and sign in as them. Every change to accounts and roles is recorded in the access history, and accounts created, changes to roles, and changes to which roles an account holds are marked for review.
- **Acting with several roles:** A session acts as one role at a time, with only that role's permissions.
- **Reading or changing another's private pages:** No permission reads or changes another person's page. Whoever manages roles could give themselves Make private pages, but it reaches only the pages they make, since every read and change checks the page's maker as well as the permission.
- **Changes without approval:** A private page and everything on it saves at once, with no draft and no approval. Accepted: the data is one person's own and reaches nobody else, so there is no one to approve it, and every change is still recorded.
  - **Colours:** a reporting team's, a feature team's, a feature's and an activity's colour also save at once, with no draft. Accepted: a colour changes only how a name is drawn, never what anyone may see or do. Each is checked on the server: a reporting team's with Edit People, a feature team's with Edit Feature teams and View People, a feature's with Edit Feature teams, View People and View Features, and an activity's with Edit Features and releases. A colour given when adding a feature is refused to anyone else, and a colour is set only on an approved record; tests cover each route's permissions in `apps/server/src/test-permission-routes.ts`.
- **Approving one's own change:** Nobody approves their own change, made under any of their roles, unless the role they act as is given that permission.
- **Approving under either of two areas:** Drafts of schedules and their cycles are changed with Edit on the plan or on configuration, and approved with Approve on either one, so a role granted either reaches them.
  - **One shared rule:** one shared rule on the server checks either permission, together with seeing schedules, for every change and decision on them, and tests cover each role allowed and denied.
- **Lists made with a column:** Whoever sets up the columns of any table but People drafts a new list with a column, without Edit Configuration, so a list could be made, or one changed or removed, by someone who doesn't change configuration.
  - **Only a new General list:** the server makes the list General itself, only with a column on any table but People, in the column's own change, and refuses a new list for People's columns.
  - **Only with a column:** the list and its choices are undone without Edit Configuration only with the change that added them with the column, and discarded only with the last column drawing on them, never with a People column, and never when anything changed the list since it was made or another column still draws on it.
  - **Approving:** while the list is only drafted to be added, it and its choices are decided by whoever decides the column. The table is recorded on the list's own draft by New list alone, never taken from what the request says nor from which changes share a change set, so discarding and undoing can't move a list made on Lists away from Approve Configuration.
  - **Tests:** every starting role allowed and denied on each of those tables, and each case the list stays, in `apps/server/src/feature-column-new-list.test.ts`, and who decides a column on each table, and a list and a choice made with one, for every starting role, approving and rejecting, in `apps/server/src/columns-approved-by-role.test.ts`.
- **Escaping a container:** Every container runs as a user other than root, with a read-only filesystem, all Linux capabilities dropped and no privilege escalation. The application's runtime image is distroless.
- **The database:** Passwords are stored with SCRAM-SHA-256, and the database refuses superuser logins over the network.

## Vulnerability Scanning

- **The security report:** `pnpm security` scans dependencies (pnpm audit and Trivy), source code (Semgrep), secrets in the repository and its history (Gitleaks), Dockerfiles (Trivy), and the container images (Trivy) whenever anything they're built from has changed. `pnpm check` runs it, along with tests of the Compose settings.
- **Secrets on GitHub:** GitHub's secret scanning, with push protection, refuses a push holding a known kind of secret, beside Gitleaks in the security report.
- **Code scanning on GitHub:** CodeQL's default setup scans the JavaScript and TypeScript code and the GitHub Actions workflows on pull requests, pushes to `main`, and weekly, as [ADR 0002](../adr/0002-libraries.md) sets out. Its results show on each pull request but don't block a merge. Semgrep stays in the security report.
- **Every change:** The Check workflow runs the security report on every pull request and every group in the merge queue.
- **Releases:** A release tag pushed is built and scanned before its release is drafted, and its images are scanned again when the release is published, before any is pushed to the registry.
- **Offline:** `pnpm check --offline` and `pnpm security --offline` skip the dependency audit and the image scans, which need the internet, and run the other scans without network access. The Check workflow, which refuses `--offline`, runs every scan on the pull request, and only its result counts toward a merge.
- **Security fixes first:** Renovate opens a pull request for each security fix in a dependency the `package.json` files name as soon as it finds one, before any other update and whatever else is waiting, without the wait and the monthly schedule the others have. Patch and digest updates of the container images and Node.js, whose fixes never come as security alerts, arrive at once too.
  - **PostgreSQL:** PostgreSQL's minor, patch and image updates, which carry its security fixes, come straight after them in the same way.
- **Fix times:** Counted from when a fix is released: critical within 14 days, high within 60, and medium within 180. Low findings have no deadline.
- **Failing:** The security report fails on an overdue fix, any other critical or high finding, or a scan that doesn't finish. A release isn't drafted, and its images aren't published, while any fix in them is overdue.
- **Indirect dependencies:** Renovate updates only the dependencies the `package.json` files name. A security fix in a package one of them brings in is made by updating the lockfile to a fixed version within the range the package that brings it in asks for. Where that range takes no fixed version, it is made by updating the package that brings it in, or, where no release of it takes the fix, by an override in `pnpm-workspace.yaml`, removed once one does.
- **Exceptions:** An overdue finding that can't be fixed yet may be excepted, with a reason, an expiry date and the maintainer's approval, in `.trivyignore.yaml`.

## Source Code Assurance

- **Open source:** Fathom is licensed under Apache 2.0.
- **Standards:** Code is written to the [core principles](../standards/core-principles.md) and the [TypeScript](../standards/typescript.md) and [shell](../standards/shell.md) standards, and reviewed against the [Code Review Standards](../standards/code-review.md#security-and-data).
- **Tests:** [Access control tests](../standards/testing.md#access-control-tests) cover every role and classification, alongside [security tests](../standards/testing.md#security-tests) and static analysis, as the [Testing Standards](../standards/testing.md) set out.
- **Releases:** Each release is tagged, and its images are built from that tag and labelled with its source and commit, as [ADR 0011](../adr/0011-releases-and-images.md) sets out.
