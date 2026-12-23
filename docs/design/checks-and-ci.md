---
title: "Checks and CI"
category: "Guide"
audience: "Contributors"
applies_to: ["package.json", "scripts/**", ".github/workflows/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md"]
last_updated: "2026-12-23"
---

# Checks and CI

How Fathom's checks run, on a contributor's computer and on GitHub, from a change to its merge.

What to test, and the commands to run, are in [Testing Standards](../standards/testing.md#running-tests). Each command's options are in [Development Setup](development-setup.md#checks-and-tests).

## What a Change Runs

`pnpm test:changed` chooses the tests a change can affect. This chart is part of [The Changed Tests](#the-changed-tests), at the end.

```mermaid
flowchart TD
    AnyCode{"Is any path other than documentation alone?"}
    AnyCode -- No --> NoTests["No tests run, and it passes"]
    AnyCode -- Yes --> Outside{"Is any path outside a package's folder in apps/ or packages/, other than a Help page, a script's Node.js module other than those that start the package tests, or a file in .github/?"}
    Outside -- Yes --> Everything["pnpm test:scripts and pnpm typecheck, then every test of every package, with all their coverage"]
    Outside -- No --> Scripts["pnpm test:scripts, and pnpm typecheck if any package's tests run"]
    Scripts --> Whole{"Is any path in a package but not a script in its src folder, such as its settings, stylesheets or migrations?"}
    Whole -- Yes --> WholePackages["Every test of those packages and of every package that depends on them, with all their coverage"]
    Whole -- No --> Imported
    WholePackages --> Imported{"Is any path a script in a package's src folder, or a Help page?"}
    Imported -- Yes --> Related["vitest related: the tests importing those files, in the packages that hold or depend on them and haven't run whole, measuring the coverage of the changed source files alone"]
```

- **Imports:** a source file's tests are those that import it, directly or through other files, in its package and every package that depends on it.
- **A changed or removed test** counts as a change to the source file of the same name beside it. For a widely imported file, its importing tests can be most of a package's tests.
- **A Help page** in `docs/help/`, or a diagram in `docs/help/diagrams/`, isn't documentation alone, since Help is built into the web app. It stands for `apps/web/src/help-pages.ts`, which gathers the Help pages.
- **Tests that need a database** are left out of a package reached only through one both apps use, and everywhere with `--unit`, as [The Changed Tests](#the-changed-tests) sets out.
- **Not by import:** tests that reach code other than by importing it, such as building the web app, run in `pnpm check`.
- **The scripts' own code:** a change to the scripts' Node.js modules or a file in `.github/` runs the script tests alone, with no type check, since no package reads them and the type check covers the packages alone. Container tests run under `pnpm test:containers` instead.
- **Still every test:** a shell script, since the packages' tests run some, such as `scripts/lib.sh`, and the scripts that start the package tests, such as `scripts/package-tests.mjs`.

## Coverage of a Change

`pnpm test:changed` fails where GitHub's check would on coverage, without running every test. This chart is part of [The Changed Tests](#the-changed-tests).

```mermaid
flowchart TD
    Everything["pnpm test:scripts and pnpm typecheck, then every test of every package, with all their coverage"]
    WholePackages["Every test of those packages and of every package that depends on them, with all their coverage"] --> Imported{"Is any path a script in a package's src folder, or a Help page?"}
    Imported -- Yes --> Related["vitest related: the tests importing those files, in the packages that hold or depend on them and haven't run whole, measuring the coverage of the changed source files alone"]
    Imported -- No --> Outcome
    Everything --> Outcome{"Did every run pass, coverage and the type check included?"}
    Related --> Outcome
    Outcome -- No --> TestsFailed["Fails"]
    Outcome -- Yes --> TestsPassed["Passes"]
```

- **Whole packages:** settings, dependencies and files outside the source can change any file's coverage, so a package whose every test runs has all its coverage measured.
- **The changed files:** they're measured against their package's threshold, apart from those its coverage settings leave out.
- **The cost:** measuring coverage adds about a quarter to the time of the tests it measures.
- **The limits:** it can't tell which source a test of another name covers, nor see code a test reaches other than by importing it. So `pnpm check` and GitHub's check on a pull request still enforce coverage in full.

## Before a Pull Request

Run `pnpm test:changed --unit` after each round of work, then `pnpm test:changed` before a push, or `pnpm lint:md` for documentation alone, as [Development Setup](development-setup.md#checks-and-tests) describes. `pnpm check:push`, which adds the linters, is optional, since GitHub runs the full check. A check may wait its turn first; see [Sharing the Machine](#sharing-the-machine). This chart is part of [The Whole Path](#the-whole-path).

```mermaid
flowchart TD
    TestChanged["pnpm test:changed, as The Changed Tests draws, or pnpm lint:md for documentation alone"]
    TestChanged --> AffectsContainers{"Does it change the containers?"}
    AffectsContainers -- Yes --> TestContainers["pnpm test:containers"]
    AffectsContainers -- No --> FormChange{"Does it change a form's behaviour?"}
    TestContainers --> FormChange
    FormChange -- Yes --> TestUi["pnpm test:ui with the change's files, with pnpm dev running"]
    FormChange -- No --> LocalPassed{"Did everything pass?"}
    TestUi --> LocalPassed
    LocalPassed -- No --> Fix["A round of fixes"]
    Fix --> SecurityInputs{"Did the round change dependencies, the lockfile, a container file or the scans' settings?"}
    SecurityInputs -- Yes --> Security["pnpm security, as The Security Report draws"]
    Security --> SecurityPassed{"Did it pass?"}
    SecurityPassed -- No --> Fix
    SecurityInputs -- No --> TestChanged
    SecurityPassed -- Yes --> TestChanged
    LocalPassed -- Yes --> Rebased{"Pushed before, or rebased onto the latest origin/main?"}
    Rebased -- No --> Rebase["git fetch origin, then rebase onto origin/main"]
    Rebase --> TestChanged
    Rebased -- Yes --> Push["git push, then gh pr create for a new pull request"]
```

- **When:** these checks run before the code review and before a push. Each round of fixes, from a review or from the maintainer's feedback, runs `pnpm test:changed --unit`.
- **UI tests:** a change that alters a form's behaviour also runs `pnpm test:ui` with only its own files listed after it, such as `pnpm test:ui e2e/lists-rename.test.ts`. Neither `pnpm check:push` nor the Check workflow runs them, as [ADR 0013](../adr/0013-ui-tests.md) sets out.
  - **Its files:** those in `apps/web/e2e/` for each page and shared piece the change touches, such as a dialog or the table. Search them for the page's address, its name and its `test-*.ts` helper, since some open their page only through a helper, and for the shared piece's name.
  - **The full set:** runs before a release instead, as [Making a Release](development-setup.md#making-a-release) and [Making a Release Candidate](development-setup.md#making-a-release-candidate) set out.
  - **With `pnpm dev --built`:** the top bar's tests wait for the development label, which the built copy doesn't show, so they fail there. Run `pnpm test:ui` with plain `pnpm dev`.
- **Help pages:** a change to a Help page isn't documentation alone, since Help is built into Fathom, so it runs `pnpm test:changed`, and every check on GitHub.

## The Check on GitHub

This chart is part of [The Whole Path](#the-whole-path); [The Check Workflow](#the-check-workflow) draws the workflow's jobs.

```mermaid
flowchart TD
    Push["git push, then gh pr create for a new pull request"] --> CheckWorkflow["The Check workflow on the pull request, as The Check Workflow draws, with CodeQL and the Speed workflow beside it"]
    CheckWorkflow --> Required{"Did Full check pass?"}
    Required -- No --> Fix["A round of fixes"]
    Required -- Yes --> Queue["The maintainer adds it to the merge queue"]
    Queue --> GroupRun["The Check workflow on its group in the queue: the pull request rebased onto main, after those ahead of it"]
    GroupRun --> GroupPassed{"Did Full check pass?"}
    GroupPassed -- No --> Fix
    GroupPassed -- Yes --> Merge["It lands on main by rebasing, as the group's run checked it"]
```

- **Every push** to a pull request runs the full `pnpm check`, its package tests on runners of their own. Every group in the merge queue runs it too, with the server tests and the container tests only when its changes reach them, as [The Check Workflow](#the-check-workflow) sets out.
- **Documentation alone** means Markdown files, and files under `docs/` other than Help pages, which are built into Fathom. A newer version of the shared standards in `vendor/ai-toolkit` counts too. On a pull request or in the merge queue, it leaves out the package tests, their merged coverage and the container tests.
- **The security report** runs on every pull request, documentation alone included. It scans the container images whenever anything they're built from has changed, as the [Security Plan](../security/security-plan.md#vulnerability-scanning) sets out.
- **The full suite:** the green check on a pull request's latest push is the full suite's run, once for the whole branch of an [issue batch](../standards/issues.md#issue-batches) too.
- **Merging:** the merge queue checks each pull request on top of the `main` it lands on, and those ahead of it, so two changes that pass alone are checked together before either reaches `main`. Its settings are in [Development Setup § Rulesets](development-setup.md#rulesets).
- **Failures:** follow the run with `gh pr checks --watch`, and read a failure or warning with `gh run view --log` (or `--log-failed`). Every warning it reports is fixed, as locally.
- **Locally:** running the full `pnpm check` is optional, for when the workflow can't run.

## The Speed Check

The Speed workflow times a few main actions on a pull request's production build against its base's. It isn't a required check. Locally, `node scripts/speed.mjs <base URL> <its password file> <change's URL> <its password file>` times the same actions on two copies already served.

- **When:** the pull request changes the web app, the server, or a package or dependency they use. Tests and documentation alone don't count.
- **What it times,** with less motion:
  - **Every table:** the first paint of People, Features, Capacity's People and Releases, then opening a row's ⋯ and its details.
  - **Drafts and Change history:** their first paint alone. Drafts waits on several of the slowest reads at once, and Change history has no rows to open or edit.
  - **People and Features:** opening and closing the record's discussion, and editing a cell until its draft's mark shows. From the row's **⋯** menu, discarding that private change until its mark is gone, and submitting it until its waiting draft's mark shows.
  - **Typing # and a letter:** in a message, until the list of records to link shows. The letter is timed alone, once the records # reads are in, as a person's next keystroke finds them.
  - **Features:** opening and closing a note's panel.
  - **Releases:** renaming a release from its details until its row shows the new name. Its row is found by its release, Harbor 3, since a release's live and draft lines share a row.
  - **A name's wait:** a name's 250 ms wait is meant, so opening details is timed from its end.
  - **Panels:** opening and closing them is timed so a panel that draws the page again fails.
- **How:** one runner builds and serves both versions, each with its own seeded database, and takes turns timing them. Each action's times are compared by their medians.
- **Fails:** when an action does any of these:
  - **Slower:** it is slower than the base by more than 5% or 50 ms, whichever is larger. The 50 ms is at the reference runner's speed: a slower runner allows more in step with its kind's speed, such as 66 ms for first paints at 1.32, and a faster one no less.
  - **Over budget:** it goes over its budget by more than 5% or 10 ms. The budgets are 100 ms an action and 600 ms for a first paint.
  - **No reference:** it has no line in the reference.
- **Against its base only:** both copies are timed on one runner, taking turns, so a change that adds no time reads close to its base. Over 96 runs, the most a change read above its base was 31 ms on an action and 50 ms on a first paint.
- **Timed again:** a page with a failing action is timed again, and an action fails only if its second times fail too.
- **Why 50 ms:** it is at the edge of those runs' spread, still less than a person notices, and a page that reaches it by chance is timed again before it fails.
  - **On a slow runner:** a page timed again stays on the same runner. Over 38 runs on 2026-12-19, with first paint speeds from 0.81 to 1.43, no first paint read more than about 50 ms above its base. The run on the 1.32 runner read Drafts just past 50 ms above its base twice, though its change didn't touch what Drafts reads, and failed. With 50 ms taken at the reference runner's speed, that run passes, and no other run of the day comes near the wider margin.
  - **When main gets slower:** the speeds rise with it until the reference is moved, so the margin over the base widens for every pull request. Moving the reference, as below, brings it back.
- **Already over budget:** an action the base takes over its budget on isn't held to the budget, only to its base.
- **The reference:** `scripts/speed-reference.json` holds each action's accepted time. It is a guide, never a failure: an action past it by more than 5% or 50 ms passes, and its result says "above its reference", so small steps that pile up, each within 50 ms of its base, still show. Nothing fails on them: such a creep shows only in the run's summary, until the reference is moved or the slowness fixed.
  - **Why not a failure:** over the same 96 runs, main's own time for submitting a change read from 11% below its reference to 21% above it. Holding a change to its reference failed nine of them, each on a change no slower than its base.
  - **The runner's speed:** runners differ, and the same code read up to 70% slower on one run than another, first paints slowing by a larger share than other actions. So each run takes two speeds, one for first paints and one for other actions, and shows each reference times its kind's speed.
  - **Taking it:** each speed is the middle of the base's times over their references. The summary names both speeds.
  - **When the middle gets faster:** the speed falls, so an action whose time is unchanged reads further above its reference. On 2026-12-17, opening details, editing a cell and opening a note got faster, and the action speed fell from 1.00 to 1.04 down to 0.93 to 0.94. Submitting a change then read about 10% higher against its reference, its time unchanged.
  - **Not a fixed task:** laying out a table of 1,000 rows in the same browser was tried as the speed instead. Over four runs, first paints swung 71% and other actions 54%, and the one task tracked first paints within 11% but other actions only within 15%.
  - **Seeded:** from ten runs of main against itself, each action's middle base time.
  - **Moving it:** only by hand, in a pull request that says which action moves and why; the check never writes it. A pull request that adds an action adds its line, or the action fails with "no reference".
- **Results:** the run's summary lists each action's times and result.
- **Changed seed data** is timed as part of the change, since each version seeds its own.

## Offline

`pnpm check --offline` and `pnpm check:push --offline` work without the internet, once `pnpm offline:prepare` has run while connected, as [Development Setup](development-setup.md#working-offline) describes. This chart is part of [The Local Check](#the-local-check).

```mermaid
flowchart TD
    Offline{"--offline?"}
    Offline -- Yes --> OfflineInCi{"Is CI set?"}
    OfflineInCi -- Yes --> OfflineRefused["Fails: --offline can't be used where CI is set"]
    OfflineInCi -- No --> Prepared{"Has pnpm offline:prepare finished in this copy?"}
    Prepared -- No --> NotPrepared["Fails: not ready to work offline"]
    Prepared -- Yes --> OfflineJobs["Security report runs pnpm security --offline, and Renovate settings is left out"]
    OfflineJobs --> AnyLeft{"Is any job left?"}
    AnyLeft -- No --> NothingLeft["Fails: every job left needs the internet"]
    Offline -- No --> NeedsInternet{"Does a job left need the internet: Security report or Renovate settings?"}
    NeedsInternet -- No --> Run
    NeedsInternet -- Yes --> Connected{"Can this computer reach the internet?"}
    Connected -- No --> NoConnection["Fails, naming --offline"]
    Connected -- Yes --> Run
    AnyLeft -- Yes --> Run["Runs the jobs side by side"]
```

A branch checked offline still needs the Check workflow's full check to pass on its pull request.

## Sharing the Machine

A check runs many linters, type checks, scans and tests side by side, and can use every core of the computer. Several copies of the repository on one computer, each running a check, would slow each other until tests time out.

So checks take turns, two at a time, and stop a step that hangs. A check of documentation alone before a push is quick, so it takes no turn.

A turn is held as a slot file, and a check waiting for one leaves a ticket, so copies take their turns in the order they asked.

```mermaid
flowchart TD
    Ticket["check-turn.mjs leaves a ticket in the checks' slot folder"] --> Free{"Is one of the two turns free for this ticket, in the order the copies asked?"}
    Free -- No --> Wait["Waiting to run a check, naming the turns' holders; it looks again each second"]
    Wait --> Free
    Free -- Yes --> Run["Runs the jobs side by side"]
    Run --> Limit{"Did each job end within FATHOM_CHECK_JOB_SECONDS, 1,800 seconds unless set?"}
    Limit -- No --> Stopped["The job's process group is stopped, its output shown, and it counts as Stopped"]
    Limit -- Yes --> Results["Each job's output, then a table of each one's result and seconds"]
    Stopped --> Results
```

This chart is part of [The Local Check](#the-local-check), which also draws the checks a run makes before its turn.

- **Taking turns:** two copies may hold a turn at a time.
  - `pnpm check`, `pnpm check:push`, and `pnpm test:changed` when it runs tests, each take a turn before running their jobs, once their arguments and the connection are checked.
  - `pnpm test:ui` takes one once the development server answers, since the browser, the server and the database it loads slow a check beside it.
  - `pnpm test` takes one for its package tests only, after the script tests.
  - A package's own test script, such as `pnpm --filter @fathom/server test`, takes one when it runs the whole package, or a folder or part of a name that may match much of it. A run naming test files, such as `pnpm --filter @fathom/server test src/config.test.ts --coverage.enabled=false`, takes no turn and uses at most 2 workers, so a quick check of a few files never waits. Within a check's turn it runs as the check asks, and outside one it stops past a check's time limit too.
- **Waiting:** copies take their turns in the order they asked. A copy that has to wait says so straight away, naming the processes and folders that hold the turns, and how many copies asked first.
- **A check started by a check,** such as `pnpm test:changed` within `pnpm check:push`, uses the turn its check holds.
- **Cores:** each turn sizes its workers for half the cores, leaving two free for the development servers, so the two turns at once never ask for more than the computer has. A copy alone runs more slowly than on every core, but copies wait for a turn no longer than before, which matters with three or four building at once.
- **Workers:** each package's tests use a share of the turn's cores. Four packages have long-running tests: the web app, the server, the database and the seed data. The turn's cores are shared among those of the four a run tests with their database tests, by how much work each has, so on 18 cores the web app's tests alone get 8 workers, and when all four run the server gets 4, the web app 2, and the seed data and the database 1 each. A package that starts test databases gets at most 12, the most measured. `VITEST_MAX_WORKERS` sets the number instead.
- **Side by side:** `pnpm test:changed` runs the script tests and the type check beside the package tests, and leaves them two more cores, so the web app's tests alone get 7 workers there.
- **Measured:**
  - **Workers:** the web app's tests took 106 seconds with 4 workers and 47 with 16. The server's took 224 seconds with 4 and 142 with 12, using about 2.5 cores at 4. The script tests took 29 seconds on about 1.3 cores, and the type check 5 on 1.7.
  - **Shares:** with every package's tests run together beside other copies' checks, the server's took 425 seconds with its share by work, against 687 with 4 workers for each package, and the web app's 310 against 406.
  - **Two at once:** the server's and the web app's tests alone, side by side, slowed each by about a third. A whole `pnpm test:changed` took 489 seconds beside the UI tests and other copies' checks, against 483 alone.
  - **Two turns:** both mean two copies finish sooner side by side than in turn, so two copies hold turns at once.
  - **Half the cores each:** with each turn sized for every core, two turns at once and runs outside a turn took the load average to 35 on 18 cores, and database and UI tests timed out under it.
- **Test databases:** no more than 8 test database servers start at once on one computer.
- **Time limit:** a check stops a job still running after 30 minutes, shows its output up to then, and fails it as Stopped, so a hung job never holds a turn for long. Every package's tests after a change to a shared package took 898 seconds beside other copies' checks, so the limit is twice that. `FATHOM_CHECK_JOB_SECONDS` sets another limit.
  - `pnpm test:changed`, `pnpm test:packages` and `pnpm test`, run alone or within a check, stop each pnpm step they run past the same limit, naming the step, and fail.
  - A step stopped, by the limit or by the check stopping it, has every process it started killed if it hasn't ended two seconds later.
- **Slots and tickets:** they're files in a folder under the system's temporary folder, which only that account on the computer can use. A slot is held until the work is done.
- **Stale turns:** a slot or ticket whose process has ended is taken over or passed, as is a ticket its copy has stopped looking after for a minute.

## From a Change to a Merge

The whole picture: the charts below draw every step the checks take, from a change on its branch to its merge, and the daily scan of `main`, as the scripts and workflows run them. Diamonds are decisions, and each failure is an end of its own.

Other documents own what the charts only name:

- **The people's steps,** such as the screen check and the review: [How Fathom Is Built](../how-fathom-is-built.md#how-a-change-is-made)
- **The rules on `main`:** [Development Setup § Rulesets](development-setup.md#rulesets)

### The Whole Path

"Documentation alone" is as [The Check on GitHub](#the-check-on-github) defines it. No Git hook runs anything: each check runs when its command is run.

```mermaid
flowchart TD
    Change["A change on its branch"] --> TestChanged["pnpm test:changed, as The Changed Tests draws, or pnpm lint:md for documentation alone"]
    TestChanged --> AffectsContainers{"Does it change the containers?"}
    AffectsContainers -- Yes --> TestContainers["pnpm test:containers"]
    AffectsContainers -- No --> FormChange{"Does it change a form's behaviour?"}
    TestContainers --> FormChange
    FormChange -- Yes --> TestUi["pnpm test:ui with the change's files, with pnpm dev running"]
    FormChange -- No --> LocalPassed{"Did everything pass?"}
    TestUi --> LocalPassed
    LocalPassed -- No --> Fix["A round of fixes"]
    Fix --> SecurityInputs{"Did the round change dependencies, the lockfile, a container file or the scans' settings?"}
    SecurityInputs -- Yes --> Security["pnpm security, as The Security Report draws"]
    Security --> SecurityPassed{"Did it pass?"}
    SecurityPassed -- No --> Fix
    SecurityInputs -- No --> TestChanged
    SecurityPassed -- Yes --> TestChanged
    LocalPassed -- Yes --> Rebased{"Pushed before, or rebased onto the latest origin/main?"}
    Rebased -- No --> Rebase["git fetch origin, then rebase onto origin/main"]
    Rebase --> TestChanged
    Rebased -- Yes --> Push["git push, then gh pr create for a new pull request"]
    Push --> CheckWorkflow["The Check workflow on the pull request, as The Check Workflow draws, with CodeQL and the Speed workflow beside it"]
    CheckWorkflow --> Required{"Did Full check pass?"}
    Required -- No --> Fix
    Required -- Yes --> Queue["The maintainer adds it to the merge queue"]
    Queue --> GroupRun["The Check workflow on its group in the queue: the pull request rebased onto main, after those ahead of it"]
    GroupRun --> GroupPassed{"Did Full check pass?"}
    GroupPassed -- No --> Fix
    GroupPassed -- Yes --> Merge["It lands on main by rebasing, as the group's run checked it"]
    Daily["Every day at 05:17 UTC"] --> ScanImages["Scan images daily: pnpm scan:images on main's images and the newest release's"]
```

- **A new push to a pull request** starts a new run of the Check workflow, which cancels the pull request's older run. A run cancelled before it ends fails Full check rather than passing unchecked.
- **A rebase** onto `main` comes only before a branch's first push, since pushed commits are never rewritten. It changes the code, so the tests run again before the push.
- **A merge** goes through the merge queue, which runs the Check workflow on the pull request rebased onto `main`, after those ahead of it, so a branch needn't be up to date, and `main` needs no run of its own.
- **A failed group** takes its pull request out of the queue. Those behind it are rebuilt without it and checked again.
- **The dependency cache:** `main` has no Check run of its own, so the Dependency cache workflow fills its pnpm cache each time the lockfile changes there, for pull requests and merge queue groups to restore.
- **Releases** start from `main` and build and scan their own images, as [Development Setup § Releases](development-setup.md#releases) sets out.

### The Local Check

`pnpm check` and `pnpm check:push` run `scripts/check.sh`. It checks its arguments, its readiness to work offline and the connection first, so a mistake fails at once.

Before a push, it runs only the jobs the change needs. Then, unless the change is documentation alone, it waits for a turn through `scripts/check-turn.mjs`, as [Sharing the Machine](#sharing-the-machine) explains, and runs the jobs.

```mermaid
flowchart TD
    Start["pnpm check or pnpm check:push"] --> Jobs{"--before-push?"}
    Jobs -- Yes --> BeforePush["pnpm test:changed --without-types, and the linters: pnpm lint --no-cache, pnpm format:check, pnpm typecheck, pnpm lint:md, pnpm lint:shell and pnpm lint:duplicates"]
    Jobs -- No --> FullCheck["pnpm test:packages, pnpm security, pnpm test:scripts, the same linters, pnpm lint:licences and pnpm lint:renovate"]
    BeforePush --> Skip{"Are the arguments known, and does each --skip name a job, leaving at least one?"}
    FullCheck --> Skip
    Skip -- No --> SkipFailed["Fails, giving the usage or naming the jobs left"]
    Skip -- Yes --> Scope{"--before-push, and could the changes since origin/main be listed?"}
    Scope -- No --> Offline{"--offline?"}
    Scope -- Yes --> DocsOnly{"Documentation alone?"}
    DocsOnly -- Yes --> DocsJobs["Only Markdown, without a turn"]
    DocsOnly -- No --> ShellChanged{"Did any shell script change?"}
    ShellChanged -- No --> NoShell["Shell scripts is left out"]
    ShellChanged -- Yes --> Offline
    NoShell --> AnyNeeded{"Is any job the change needs left, after --skip?"}
    DocsJobs --> AnyNeeded
    AnyNeeded -- No --> NoneNeeded["Fails: every job this change needs is skipped"]
    AnyNeeded -- Yes --> Offline
    Offline -- Yes --> OfflineInCi{"Is CI set?"}
    OfflineInCi -- Yes --> OfflineRefused["Fails: --offline can't be used where CI is set"]
    OfflineInCi -- No --> DocsOffline{"Documentation alone before a push?"}
    DocsOffline -- Yes --> Holds
    DocsOffline -- No --> Prepared{"Has pnpm offline:prepare finished in this copy?"}
    Prepared -- No --> NotPrepared["Fails: not ready to work offline"]
    Prepared -- Yes --> OfflineJobs["Security report runs pnpm security --offline, and Renovate settings is left out"]
    OfflineJobs --> AnyLeft{"Is any job left?"}
    AnyLeft -- No --> NothingLeft["Fails: every job left needs the internet"]
    Offline -- No --> NeedsInternet{"Does a job left need the internet: Security report or Renovate settings?"}
    NeedsInternet -- No --> Holds
    NeedsInternet -- Yes --> Connected{"Can this computer reach the internet?"}
    Connected -- No --> NoConnection["Fails, naming --offline"]
    Connected -- Yes --> Holds
    AnyLeft -- Yes --> Holds{"Started by a check that already holds a turn, or documentation alone before a push?"}
    Holds -- Yes --> Run
    Holds -- No --> Ticket["check-turn.mjs leaves a ticket in the checks' slot folder, then runs check.sh again in its turn"]
    Ticket --> Free{"Is one of the two turns free for this ticket, in the order the copies asked?"}
    Free -- No --> Wait["Waiting to run a check, naming the turns' holders; it looks again each second"]
    Wait --> Free
    Free -- Yes --> Run["Runs the jobs side by side"]
    Run --> Limit{"Did each job end within FATHOM_CHECK_JOB_SECONDS, 1,800 seconds unless set?"}
    Limit -- No --> Stopped["The job's process group is stopped, its output shown, and it counts as Stopped"]
    Limit -- Yes --> Results["Each job's output, then a table of each one's result and seconds"]
    Stopped --> Results
    Results --> AllPassed{"Did every job pass?"}
    AllPassed -- No --> ChecksFailed["Fails: these checks failed, naming them"]
    AllPassed -- Yes --> Passed["Passes; the turn's slot is freed either way"]
```

- **Package tests:** each package runs `vitest run --coverage` through `scripts/package-test.mjs`, which fails below the thresholds [Coverage Enforcement](../standards/testing.md#coverage-enforcement) sets; how many workers and test databases they use is in [Sharing the Machine](#sharing-the-machine).
- **Renovate settings:** passes at once unless `renovate.json` changed, as [Checks and Tests](development-setup.md#checks-and-tests) sets out.
- **A container runtime:** Package tests, Security report, Licences and Renovate settings each fail, naming it, when no container runtime is running.
- **Licences:** checks that every file states its copyright and licence, with the REUSE tool. The script tests check each header's layout.
- **Duplicates:** fails when the change copies a block of code, as [Checks and Tests](development-setup.md#checks-and-tests) sets out. Older copies, and edits inside them, don't fail it, so their number can only go down.

### The Changed Tests

`pnpm test:changed`, run by `pnpm check:push` or on its own, chooses the tests in `scripts/test-changed.mjs`, and checks the coverage of what the change touches, as [Coverage of a Change](#coverage-of-a-change) sets out. Whenever any package's tests run, it also runs `pnpm typecheck`, as GitHub's check does, since the tests compile without checking types; its build is incremental, so it checks again only what changed. `pnpm check:push` passes `--without-types`, since its own Types job checks them beside it.

The script tests, the type check and the package tests run side by side, so a run holds its turn only as long as the longest of them takes.

```mermaid
flowchart TD
    Start["pnpm test:changed"]
    Uncommitted{"--uncommitted?"}
    Uncommitted -- Yes --> SinceHead["The paths changed since HEAD, and new files git doesn't ignore"]
    Uncommitted -- No --> SinceBase["The paths changed since the branch left origin/main, committed or not, and new files git doesn't ignore"]
    Start --> Arguments{"Is every argument known?"}
    Arguments -- No --> UnknownArgument["Fails with exit status 2"]
    Arguments -- Yes --> Uncommitted
    SinceHead --> Listed{"Could git list the changes?"}
    SinceBase --> Listed
    Listed -- No --> NotListed["Fails, naming the git command"]
    Listed -- Yes --> AnyCode{"Is any path other than documentation alone?"}
    AnyCode -- No --> NoTests["No tests run, and it passes"]
    AnyCode -- Yes --> Turn["Takes a check's turn, unless the check that started it holds one"]
    Turn --> Outside{"Is any path outside a package's folder in apps/ or packages/, other than a Help page, a script's Node.js module other than those that start the package tests, or a file in .github/?"}
    Outside -- Yes --> Everything["pnpm test:scripts, beside every test of every package, with all their coverage"]
    Outside -- No --> Scripts["pnpm test:scripts, beside the package tests chosen below"]
    Scripts --> Whole{"Is any path in a package but not a script in its src folder, such as its settings, stylesheets or migrations?"}
    Whole -- Yes --> WholePackages["Every test of those packages and of every package that depends on them, with all their coverage"]
    Whole -- No --> Imported
    WholePackages --> Imported{"Is any path a script in a package's src folder, or a Help page?"}
    Imported -- Yes --> Related["vitest related: the tests importing those files, in the packages that hold or depend on them and haven't run whole, measuring the coverage of the changed source files alone"]
    Related --> SharedAlone{"Is a package reached only through one both apps use, or is --unit given?"}
    SharedAlone -- Yes --> UnitAlone["Its tests that need a database are left out; with --unit, coverage is shown, not checked"]
    SharedAlone -- No --> InTime
    UnitAlone --> InTime
    Imported -- No --> InTime{"Did each pnpm step end within FATHOM_CHECK_JOB_SECONDS, 1,800 seconds unless set?"}
    Everything --> InTime
    InTime -- No --> TooLong["The step and every process it started are stopped, naming it, and it fails"]
    TooLong --> Outcome
    InTime -- Yes --> Outcome{"Did every run pass, coverage and the type check included?"}
    Outcome -- No --> TestsFailed["Fails"]
    Outcome -- Yes --> TestsPassed["Passes"]
```

- **A removed file** runs nothing of its own, since whatever imported it changed too.
- **Tests that need a database** are told from unit tests by what they import, in `scripts/database-tests.mjs`.
  - **With `--unit`:** they are left out, coverage is shown without being checked, and the web app's tests get the cores they'd have used.
  - **After a change both apps use,** such as one in `packages/shared`, they are left out of each package the change isn't in, and the run says so. The change reaches nearly every test, and GitHub's check runs them all.
  - **Measured:** every package's unit tests took 201 seconds beside other copies' checks, the server's 17 to 56 of them, where its tests with a database take 4 to 14 minutes.

### The Security Report

`pnpm security` runs `scripts/security-report.sh`: the Security report job of `pnpm check`, and the scans the [Security Plan](../security/security-plan.md#vulnerability-scanning) requires.

```mermaid
flowchart TD
    Start["pnpm security"] --> Runtime{"Inside the repository, with a container runtime running?"}
    Runtime -- No --> NoRuntime["Fails, naming what's missing"]
    Runtime -- Yes --> Offline{"--offline?"}
    Offline -- Yes --> OfflineInCi{"Is CI set?"}
    OfflineInCi -- Yes --> OfflineRefused["Fails: --offline can't be used where CI is set"]
    OfflineInCi -- No --> Prepared{"Has pnpm offline:prepare fetched the scanners, their rules and Trivy's database?"}
    Prepared -- No --> NotPrepared["Fails, naming what's missing"]
    Prepared -- Yes --> Cache
    Offline -- No --> Connected{"Can this computer reach the internet?"}
    Connected -- No --> NoConnection["Fails, naming --offline"]
    Connected -- Yes --> Pull["Pulls each scanner's image not already here, trying again after a wait, so a registry's passing fault doesn't fail the report"]
    Pull --> Cache{"Is this copy's Trivy cache free of another pnpm security, pnpm scan:images or pnpm publish:images?"}
    Cache -- No --> CacheHeld["Fails, naming the process that holds it"]
    Cache -- Yes --> ImagesChanged{"Online, and did anything the images' scan depends on change since origin/main, or can't that be told?"}
    ImagesChanged -- Yes --> BuildImages["Builds the images, beside the scans"]
    ImagesChanged -- No --> Scans
    BuildImages --> Scans["Side by side: pnpm audit, online only; Gitleaks on the files and the checked-out commit's history; Semgrep; Trivy on the dependencies, reusing an unchanged scan, then the configuration"]
    Scans --> ScanImages["Trivy on the built images, if any"]
    ScanImages --> FixDates["fix-dates.mjs finds when each fix was released"]
    FixDates --> Summary["security-summary.mjs writes summary.md in output/security/"]
    Summary --> Findings{"Is a fix overdue, or of no known release date, is any other finding critical or high, or did a scan not complete, such as when Trivy's database couldn't be updated?"}
    Findings -- Yes --> ReportFailed["Fails"]
    Findings -- No --> ReportPassed["Passes"]
```

### The Check Workflow

`.github/workflows/check.yml` runs on each pull request's pushes and each group in the merge queue. **Full check** is the one check a merge needs; every other job feeds it. CodeQL's code scanning and the Speed workflow run beside it, their results shown but never blocking a merge.

```mermaid
flowchart TD
    Event{"What started the run?"} -- "A push to a pull request" --> Fork{"From an outside contributor's fork?"}
    Fork -- Yes --> Approval["Waits for the maintainer's approval to run"]
    Fork -- No --> Starts
    Approval --> Starts
    Event -- "A group in the merge queue" --> Starts["The run starts its first jobs side by side"]
    Starts --> Check["Check without package tests: pnpm check --skip Package tests, every job at once"]
    Starts --> Decide["Decide what the change needs: documentation-only.mjs; a change that can't be told isn't documentation alone"]
    Decide --> DocsOnly{"Did the decision succeed, with more than documentation?"}
    DocsOnly -- Yes --> Parts{"A group in the merge queue whose changes since its base reach no server test, as merge-queue-parts.mjs decides?"}
    Parts -- No --> Packages["Package tests on seven runners: web 1 of 3, 2 of 3 and 3 of 3, and server 1 of 3, 2 of 3 and 3 of 3, each keeping its coverage report; and the rest"]
    Parts -- Yes --> PackagesChanged["Package tests on four runners: web 1 of 3, 2 of 3 and 3 of 3, each keeping its coverage report; and the rest"]
    Packages --> PartsPassed{"Did every Package tests runner pass?"}
    PackagesChanged --> PartsPassed
    PartsPassed -- No --> CoverageSkipped["Coverage is skipped"]
    PartsPassed -- Yes --> Coverage{"Coverage, for each package split across runners: are all 3 of its reports there?"}
    Coverage -- No --> MissingReports["Coverage fails, naming the reports missing"]
    Coverage -- Yes --> MergeCoverage["The package's test:merge checks its merged coverage"]
    DocsOnly -- No --> Skipped["Package tests, Coverage and Container tests are skipped"]
    CoverageSkipped --> Full
    DocsOnly -- Yes --> ReachesContainers{"A pull request, or a group in the merge queue whose changes reach what the containers are built or tested from?"}
    ReachesContainers -- Yes --> TestContainers["Container tests: pnpm test:containers builds the images and tests them, and updates the previous release to them, as The Update Test draws"]
    ReachesContainers -- No --> ContainersSkipped["Container tests are skipped"]
    TestContainers --> Full
    ContainersSkipped --> Full
    Check --> Full{"Full check: did the decision and Check without package tests pass, and did Package tests, Coverage and Container tests pass, or, for documentation alone, skip, with Container tests skipped too where the group doesn't reach them?"}
    MergeCoverage --> Full
    MissingReports --> Full
    Skipped --> Full
    Full -- No --> FullFailed["Full check fails"]
    Full -- Yes --> FullPassed["Full check passes"]
```

- **Time limits:** Check without package tests, each Package tests runner and Container tests stop after 60 minutes, each Coverage runner after 15, Decide what the change needs after 10 and Full check after 5, and each job of `pnpm check` after its own limit, as [The Local Check](#the-local-check) draws.
- **A failure in one part** fails Full check, though the other parts still run to the end, so a run reports every failure at once.
- **A lighter merge queue run:** each pull request in a group already passed the whole check, so a group runs the server tests and the container tests only when its changes since its base reach them, as `scripts/merge-queue-parts.mjs` decides. A group whose changes can't be told runs everything.
  - **Server tests:** all of them, split as on a pull request, when the group's changes reach any, as `pnpm test:changed` would choose them, and when it changes any file in `apps/server`, a removed test included, `packages/db`, `packages/test-utils` or `.github/`, which can reach any server test whatever imports them. Otherwise none.
  - **Why not only those reached:** they would run on one runner. A change to one data layer file reached 214 of the server's 289 test files, 273 seconds on a developer's computer, far longer on one runner than the split takes.
  - **Container tests:** only when the group changes what the images are built from or the container tests import: `deploy/`, `scripts/container-tests/`, the server's, the web app's, the shared and the database packages' code other than tests, the Help pages, the test helpers' code, the release scripts the update test reads, `scripts/release.mjs` and `scripts/update-check.mjs`, or a file that decides the image scan, as [The Security Report](#the-security-report) describes.

### The Update Test

`scripts/container-tests/update.test.mjs`, one of the container tests, updates an installation of the previous release to the change's images, as [Installing Fathom § Updating](../operations/installing-fathom.md#updating) sets out, so a change that would lose or alter a team's data fails before it merges.

```mermaid
flowchart TD
    Start["pnpm test:containers"] --> Previous{"Is there a full release in the commit's history?"}
    Previous -- No --> Skipped["Skipped: there is no full release yet"]
    Previous -- Yes --> Install["The newest one's own Compose file and published images, pulled and started"]
    Install --> Seed["Its own fictional data added, by its own seed"]
    Seed --> Before["Its proxy and application stopped, then the database read: its schema, and each table's rows"]
    Before --> Update["The change's images built, and its migrations run on the same database"]
    Update --> Migrated{"Did the migrations finish?"}
    Migrated -- No --> Failed["Fails"]
    Migrated -- Yes --> After["The database read again, before the application starts"]
    After --> Started{"Did every container start healthy?"}
    Started -- No --> Failed
    Started -- Yes --> Rows{"Does every table keep all its rows?"}
    Rows -- No --> Failed
    Rows -- Yes --> Patch{"Is the next release a patch?"}
    Patch -- Yes --> Same{"Are the schema and every table's rows as they were?"}
    Same -- No --> Failed
    Patch -- No --> SignIn
    Same -- Yes --> SignIn{"Does a seeded account sign in and see the people kept?"}
    SignIn -- No --> Failed
    SignIn -- Yes --> Passed["Passes"]
```

- **The previous release:** the newest full release among the tags in the commit's history whose images are published, leaving out candidates. A release tagged before its images are out is passed over until they are, so merge queue runs don't fail in between. Only the registry's answer that an image is unknown passes a release over: any other failure to look one up, such as no network, fails the test, naming it, as does finding no release's images. The daily image scan instead fails while the newest release's images can't be pulled, since it checks what people run.
  - **Its images:** from `FATHOM_REGISTRY`, `ghcr.io/ribbitworks` unless set, for linux/amd64, as a server runs them. On another processor, such as an Apple computer's, they run more slowly, emulated, and the change's images, built for that processor, take over the database from them, which no server does.
  - **Its seed:** from a `git archive` of its tag, with its own packages installed, so its data fits its own schema. The database's port is open on this computer alone while the test runs, for the seed to reach it.
- **The database read:** as the database's superuser, who sees every table: the schema from `pg_dump`, without its comments, and each table's number of rows and a digest of them, in byte order.
  - **Before:** once the previous release's application has stopped, so nothing writes between the reads.
  - **After:** once the change's migrations have run, before its application starts and tidies its stored files.
- **A patch:** the next release is a patch when the commits since the previous release hold no feature and no breaking change, as `pnpm release` picks the version. A patch named with `pnpm release --version` over such commits is refused there instead if the migrations have changed.
  - **In a patch:** nothing in the database may change: not the schema, and not a row, since a patch has no migrations, as [Code Review Standards § Correctness](../standards/code-review.md#correctness) sets out.
  - **Otherwise:** migrations may add and change tables, rows and the schema, converting the data installations hold. Every table still keeps all its rows.
  - **A table dropped or renamed on purpose:** fails as gone, so the migration's pull request changes the test's rule with it.
- **When:** with the other container tests, as [The Check Workflow](#the-check-workflow) draws: on every pull request but documentation alone, so on every one that adds a migration, and on a merge queue group that changes what the containers are built or tested from. Also before each release, as [Making a Release](development-setup.md#making-a-release) sets out.
- **History:** the Container tests job checks out the whole history and its tags, to find the previous release and the commits since it.
- **One at a time:** `pnpm test:containers` runs its test files in turn, since each builds images and starts its own installation.
