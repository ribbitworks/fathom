# Fathom: Agent Instructions

Fathom plans software work over time: what a team will build, who will build it, and when. It is a TypeScript web app with a React front end, a Fastify server and a PostgreSQL database. The owner in the shared rules is the maintainer in Fathom's documents.

## Shared Rules

At the start of every session, and again whenever your context is cleared or summarized, read [the shared agent rules](vendor/ai-toolkit/agent-rules/shared-rules.md) in full and follow them. Until you have, change, stage and commit nothing.

If `vendor/ai-toolkit/` is empty, run `git submodule update --init --recursive` first. Never edit files inside it: shared rules change in the ai-toolkit repository.

Fathom's documents link to the shared standards on GitHub. Read the same files in `vendor/ai-toolkit/` instead: that version is the one that applies.

## Project Commands

- **Setup on a new branch:** `pnpm install`, then run `pnpm dev` again, which first stops this clone's running one, since the top bar's development label shows the branch `pnpm dev` started on.
  - **Clone that already has `.dev/`:** needs nothing more to run the app.
  - **Clone without `.dev/`:** ask the owner whether to copy `.dev/` from another clone, so the development accounts keep one password everywhere, and which clone number to give it with `pnpm dev:setup <number>`, run straight after copying, since `.dev/` holds the other clone's number.
  - **Clone numbers:** each clone number has its own database and ports, as [Development Setup](docs/design/development-setup.md#ways-to-run-fathom) describes.
- **Targeted tests:** as [Checks and CI](docs/design/checks-and-ci.md#before-a-pull-request) sets out, `pnpm test:changed`, or `pnpm lint:md` for documentation alone. When a change affects the containers, they also include `pnpm test:containers`, and when it changes a form's behaviour, `pnpm test:ui` with the browser test files for the pages and shared pieces it touches, with `pnpm dev` running.
- **Full suite:** the Check workflow runs the full `pnpm check` on the pull request on GitHub, all but the package tests for documentation alone, as [Checks and CI](docs/design/checks-and-ci.md#the-check-on-github) sets out.
  - **First push:** the targeted tests pass on the code rebased onto the latest `main`. After it, never rebase the branch: the merge queue checks it on the latest `main`.
  - **Follow the run** with `gh pr checks --watch`.
  - **Locally:** running `pnpm check` locally is optional, for when the workflow can't run.
- **Tests only:** `pnpm test`
- **Checks while working and after each round of fixes:** `pnpm test:changed --unit`, then the targeted tests before a push. `pnpm check:push`, which adds the linters, is optional. Without the internet, set `FATHOM_OFFLINE=1`, as [Development Setup](docs/design/development-setup.md#working-offline) describes
- **Container tests:** `pnpm test:containers`
- **UI tests:** `pnpm test:ui`
- **Markdown lint:** `pnpm lint:md`
- **Shell lint:** `pnpm lint:shell`
- **Read-only diagnostics allowed in Restrictive mode:** `pnpm lint`, `pnpm format:check`, `pnpm lint:md`, `pnpm lint:shell`, `pnpm lint:duplicates`

## Before a Task

Find and fix the issues in the task's areas, as [Issues § Fixing an Issue](docs/standards/issues.md#fixing-an-issue) sets out.

## Pull Requests

An agent told to merge a pull request adds it to the merge queue only once its Full check has passed, since earlier that turns on auto-merge.

## Screen Changes

These add to the shared [Screen Changes](vendor/ai-toolkit/standards/agent-workflow.md#screen-changes) steps:

- **Visual review:** screenshots are light and dark, wide and narrow, and are checked against the page's mockup and [UI Conventions](docs/standards/ui-conventions.md).
- **Try it:** each step also says who to sign in as. It has no edge cases.
- **Words on screen** follow [UI Conventions § Principles](docs/standards/ui-conventions.md#principles).

## Performance

The budgets are in [Checks and CI § The Speed Check](docs/design/checks-and-ci.md#the-speed-check). These add to the shared [Performance](vendor/ai-toolkit/standards/agent-workflow.md#performance) steps:

- **The plan** gives:
  - The rows read at the seed's size and at ten times it, and how often: on page load, on each action, on each keystroke, or per row
  - What a click draws again. Opening or closing a panel never draws the table again
- **Kept in the browser:** small lists, such as accounts, choices, roles and a record's readers, are read once and filtered there.
- **What to time:** each new action, from the click until it shows, and each page load and request the change affects. An action that opens a page is judged by that page's first paint budget.
- **Running `main`:** from a `git archive` of `origin/main`, with its own database and ports, and stopped once timed. `node scripts/speed.mjs` times the Speed check's actions on two copies already served.
- **Over budget** still fails when it is much faster than before.

## Data

Fathom holds company and employee data, so the shared [Real Data](vendor/ai-toolkit/standards/agent-workflow.md#real-data) rules cover these in particular:

- Names, org structure, company plans, internal documents and exports, in documentation examples too
- `private/`, a git-ignored folder for files that stay on one machine, which agents do not read

## Overrides of Shared Standards

- **What people see or can do:** ask before any choice about it, wording included, that the request, the page's design and [UI Conventions](docs/standards/ui-conventions.md) don't settle. The shared rule lets an agent choose small wording and layout itself.
- **Linters:** GitHub runs them on every pull request, so before a commit they are optional, apart from `pnpm lint:md` for documents.
- **UI tests:** a change to a form's behaviour, its refusals included, needs one, as [Testing Standards § UI Tests](docs/standards/testing.md#ui-tests) sets out. The shared rule keeps them to journeys.
- **Access control tests:** one rule over many kinds of a thing is tested for every role on one kind only, as [Testing Standards § Access Control Tests](docs/standards/testing.md#access-control-tests) sets out.
- **Non-null assertions:** never outside tests, even after a check.
- **Scope:** fixing the issues in a task's areas along the way is within its scope.
- **Performance plan:** a change to tests alone needs none.
- **Issue batches:** in Autonomous mode, a set of issues in one area is worked as a batch. It commits each fix on its own, then has one review for the whole branch, as [Issues § Issue Batches](docs/standards/issues.md#issue-batches) sets out.
- **No AI attribution:** [How Fathom Is Built](docs/how-fathom-is-built.md) names the AI tool and the models used. No other document, commit or pull request names them.
- **Audience:** every document's frontmatter says `"Contributors"`, as [Documentation Standards](docs/standards/documentation.md#fathoms-rules) sets out.
- **Diagrams:** those Help shows are SVG files, not Mermaid.

## Standards

Read each at the point it names, with the shared standard it adds to:

- **Shared:** [vendor/ai-toolkit/standards/](vendor/ai-toolkit/standards/).
- **Before a review:** [Code Review Standards](docs/standards/code-review.md).
- **Before writing or running tests:** [Testing Standards](docs/standards/testing.md).
- **Before editing a document:** [Documentation Standards](docs/standards/documentation.md), which lists the document that owns each fact, and for Help, [Help Page Standards](docs/standards/help-pages.md).
- **Before proposing or fixing an issue:** [Issues](docs/standards/issues.md). They are kept in GitHub Issues.
- **Before editing code:** [TypeScript Standards](docs/standards/typescript.md) or [Shell Script Standards](docs/standards/shell.md), and [UI Conventions](docs/standards/ui-conventions.md) for a screen. Then look for documents the change makes untrue, starting from [Which Document Owns What](docs/standards/documentation.md#which-document-owns-what).
- **Spelling:** Canadian English, in documents and on screen.
- **Built into the product:** the Help pages in `docs/help/`, so a change to one is not documentation alone.
