---
title: "Code Review Standards"
category: "Standards"
audience: "Contributors"
applies_to: ["**/*"]
dependencies: ["vendor/ai-toolkit/standards/code-review.md", "docs/standards/testing.md", "docs/standards/documentation.md", "docs/standards/typescript.md", "docs/standards/shell.md"]
last_updated: "2026-12-23"
---

# Code Review Standards

What a review of Fathom checks, on top of the shared [Code Review](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/code-review.md) standard. That standard sets how a review is done, its ratings, its review file, and the [commit message rules](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/code-review.md#commit-message-rules).

[TypeScript Standards](typescript.md) and [Shell Script Standards](shell.md) add criteria for the languages a change touches. The owner in the shared standard is Fathom's maintainer.

## Existing Code

- A code file a change edits, test files included, has its header cut to [File Headers](#file-headers) in the same change. Files a change does not touch wait until one does; no change sweeps them.
- Debt a review lists is filed as [Issues](issues.md) sets out, once the maintainer approves it.

## Focus Areas

### Correctness

- **Migrations keep data:** a migration never assumes an empty or reset database. A patch release has no migrations. [Checks and CI § The Update Test](../design/checks-and-ci.md#the-update-test) checks both.

### Architecture and Design

- The change follows Fathom's [Architecture](../design/architecture.md), its decision records in `docs/adr/` and its design documents.
- **Reuse across the codebase:** the search for code that already does the job starts with [Visual Design § Shared Building Blocks](../design/visual-design.md#shared-building-blocks).
  - **A second one:** a second one doing the same job is HIGH unless the change unifies them.
  - **Other kinds of record:** a rule the server applies to records, such as discarding a draft, is written once and shared by every kind. A new copy for one kind of record is HIGH.
- **Copied code:** `pnpm lint:duplicates`, part of `pnpm check`, fails a change that copies a block of code; the review still looks for smaller copies. A `jscpd:ignore` comment, or a looser `.jscpd.json`, is a finding unless the maintainer approved that exception.

### Security and Data

This area covers sign-in, sessions, access control, the data access layer, migrations, secrets, the containers, and checks on user input, including web addresses.

- **Secrets:** none in container images either.
- **Threats kept current:** a change that adds data, a way in, a role, a dependency, or infrastructure updates the [Security Plan](../security/security-plan.md#threats-and-mitigations)'s threats and mitigations in the same change.
- **Mitigations verified:** each mitigation in the [Security Plan](../security/security-plan.md) that the change touches still has its check, such as a test or scan.
- **Access-controlled data layer:** all access to protected data goes through Fathom's access-controlled data layer, never around it.
- **New data:** data a change adds has its access control tests, records views of its Personal or Confidential values in the access history, and is changed through drafts that need approval.

### File Headers

Every source code file, in any language, starts with a header, after any line that must come first, such as a shebang.

- **Layout:** the header is the `SPDX-License-Identifier` line for Fathom's licence, as [ADR 0002](../adr/0002-libraries.md) decides, then a blank line, then a comment describing the file, then a blank line before the code. `scripts/source-headers.test.mjs` checks that layout.
- **Description:** as the shared [Comments](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/core-principles.md#comments) rule sets out; for tests, what they cover. Behaviour belongs in [UI Conventions](ui-conventions.md), the page documents in `docs/design/pages/` and the tests, not in headers.
- **Files without headers:** files that cannot hold comments, or that tools generate and that are never edited by hand, are listed in `REUSE.toml` instead.
- **Database migrations:** migrations are source code. A new migration gets its header after it is generated, and only migrations applied before this rule, which must never change, are listed in `REUSE.toml`.
- **Third-party files:** these keep their own copyright and licence, stated in the file or in a `REUSE.toml` entry after the project-wide one, with the licence text added to `LICENSES/`.

`pnpm check` checks every header. A longer description, or one that describes behaviour, is a finding.

### Performance and Concurrency

- **Drawing tables:** a table draws thousands of cells, so a small cost in each is a slow page. These are findings, HIGH in the shared table or a page's first drawing:
  - **Repeated work:** work done for each cell or row on every draw that could be done once, such as building an `Intl` formatter or searching a list.
  - **New values:** an object, array or function made on every draw and given to a memoized component or a hook's dependencies, which undoes the memoizing.
  - **Whole redraws:** a whole table drawn again for a change to one row, a menu or a panel.

### Testing

Tests are reviewed against [Testing Standards](testing.md) and [TypeScript Standards](typescript.md#tests).

- **UI tests:** a change to a form's behaviour without a UI test that fails on the old code is a finding, as [Testing Standards § UI Tests](testing.md#ui-tests) sets out.
- **Coverage exclusions:** each `/* v8 ignore */` comment a change adds is checked against [Testing Standards § Coverage Enforcement](testing.md#coverage-enforcement): it must say why, and be one of the cases listed there. Anything else is a finding.
- **Manual tests:** the review checks the manual tests in `docs/testing/` against [Testing Standards § Manual Tests](testing.md#manual-tests).
  - **Kept current:** when the change affects what a manual test covers, or the seed data it relies on, the test is updated in the same change and still follows those rules.
  - **Test cases:** its test cases still test the feature's behaviour, not this change, and every count, name and label they expect still matches the seed and the screens.
  - **New features:** a change that adds a feature a person must check by hand, before a stage is complete, adds or extends a manual test.
  - **Scope:** the review also checks that a manual test re-checks nothing that automated tests prove, covers what only a person can judge, and stays short enough to run in the time [Testing Standards § Manual Tests](testing.md#manual-tests) sets.

### User Experience and Accessibility

- **Behaviour proved:** the changed screens were checked in a browser before the change was committed. The reviewer runs the change's UI tests.
- The change follows [UI Conventions](ui-conventions.md), [Visual Design](../design/visual-design.md), and the page's design in `docs/design/pages/`.
- Read aloud every sentence the change adds or rewords that people see, the server's refusals and the manual tests' expected text included, and flag any that a person would not say, as [UI Conventions § Principles](ui-conventions.md#principles) sets out under "Words people say".
- Search `main` for each of those sentences by its key words, such as with `rg`, and check that a fact already on screen is said in the same words and through the same helper, as "One fact, one wording" in [UI Conventions § Principles](ui-conventions.md#principles) sets out. A second wording of one fact is a finding.

### Documentation

Run `pnpm lint:md` and include any errors. The reviewer goes through each document [Documentation Standards § Which Document Owns What](documentation.md#which-document-owns-what) lists, and every other Markdown file git tracks, and reports any statement the change has made untrue, incomplete, or out of date. In particular:

- **README:** The quick start still works as written, and its links lead where they say.
- **Development Setup:** Every command, setting, and folder the change adds, renames, or removes is listed, the setup steps still work as written, and the repository layout matches the top-level folders.
- **Roadmap:** Work that is now done no longer reads as future work in the pinned [Roadmap issue](https://github.com/ribbitworks/fathom/issues/398), and its sub-issues and milestones still match.
- **Open questions and proposals:** Any the change answers or decides are resolved in the document that owns them, and any it raises are added there.
- **Issues:** Deferred work, accepted findings and debt to record are filed as [Issues](issues.md) sets out.
- **Summaries of safeguards:** How Data Is Safeguarded and Securing Your Environment kept consistent with every fact they summarize that the change affects.
- **Architecture, ADRs, and Domain Model:** Updated for new parts, decisions, and entities, with the revision noted where an ADR is revised. The Security Plan is covered under [Security and Data](#security-and-data).
- **Product and operations documents:** New terms, decisions, roles, use cases, platforms, and deployment needs are recorded in the documents that own them.
