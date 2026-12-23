---
title: "Development Setup"
category: "Guide"
audience: "Contributors"
applies_to: ["package.json", "scripts/**", ".github/**"]
dependencies: ["docs/design/architecture.md", "docs/standards/testing.md", "docs/design/checks-and-ci.md"]
last_updated: "2026-12-23"
---

# Fathom: Development Setup

How the repository is organized, how to run Fathom on your machine, its fictional data, how releases are made, and the repository's settings on GitHub.

- The libraries are chosen in [ADR 0002](../adr/0002-libraries.md), and the platforms listed in [Supported Platforms](../operations/supported-platforms.md).

## Repository Layout

The repository is a pnpm workspace:

```text
apps/
  web/                    React front end, built with Vite
  server/                 Fastify API server, which also serves the built front end
packages/
  shared/                 Zod schemas, shared types, and constants used by both apps
  db/                     Drizzle schema, migration files, and the migration runner
  fixtures/               Building blocks for fictional records, used by seed and tests
  seed/                   Fictional data and development accounts
  test-utils/             Test data factories and test helpers
deploy/
  compose.yaml            Production container setup, also run on development machines
  compose.dev.yaml        The development database
  compose.env.example     The host settings compose.yaml reads
  fathom.env.example      The application's settings
  backup.sh               Backs up, restores and tests backups on a server
  backup.env.example      The settings backup.sh reads
  docker/                 Container image definitions and database initialization
scripts/                  Development, check, and release scripts
.github/actions/setup/    The setup shared by the workflows' jobs that need the dependencies: pnpm, Node.js and the dependencies
.github/workflows/        The workflows that run the full check and the container tests, time a change's main actions, draft a release for each tag, publish a release's images, scan images daily, and fill the dependency cache on GitHub
.github/release.yml       How a release's generated notes are grouped
.github/ISSUE_TEMPLATE/   The forms for filing issues on GitHub, one for each kind
docs/                     Documentation, with the Help pages in docs/help/, which the front end builds in
LICENSES/                 Licence texts, as the REUSE specification requires
vendor/ai-toolkit/        The shared standards and agent rules, a git submodule. Fathom runs without it
```

- **Data access layer:** `apps/server/src/data/`. Every read of protected data goes through its class checks.
  - `packages/db` holds the schema, the migrations and the database client.
  - A lint rule lets only these import `packages/db`: the data access layer, the server's start-up code, the commands run beside it, `seed`, `test-utils`, the server's test helpers, and tests. Other code may use only its types.
- **Shared code:** Only `packages/shared` is used by both the front end and the server, so server-only code never reaches the browser.
- **Development-only packages:** `fixtures`, `seed` and `test-utils` never reach the runtime image, and the server never depends on them. `scripts/runtime-image.test.mjs` checks this.
  - The server exports its account and sign-in code only for `seed`, which creates and deactivates the development accounts with it. That code checks no permissions, so the server's own routes call it only after checking them.
  - The server also exports its access rules and data access layer. `seed` makes its drafts and posts its messages through them as the personas, with their permissions checked as anyone's are.
- **Root configuration:** the workspace, the shared TypeScript, linting and formatting settings, the pinned Node.js and pnpm versions, and the Renovate settings.

## Local Development

Fathom is developed on the machines and container runtimes that [Supported Platforms](../operations/supported-platforms.md#development-platforms) lists. Development uses fictional data only.

### Prerequisites

- **On Windows, WSL2** with a Linux distro, set up as [Developing on Windows](#developing-on-windows) sets out. Everything below then runs inside the distro.
- **A container runtime,** installed and running. On Windows, Docker Engine inside the distro.
- **mkcert,** for the local HTTPS certificate.
- **Homebrew or fnm,** so the bootstrap script can install Node.js.
- **openssl,** to make the development secrets. macOS has it.
- **lsof,** optional. Without it, `pnpm dev` and `pnpm dev:stop` can't find or stop servers still running. macOS has it.
- **For the UI tests on Linux and WSL2:** Chromium's and WebKit's system libraries, from `pnpm --filter @fathom/web exec playwright install-deps chromium webkit`, which uses sudo. Also `libnss3-tools`, before `mkcert -install`, so Chromium trusts the local certificate.

### First Run

1. Clone the repository and open a terminal in it. To work with an AI coding agent, also run `git submodule update --init --recursive`, which fetches the shared standards it follows.
   - Run it again after a pull or a switch that moves them. Until then Git shows `vendor/ai-toolkit` as changed, and `pnpm release` refuses.
1. Run `bash scripts/dev-bootstrap.sh`.
   - It installs fnm unless it's already there, then the Node.js version in `.node-version`, the pnpm version in `package.json` for that Node.js, even when another Node.js's pnpm is on the path, and the dependencies.
   - It's safe to run again at any time.
   - Add `--configure-shell` to add fnm to your shell profile, so each new terminal finds Node.js and pnpm.
1. Run `eval "$(fnm env --use-on-cd)"`, so this terminal finds the Node.js and pnpm the script installed. If fnm isn't in your shell profile, run it again in each new terminal.
1. Run `pnpm dev:setup` to create the development secrets and the HTTPS certificate. mkcert may ask for your password the first time.
1. Run `pnpm dev:reset` to create the database with the [fictional data](#fictional-data) and start Fathom.

Fathom opens at `https://localhost:8443`. Sign in with any of the [development accounts](#development-accounts), using the password `pnpm dev:reset` printed.

- Ctrl+C stops Fathom.
- `pnpm dev` starts it again, keeping the data.

### Developing on Windows

Fathom is developed on Windows inside WSL2, with the same scripts as on Linux.

1. In a terminal opened as administrator, run `wsl --install`, then restart. It installs WSL2 and Ubuntu.
1. Inside the distro, install Docker Engine, following Docker's instructions for the distro, not Docker Desktop. WSL2 runs it with systemd.
1. Clone the repository into the distro's own files, such as under your home folder, not under `/mnt/c`, where files are much slower.
1. Follow [First Run](#first-run) inside the distro.
1. So Windows browsers trust the local certificate, copy `rootCA.pem` from the folder `mkcert -CAROOT` prints to Windows, and add it to your trusted certificates with `certutil -addstore -user Root rootCA.pem`.

Fathom then opens at `https://localhost:8443` in a Windows browser, since WSL2 passes `localhost` through to the distro.

### Ways to Run Fathom

- **Development mode,** with `pnpm dev`:
  - PostgreSQL runs in a container. The server and front end run on the machine and reload when their code changes.
  - The front end's development server passes API requests to the server, so the browser sees one HTTPS address.
  - That development server doesn't send the server's security headers, so a test checks that the built front end needs no inline scripts, which those headers block.
  - Every browser tab and UI test reaches the server from one address through Vite, so the server allows more requests and wrong passwords a minute than in production, as the [Security Plan](../security/security-plan.md#denial-of-service) sets out.
  - The development server prepares the packages pages load in `apps/web/node_modules/.vite/`. The front end's tests keep theirs in `apps/web/node_modules/.vite-tests/` instead, so they can run beside `pnpm dev` without taking its packages away.
  - It serves HTTPS over HTTP/2 with at most 100 requests at once on a connection, so WebKit, the engine Safari uses, keeps its connections when a page is driven in several browser contexts at once.
- **Production-like mode,** with `pnpm stack:up`:
  - The containers in the [Architecture](architecture.md) run with Docker Compose, over HTTPS, with the same network isolation as production.
  - It runs at `https://localhost:9443`, or the port for the copy's clone number, so development mode can run beside it.
  - Its images are built for the machine's own processor, so they run at full speed. A server runs a release's images, which are built for linux/amd64.
  - The container tests run in this mode, with throwaway secrets.
- **Images for tests:** Development mode and the database and container tests build images for the machine's own processor too. The security report scans separate linux/amd64 builds, so it scans what production runs.

### Version and Build

- **The version** is the nearest release tag in the commit's history, such as `v0.3.0`, so a release is made by tagging it and no file keeps a copy that could fall out of step.
  - A release tag is a semantic version, with or without a pre-release such as `-rc.1`, and without build metadata. When several mark one commit, the highest is used.
  - A build past a release names how many commits past it it is; a build before the first release is Unreleased.
  - Every package keeps the version 0.0.0.
- `scripts/lib.sh` reads the release, the commit and the commit's date from git, for Help's [About box](visual-design.md#layout).
- The commit's date is its committer's clock, not the day of the build, so building one commit always gives the same image.
- The image build can't see `.git`, so the scripts pass these in as build arguments.
- When the files differ from the commit, it's shown with `-modified` after it, since the commit alone wouldn't say what is running.
- Development mode reads them when `pnpm dev` starts, so it keeps naming that commit as the code changes.
- `FATHOM_VERSION`, `FATHOM_COMMIT` and `FATHOM_COMMIT_DATE` override them, such as when building from a copy without `.git`.

### Several Copies on One Machine

Each copy of the repository can run both modes and their tests beside the others once it has its own clone number, from 1 to 9.

- Give a copy its number with `pnpm dev:setup <number>`. It's kept in the git-ignored `.dev/clone`.
- A copy with a number, 1 included, carries it in its names, such as `fathom-dev-1` and `fathom-stack-1`.
- A single copy with no number keeps the plain names, `fathom-dev` and `fathom-stack`, and clone 1's ports.
- In development mode, the top bar and the browser tab's title show the clone number, and the top bar shows the branch `pnpm dev` started on.
- Each copy has its own database and database image, containers, images, scanner cache, and these ports:

| Clone | Development mode | Development server's API | Development database | Production-like mode |
| --- | --- | --- | --- | --- |
| 1 | 8443 | 8444 | 5432 | 9443 |
| 2 | 8453 | 8454 | 5433 | 9453 |
| 3 | 8463 | 8464 | 5434 | 9463 |
| 4 | 8473 | 8474 | 5435 | 9473 |
| 5 | 8483 | 8484 | 5436 | 9483 |
| 6 | 8493 | 8494 | 5437 | 9493 |
| 7 | 8503 | 8504 | 5438 | 9503 |
| 8 | 8513 | 8514 | 5439 | 9513 |
| 9 | 8523 | 8524 | 5440 | 9523 |

Each clone number adds 10 to the clone before it, or 1 for the development database.

**Signing in to several copies:** Browsers keep cookies apart by host but not by port, so Fathom names its sign-in cookie after the port. Each copy and mode keeps its own sign-in, and one browser can stay signed in to all of them.

#### Setting Up Another Copy

1. Clone the repository into a folder of its own, and run the bootstrap script there, as in [First Run](#first-run).
1. In the new copy's folder, set `other` to the folder of a copy already set up, and `number` to the new copy's clone number, then paste:

   ```bash
   other=../fathom
   number=2
   mkdir -p .dev
   cp -R "${other}/.dev/." .dev/
   pnpm dev:setup "${number}"
   pnpm dev:reset
   ```

- Copying `.dev/` keeps the same development accounts' password in every copy.
- It also copies the other copy's clone number, so run `pnpm dev:setup <number>` straight after. Until then the new copy uses the other's database, and `pnpm dev:reset` would delete it.
- `pnpm dev:setup` prints the copy's address, such as `https://localhost:8453` for clone 2.

#### Giving a Number to a Copy That Had None

The copy gets new names, and so a new, empty database.

- Run `pnpm dev:reset` to create and seed it. Nothing carries over from the old one.
- The old database and scanner cache stay on the machine. The old containers keep clone 1's ports while they run.
- To remove the old containers and database: `docker compose --project-name fathom-dev --file deploy/compose.dev.yaml down --volumes`.
- To remove the old cache: `docker volume rm fathom-trivy-cache`.

### HTTPS

- Both modes use a certificate made with mkcert and kept in the git-ignored `.dev/` folder.
- mkcert's certificate authority key stays in mkcert's own folder. It's never shared or copied into the repository.
- Node.js tools that call Fathom over HTTPS trust it through `NODE_EXTRA_CA_CERTS`.
- Production uses a certificate from whoever runs Fathom, as [Securing Your Environment](../operations/securing-your-environment.md#certificates-and-secrets) sets out.

### Secrets and Configuration

- **Development secrets:** `pnpm dev:setup` generates them, such as database passwords, into the git-ignored `.dev/` folder. Production secrets never go on development machines.
- **Example configuration:** `deploy/fathom.env.example` lists every setting with placeholder values. A test keeps it in step with the settings the code reads.
- **Database roles:** The development database has the same separate migration and application roles as production. Integration tests connect as the application role, so a missing permission fails a test.

### Common Commands

#### Running Fathom

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start development mode: the database with migrations applied, the server and the front end, and open Fathom in the browser |
| `pnpm dev --built` | The same, serving the front end's production build, such as to time it, without reloading when code changes |
| `pnpm dev:stop` | Stop this clone's server and front end, leaving the database running |
| `pnpm dev:reset` | Delete the database, create it again with the fictional data and development accounts, print their password, and start development mode |
| `pnpm stack:up`, `pnpm stack:down`, `pnpm stack:reset`, `pnpm stack:logs` | Start, stop, delete the data of, and follow the logs of production-like mode |
| `pnpm build` | Build the front end into `apps/web/dist`, which the server serves when `FATHOM_WEB_ROOT` points to it |

- `pnpm dev` first stops this clone's server and front end if they're running, so running it again restarts them.
- If another program or clone holds one of its ports, `pnpm dev` fails, naming that process, and stops nothing.
- Set `FATHOM_DEV_PORT` and `FATHOM_DEV_API_PORT` to use other ports, and `FATHOM_DEV_OPEN=false` to not open the browser.
- Ctrl+C stops the server and front end. The database keeps running until `pnpm db:down`.

#### The Database

| Command | What it does |
| --- | --- |
| `pnpm db:up`, `pnpm db:down` | Start and stop the development database, reachable only from this machine |
| `pnpm db:migrate` | Apply the migrations, as the migration role |
| `pnpm db:reset` | Delete the database, create it again and apply the migrations |
| `pnpm db:seed` | Add the fictional data and the development accounts, unless they're there, and print the accounts' password |
| `pnpm db:unseed` | Remove the fictional data, keeping what was added by hand, as [Fictional Data](#fictional-data) sets out, deactivate the accounts and forget the views they last showed and their settings |
| `pnpm db:reseed` | `pnpm db:unseed`, then `pnpm db:seed`, stopping if removing fails |
| `pnpm db:seed:accounts` | Add only the [development accounts](#development-accounts), to try Fathom as a new organization would |
| `pnpm files:space` | Print the room files use, by table and by person, in amounts only, as `scripts/file-space.sh` runs it |

#### Accounts

| Command | What it does |
| --- | --- |
| `pnpm account:create --name <name> --email <email> [--role <role>]` | Create an account and print its one-time password |
| `pnpm admin:create --email <email>` | Create the Fathom Administrator account and print its one-time password |
| `pnpm stack:create-account` and `pnpm stack:create-administrator` | The same, in production-like mode while it runs |

- An account holds Team Member unless `--role` names another starting role, as [Roles](../product/roles.md) names it, in lowercase with hyphens, such as `workforce-administrator`.
- Each new account changes its password at first sign-in.
- `pnpm admin:create` does nothing once any account holds the Administrator role.
- `pnpm account:create` refuses a name another account has, as the Accounts page does. `pnpm admin:create` and the seed take their names whatever other accounts are named, so access can always be restored, and the seed's Fathom Administrator can follow the one `pnpm admin:create` made.

#### Checks and Tests

| Command | What it does |
| --- | --- |
| `pnpm check` | Every linter, every test and the security report: the full check from the [Testing Standards](../standards/testing.md#running-tests), which the Check workflow runs on every pull request, as [Checks and CI](checks-and-ci.md#the-check-on-github) sets out; its `--skip` and `--offline` options are described below the table |
| `pnpm check:push` | The tests and linters a change needs, side by side, optional before a push, as [Checks and CI § The Local Check](checks-and-ci.md#the-local-check) draws. It lists each one's result and time, and names any that failed. `--skip` and `--offline` work as for `pnpm check` |
| `pnpm test` | Every test: the script tests, then every package's |
| `pnpm test:changed` | The tests a change can affect, and the type check, failing when a changed source file, or a package running every test, falls short of its coverage, as on GitHub; with `--uncommitted`, only the work not yet committed; with `--unit`, no test that needs a database, and coverage shown without being checked; with `--without-types`, no type check, as `pnpm check:push` runs its own |
| `pnpm test:scripts` | The script tests alone |
| `pnpm test:packages` | Every package's tests; with `--filter` and a package, such as `--filter @fathom/web`, only those packages, as pnpm chooses them |
| `pnpm test:containers` | The container tests: users reach Fathom only through the proxy, the application and database can't reach the internet, the application image holds none of the tests or the files only they use, and an update from the previous release keeps every row, as [Checks and CI § The Update Test](checks-and-ci.md#the-update-test) sets out. It pulls that release's images, so it needs the internet |
| `pnpm test:ui` | The UI tests in a real browser, against this copy's development server, which must be running, after reseeding its fictional data, as [ADR 0013](../adr/0013-ui-tests.md) sets out. With files listed after it, only those, as [Checks and CI § Before a Pull Request](checks-and-ci.md#before-a-pull-request) sets out. It waits for a check's turn first, as [Sharing the Machine](checks-and-ci.md#sharing-the-machine) sets out |
| `pnpm typecheck` | Type checking across the workspace |
| `pnpm lint`, `pnpm lint:md`, `pnpm lint:shell`, `pnpm lint:licences`, `pnpm lint:renovate`, `pnpm lint:duplicates` | Each linter on its own. `pnpm lint:renovate` validates `renovate.json` with Renovate's own validator, only when it has changed since `origin/main` |
| `pnpm format`, `pnpm format:check` | Format the source files, or only check that they're formatted |

- **`pnpm lint:duplicates`** runs jscpd as `.jscpd.json` sets it up, over the code in `apps/`, `deploy/`, `packages/` and `scripts/`, but not the fictional data in `packages/fixtures/`. It finds each block of 100 tokens or more repeated between two files, or within one, both in the working copy and where the branch left `origin/main`.
  - **Fails:** where two files repeat more of each other than they did there, naming each copy's two places. A new file counts, committed or not.
  - **Passes:** over older copies, an edit inside one, and a renamed file that holds one, so the number of copies can only go down.
- **`pnpm check --skip`** and a job's name, such as `--skip "Package tests"`, leaves that job out, as the Check workflow does where other runners run it.
- **`pnpm check` without a connection to the internet** stops before starting, naming `--offline`, which leaves out the Renovate settings and the scans that need the internet, once `pnpm offline:prepare` has run, as [Working Offline](#working-offline) describes.
- **The speed check** runs on GitHub alone, as [Checks and CI](checks-and-ci.md#the-speed-check) sets out. To run it by hand, comparing a branch with where it left `main`, run `gh workflow run speed.yml --ref <branch>`.
- **`pnpm test:ui`'s first run** downloads Chromium and WebKit, so it needs the internet; `pnpm offline:prepare` doesn't fetch it.
- **A failed UI test** keeps its trace in `.tmp/ui-tests/`, which holds a development account's session, and `.tmp/ui-accounts/` keeps each account's session for the run, so neither is shared. Neither holds the password.

`pnpm lint` keeps a cache in `.tmp/eslint/`, so unchanged files aren't linted again. `pnpm check` and `pnpm check:push` lint without it, since a change to one file's types can break another file. ESLint may use up to 6 GB of memory, since linting every file comes close to Node.js's usual limit of 4 GB.

#### Security and Upkeep

| Command | What it does |
| --- | --- |
| `pnpm security` | The security report, in a dated folder under `output/security/`; with `--offline`, without the dependency audit and the image scans, which need the internet |
| `pnpm offline:prepare` | Fetch what `pnpm check --offline` needs, while connected: the scanners' images, Semgrep's rules, Trivy's database, and the database image with that day's security fixes |
| `pnpm scan:images` | The daily image scan, as [Releases](#daily-image-scan) describes |
| `pnpm updates` | List dependency updates, in `output/updates/`, changing nothing. On GitHub, the Renovate app opens one pull request a month for every minor and patch update, and one for each major update once approved on its dependency dashboard, as `renovate.json` sets out, at most five open at once apart from security fixes, the container images' and Node.js's patch and digest updates, and PostgreSQL's minor releases, which come at once |
| `pnpm reset-caches` | Remove the scanners' cached data, ESLint's cache and Vitest's caches of compiled files, which the next run rebuilds. It waits for any package tests running on this computer to finish first |
| `pnpm prune-reports [days]` | Delete local reports older than the given days, 365 by default, always keeping security reports for a year |

- `pnpm security` runs its scans side by side.
- It builds and scans the images only when the branch changes what they're built from, as the [Security Plan](../security/security-plan.md#vulnerability-scanning) sets out.
- It reuses an earlier report's Trivy results when nothing they read has changed. Its summary says what it skipped or reused, and from which report.
- `pnpm updates` needs network access to the package and container registries.

#### Release Commands

| Command | What it does |
| --- | --- |
| `pnpm release` | Prepare a release on its own branch |
| `pnpm release:tag` | Tag the release once merged |
| `pnpm publish:images <tag>` | Build, scan and publish the release's images |

See [Releases](#releases) for the steps.

### How the Checks Run

[Checks and CI](checks-and-ci.md#from-a-change-to-a-merge) draws each step the checks take, here and on GitHub.

- **Scanners in containers:** The scanners the [Security Plan](../security/security-plan.md) requires run as containers, pinned by digest, so nothing extra is installed.
  - Image scans read an exported image file, never the container runtime itself.
  - `pnpm security`, `pnpm scan:images` and `pnpm publish:images` share each copy's Trivy cache, so only one runs at a time in a copy. Another refuses to start, naming the process that holds the cache.
- **Ignored files:** Every tool reads `.gitignore`.
  - ShellCheck, the REUSE tool, Gitleaks, Semgrep and Trivy see only a copy of the files git would track, made under `.tmp/`, so folders such as `private/` are never read.
  - Trivy also reads `node_modules`, read only, for package licences. The scan of git history sees only git's own folder.
  - ESLint, Prettier, markdownlint and `pnpm audit` run directly on the machine.
- **Downloads:** Most scanners run without network access.
  - Semgrep downloads its rules, and Trivy its vulnerability database.
  - `pnpm audit` asks the package registry.
  - Renovate's validator runs without network access, but its image is pulled when the job first runs, so `pnpm check --offline` leaves the job out.
  - `pnpm offline:prepare` keeps a copy of Semgrep's rules in the git-ignored `.cache/offline/`, since their licence keeps them out of the repository.
- **Database tests:** Each test file gets a database of its own.
  - It's copied from a template that the package's run migrates once, in one throwaway PostgreSQL container.
  - It's dropped when the file finishes.
  - A test database server keeps its data in memory and doesn't wait for writes to reach the disk, since it's thrown away.
- **Sharing the machine:** how checks take turns and stop a step that hangs is in [Checks and CI § Sharing the Machine](checks-and-ci.md#sharing-the-machine).

### Working Offline

- **Prepare while connected:** `pnpm offline:prepare` fetches what the checks need from the internet: the scanners' images and Testcontainers' image, Semgrep's rules, Trivy's vulnerability database, and the test database image with that day's security fixes. Each copy of the repository keeps its own, so each copy that works offline prepares on its own. It's ready only once every step has finished.
- **Prepare again:**
  - After `pnpm reset-caches`, which removes Trivy's database.
  - After pulling changes that update one of those images or the database image's Dockerfile, which offline can't fetch or build.
  - Before a long time offline, since offline scans find only what was known on the day they were prepared.
- **What `--offline` leaves out:** `pnpm check --offline` leaves out the Renovate settings, and runs `pnpm security --offline`, which skips the dependency audit and the image scans and runs every other scanner without network access. Its summary names what it skipped. `pnpm check:push --offline` leaves no job out, since none needs the internet.
- **Other commands:** without the internet, the database tests can't fetch the day's security fixes for their image. `pnpm check --offline` and `pnpm check:push --offline` build it with the fixes `pnpm offline:prepare` fetched; for other commands, such as `pnpm test:changed`, `pnpm test` or `pnpm dev`, set `FATHOM_OFFLINE=1`, which does the same once that copy has been prepared.
- **Before a merge:** a branch checked offline still needs the Check workflow's full check, which refuses `--offline`, to pass on its pull request, as [Rulesets](#rulesets) sets out.

## Fictional Data

`pnpm dev:reset` and `pnpm db:seed` fill the development database with fictional data. `packages/fixtures` makes it with Faker and a fixed seed, and `packages/seed` writes it, recorded in the change history as made by Fathom itself. The code in `packages/seed` has the details.

- **Dated from today:** Everything is dated from the day the data is added, so it looks the same on any day: people still to start, current and gone, schedules with a release shipped, one under way and one to come, and planned hires and drafts ahead.
- **Invented, never real:** Names are generated: mostly Canadian, in English and French, then Indian, and a few from elsewhere, some with accents and some in other scripts, such as Korean, Japanese, Chinese and Russian. Every screen and search is tried with them. No real company, customer or product name is used, as the [Data](../../AGENTS.md#data) rules require.
- **What it holds:**
  - About 150 people, current and former, with positions, managers, and teams, some named and coloured.
  - Lists and People columns, including Personal and Confidential ones.
  - A Kind column on Features, with New, Improvement and Fix.
  - A Papers column on Projects, a Files column holding a short note, two drawn images and a two-page PDF, its second page holding a scan, on Crane Control, uploaded by the Product Manager.
  - Twelve planned hires, two of them filled.
  - Eight feature teams: Payments core, Search, Platform reliability, Mobile apps, Field tools, Data pipeline, Identity and Integrations. The planned Engineering Manager leads Field tools from the month three months ahead. A team's members are those its features' and activities' allocations name: most people work for one team, a few across two. Most leads hold a share of their team's work; Search's lead leads from outside with none, and Platform reliability is a team of one with no lead.
  - Five customers, most with a description and some with notes, one long enough to fold, one with neither, and two whose notes name a feature, a release and a planned hire by their keys; five projects with activities, some named General, all but one with milestones; and proposals in every status.
  - Activities of the Platform schedule's Harbor 1 and Harbor 2 releases, such as Release testing.
  - A For customer column on Activities, a Record column linking to Customers, naming Data migration's, Operator training's and Warranty support's customers, and a Customer description column after it, a lookup showing each one's Description.
  - A For feature column on Activities, a Record column linking to Features, naming Data migration's and Warranty support's features, then two lookups after it: a Feature's cycle column showing each one's Target cycle, and a Feature's release column showing its Release.
  - Team columns on Proposals, worked out from each proposal's Effort: Kick-off, Delivery and Team size, then Team needed, a Calculated team size from Kick-off to Delivery, and Finish, a Calculated end date from Kick-off for the Team size. Cabin Wi-Fi Refresh has an Effort of 2,400 h typed in place of its features' total, a Kick-off and a Delivery; Harbour Cranes Upgrade its features' total for Effort, a Kick-off and a Team size of 2.
  - Three schedules, Platform, Patches and Field Apps, each with releases, and features targeting the cycles of Platform and Field Apps.
  - Allocations to features and to projects' activities, with people over-allocated, under-allocated and not allocated, and someone leaving allocated past their last month.
  - Drafts by the Product Manager, the Project Manager, the Engineering Manager, the Engineering Director and both Engineering Operations Managers, some approved, some rejected and some left unpublished. The Engineering Manager's unpublished changes stand over others' waiting drafts: an allocation the Engineering Director submitted, and the feature team the Engineering Operations Manager submitted.
  - Discussions by personas on two features, a project, a customer, a release, a schedule, a person and a planned hire, one message edited, one deleted and five mentioning another persona. The Engineering Director is mentioned three times, once on the person's discussion, which they have read since, so their Mentions page, sidebar count and Overview card show new and read mentions alike.
  - A planned reorganization: two people moving to the manager at the top from the first day of next quarter, one approved and one waiting.
  - Three views the Engineering Director shares: Next reorganization on People, kept on the planned reorganization's first day, Next quarter on Capacity's People, grouped by Manager and kept on next quarter's first month, and By feature team on Capacity's Features, grouped by Feature team.
  - A private page the Engineering Manager keeps, Follow-ups: Item and Raised on three rows, with Chase by, a Calculated date ten working days after Raised, and Open for, a Calculated duration from Raised to today.
- **New seed data:** A database seeded before the seed data changed keeps its old data. `pnpm db:reseed` or `pnpm dev:reset` brings in the new.
- **New PostgreSQL version:** A database made with another major version doesn't start. `pnpm dev:reset` deletes it and makes a new one.
- **Removing it:** `pnpm db:unseed` removes the seed's records and every draft of them, keeps what was added by hand, unless it only changes a seed record, deactivates the accounts and forgets the view each last showed on each page and its settings, such as the sidebar's folds. It keeps a seed record that something added by hand still uses, and says so.

## Development Accounts

Seeding adds these accounts:

- One for each persona in the [Product Brief](../product/brief.md#users), holding its role from [Roles](../product/roles.md#starting-roles). The Feature Lead also holds Engineering Manager, to try switching roles.
- A second Engineering Operations Manager, so some drafts were changed by two people.
- A Superuser, whose role grants every permission, for trying a feature without changing accounts.
  - **Not a starting role:** It isn't a starting role, so a Fathom set up without the seed data doesn't have it.
  - **Every starting role:** The Superuser also holds every starting role, so each role can be tried from the role menu without signing out.
  - **Its own drafts:** Its drafts are its own under every role, as [Roles](../product/roles.md#accounts-and-the-acting-role) sets out, so trying an approval as a role without Approve own drafts still needs a second account.
- A Plan Viewer, whose role sees the plan, features and releases but not People, since every starting role sees People. It shows what a reader who can't see a record is shown, such as a key naming a planned hire. Like the Superuser's, its role isn't a starting role.

| Account | Name | Roles |
| --- | --- | --- |
| `product.manager@fathom.test` | Product Manager | Product Manager |
| `project.manager@fathom.test` | Project Manager | Project Manager |
| `engineering.manager@fathom.test` | Engineering Manager | Engineering Manager |
| `feature.lead@fathom.test` | Feature Lead | Feature Lead (default), Engineering Manager |
| `engineering.director@fathom.test` | Engineering Director | Engineering Director |
| `engineering.operations.manager@fathom.test` | Engineering Operations Manager | Workforce Administrator |
| `engineering.operations.manager.2@fathom.test` | Second Engineering Operations Manager | Workforce Administrator |
| `executive@fathom.test` | Executive | Executive |
| `team.member@fathom.test` | Team Member | Team Member |
| `fathom.administrator@fathom.test` | Fathom Administrator | Administrator |
| `plan.viewer@fathom.test` | Plan Viewer | Plan Viewer |
| `superuser@fathom.test` | Superuser | Superuser (default) and every starting role |

- They share one random password, kept in `.dev/secrets/dev_account_password` so it stays the same between resets. `pnpm db:seed` and `pnpm dev:reset` print it.
- They don't have to change it at first sign-in.
- An account that's already there keeps its password. If that file is replaced, run `pnpm dev:reset` to give every account the new one.

## Releases

A release is made by hand, wherever the repository is hosted, as [ADR 0011](../adr/0011-releases-and-images.md) sets out. Its version is its tag, as [Version and Build](#version-and-build) sets out, and Help's About box shows it once the release's images run.

### Making a Release

1. On an up-to-date, clean default branch, run every UI test with `pnpm test:ui`, with `pnpm dev` running, since each change runs only its own, unless a candidate of this version ran them with nothing merged since. Fix any failure first.
1. Run `pnpm test:containers`, which updates the previous release to this one, as [Checks and CI § The Update Test](checks-and-ci.md#the-update-test) sets out, since a merge queue group runs it only when its changes reach the containers. Fix any failure first.
1. Run `pnpm release`. It picks the version, adds the changelog on a `release/vX.Y.Z` branch, and pushes that branch.
1. Open a pull request from that branch, and merge it.
1. On the updated default branch, run `pnpm release:tag` to tag the merge.
1. Push the tag with `git push origin vX.Y.Z`. On GitHub, the Draft release workflow builds and scans the tag's images, then makes a draft release for it, with notes listing the pull requests merged since the last release, dependency updates apart from other changes. A tag with a pre-release part, such as `v0.2.0-rc.1`, is drafted as a pre-release.
1. Review the draft on GitHub's Releases page, edit its notes if you like, and publish it soon: the daily image scan reads the newest release tag, and fails while its images aren't published. Publishing runs the Publish release images workflow, which publishes the release's images.
1. If a workflow fails, merge a fix to the default branch first. Both workflows use that branch's scripts and security exceptions, but build the images from the tag. Then:
   - **The Draft release workflow failed:** nothing is drafted. Run its failed jobs again, then review and publish the draft.
   - **The Publish release images workflow failed:** the release shows, but some images may be missing. Run the workflow by hand on the default branch with the tag, or `pnpm publish:images vX.Y.Z` elsewhere.
   - **The fault is in what the tag holds,** such as a Dockerfile, a dependency or the Draft release workflow itself: running again can't fix it, so make a new release.
   - **The release can't go ahead:** delete its draft, if any, and the tag, locally and with `git push origin --delete vX.Y.Z`.

`pnpm release` and `pnpm release:tag` both take `--dry-run`. They run only on a clean checkout of the default branch that matches `origin`.

**The version** follows from the commits since the last full release:

- **Major:** a breaking change, marked by `!` after the commit's type or a `BREAKING CHANGE:` line. Before 1.0.0, it raises the minor instead.
- **Minor:** a `feat` or `ui` commit.
- **Patch:** anything else.
- **The first release:** 0.1.0, or the version its candidates led to. Its changelog says only "First release."

**A chosen version:** `pnpm release --version X.Y.Z` makes that version instead, such as a patch whose `ui` commits only fix how things look. It must come after the latest release or candidate, and a breaking change still needs at least the version the commits imply. A patch is refused if the database's migrations have changed since the last full release, since a patch has none. `pnpm release:tag` takes the version from the changelog, so it needs none.

### Making a Release Candidate

A candidate is a release to try before the full one. It has no changelog or pull request:

1. On an up-to-date, clean default branch, run every UI test with `pnpm test:ui`, with `pnpm dev` running, since each change runs only its own. Fix any failure first.
1. Run `pnpm test:containers`, as for a release. Fix any failure first.
1. Tag it with the version it leads to, such as `git tag -a v1.0.0-rc.1 -m "Release v1.0.0-rc.1"`.
1. Push the tag with `git push origin v1.0.0-rc.1`, then review and publish its draft as for any release. Its images are published as `1.0.0-rc.1`. There's no hurry: the daily image scan leaves candidates out.
1. After a fix, tag the next one, such as `v1.0.0-rc.2`.

`pnpm release` then makes the version the candidate led to, such as 1.0.0, even with no change since. Its changelog lists every change since the last full release, the candidates' included.

### Publishing the Images

- `pnpm publish:images` builds the application, database and proxy images for linux/amd64, from a clean copy of exactly the tag.
- It scans them as the security report does, reusing an earlier scan of an image that hasn't changed.
- It fails if a fix is overdue or has no known release date, as the [Security Plan](../security/security-plan.md#vulnerability-scanning) sets out.
- Otherwise it pushes each image, tagged with the version, such as `ghcr.io/ribbitworks/fathom-app:0.1.0`.
- The scan's summary goes in a dated folder under `output/security/`.
- With `--dry-run`, it builds and scans, and only prints what it would push.

### Where Images Go

- `FATHOM_REGISTRY` sets the registry and owner, `ghcr.io/ribbitworks` unless set.
- Sign in to it first, such as with `docker login ghcr.io`. No registry password is kept in the repository.
- On GitHub, the Publish release images workflow does the same when a release is published, or when run by hand from the Actions tab with the tag. It uses the default branch's scripts and security exceptions, signs in with the workflow's own token, publishes to the repository owner's registry, and makes no tags or releases itself.
- **Making them public:** GitHub's registry makes each package, `fathom-app`, `fathom-postgres` and `fathom-proxy`, private when its first release is published. So that anyone can pull a release:
  1. An organization owner allows public packages: the organization's Settings, then Packages, then Package creation, with Public ticked.
  1. For each package, open it from the organization's Packages tab, then Package settings, then Danger Zone, and change its visibility to Public.
  1. Check it signed out: `docker logout ghcr.io`, then `docker pull ghcr.io/ribbitworks/fathom-app:<version>` succeeds.
- **No way back:** A public package can't be made private again.

### What Each Image Says

- Every image holds Fathom's `LICENSE` and `NOTICE`, and the licences of the icons it names, in `/usr/share/doc/fathom/`.
- It's labelled with its source, licence, version and full commit, under the Open Container Initiative's `org.opencontainers.image` names.
- The source is `FATHOM_SOURCE_URL`, or else the `origin` remote's web address without any credentials.
- It's dated by the tagged commit's time, not the build's.
- That fixes its labels and dates, not its digest. Each build takes the security fixes released by that day, and installed files keep the times they were built, so building a tag again gives a different digest, as [issue #261](https://github.com/ribbitworks/fathom/issues/261) records.

### Daily Image Scan

- `pnpm scan:images` builds the images from the checked-out code.
- It pulls the images of the newest full release, leaving out pre-releases, from `FATHOM_REGISTRY`, since those are what people most likely run. It signs in first if the registry needs it.
- It scans them all as a release's scan does.
- With no release yet, it says so and scans only the built images.
- A release whose images can't be pulled counts as not scanned, so the scan fails.
- On GitHub, the Scan images daily workflow runs it on the default branch every day, and can be run by hand from the Actions tab.
  - A failed scan fails the run. GitHub emails the person who last changed the workflow's schedule, if their notification settings allow.
  - The scan and its summary are kept with the run for 90 days, the longest GitHub allows a public repository.
- Another host's scheduler can run `pnpm scan:images` the same way.

## The Repository on GitHub

The settings the repository has on GitHub, and where each is set, so they can be checked or set up again.

### Rulesets

Under **Settings** → **Rules** → **Rulesets**:

- **main:** on the default branch, with nobody allowed to bypass it.
  - Changes reach it only through a pull request, merged by rebasing, so each commit lands as written, as the shared [Agent Workflow](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/agent-workflow.md#commits-and-pull-requests) sets out. No approving review is required, since the maintainer merges.
  - **Full check**, from GitHub Actions, must pass. It needs every other job of the Check workflow, the container tests included, but for a merge queue group that doesn't reach them, as [Checks and CI](checks-and-ci.md#the-check-workflow) sets out.
  - It can't be deleted or force-pushed.
  - **Merge queue:** each group runs the Check workflow on the pull requests rebased onto `main`, so a branch needn't be up to date with it, as [Checks and CI](checks-and-ci.md#the-check-on-github) sets out. Its settings:
    - **Merge method:** Rebase
    - **Build concurrency:** 5
    - **Minimum group size:** 1, and **Maximum group size:** 5
    - **Require all queue entries to pass required checks:** on
    - **Status check timeout:** 90 minutes, longer than the Check workflow's slowest path
- **release tags:** on `refs/tags/v*`. Only the Repository admin role may create, move or delete a release tag, since a published release runs its workflow from its tag.

### Pull Requests

Under **Settings** → **General** → **Pull Requests**, only **Allow rebase merging** is on, with **Automatically delete head branches** on, and auto-merge and **Always suggest updating pull request branches** off.

### Actions

Under **Settings** → **Actions** → **General**:

- **Actions permissions:** every action is allowed, and **Require actions to be pinned to a full-length commit SHA** is on, so no workflow can use an action by a tag that could move, as the [Security Plan](../security/security-plan.md#tampering) sets out.
- **Workflow permissions:** read repository contents and packages only, and Actions can't create or approve pull requests. Each workflow asks for more, job by job, where it needs it.
- **Fork pull request workflows:** approval is required for all external contributors.

### Security

Under **Settings** → **Advanced Security**:

- **Private vulnerability reporting:** on, as the [Security Policy](../../SECURITY.md) sets out.
- **Dependabot alerts:** on, since Renovate learns of security fixes from them. Dependabot security updates are off, since Renovate opens every update's pull request, security fixes included, for the dependencies the `package.json` files name; [indirect dependencies](../security/security-plan.md#vulnerability-scanning) are fixed by hand.
- **Secret scanning and push protection:** on, for the kinds of secret GitHub's partners define. Its non-provider patterns and validity checks are off.
- **CodeQL analysis:** the default setup and its default queries. [ADR 0002](../adr/0002-libraries.md) sets out why it runs beside Semgrep.

### Renovate

- **The app:** the Renovate GitHub App is installed on the `ribbitworks` organization for selected repositories, `ribbitworks/fathom` among them, under the organization's **Settings** → **GitHub Apps** → **Renovate** → **Configure**.
- **Its service:** on the [Mend developer portal](https://developer.mend.io), under the organization's **Settings** → **Dependencies**: Dependency Updates on, Silent mode off, Automated PRs on, Require config file on, and Create onboarding PRs off.
- **What it updates:** `renovate.json` sets that, and how its pull requests read, as [ADR 0002](../adr/0002-libraries.md) sets out. Its Dependency Dashboard issue lists the updates waiting.

### Issues

The issue forms are in `.github/ISSUE_TEMPLATE/`, whose `config.yml` turns blank issues off. Under **Settings** → **General** → **Features**, the wiki, Projects and Discussions are off.
