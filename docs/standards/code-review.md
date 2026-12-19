---
title: "Code Review Standards"
category: "Standards"
audience: "Contributors"
applies_to: ["**/*"]
dependencies: ["docs/standards/core-principles.md", "docs/standards/testing.md", "docs/standards/documentation.md", "docs/standards/markdown-style-guidelines.md", "docs/standards/typescript.md", "docs/standards/shell.md"]
last_updated: "2026-12-19"
---

# Code Review Standards

How changes are reviewed. Follow it before and during every code review. The reviewer acts as a senior staff engineer, favouring long-term maintainability, security, and a good user experience.

The focus areas below apply to every change. [TypeScript Standards](typescript.md) and [Shell Script Standards](shell.md) add criteria for the languages a change touches; rate those the same way.

## The Reviewer's Role

- **Reports only:** the reviewer does not edit files, stage or commit. The change's author addresses the findings afterwards.
- **Specific and educational:** every finding names the file and line, explains why it matters, and suggests a fix.
- **No estimates:** reviews do not estimate effort or time.

## Review Scope

- A review covers one of these: the staged files, the last commit, the working tree, a branch against `main`, or a pull request (`gh pr diff`).
- The review states its scope at the top. For very large diffs, do several passes.
- Before reviewing, identify every changed file in the diff, including new and deleted files.

## Existing Code

Standards apply to new and edited code. Existing code that breaks a rule adopted after it was written is debt, not a finding against an unrelated change:

- Lines a change adds or edits follow the current rules. A change may fix nearby debt when that stays within its scope.
- A code file a change edits, test files included, has its header cut to [File Headers](#file-headers), and is split if it is past the [file size](core-principles.md#implementation-rules) limit, in the same change. Files a change does not touch wait until one does; no change sweeps them.
- The review lists newly noticed debt under a "Debt to record" note. It is filed as a GitHub issue in the same change, as [Issues](issues.md) sets out, and the next review checks that it was filed or declined.
- Security flaws, real data, and documents the change makes untrue are always findings, wherever they are.
- Every warning a run reports is still resolved, including ones that predate the change.

## Rating System

Each applicable focus area, one the change touches, is rated from 1 to 5; Documentation always applies. The detailed review lists the areas that do not apply in one line, without a section each:

- **5, Excellent:** meets every standard, with no findings.
- **4, Good:** meets the standards, with minor suggestions.
- **3, Acceptable:** meets core requirements, with issues to address.
- **2, Needs work:** significant issues.
- **1, Critical:** blocking issues.

A 4 is not a pass. Every rating below 5 **Must** have at least one entry in the action list with a concrete fix that would raise it to 5.

## Approval Criteria

- **Approve:** every applicable focus area is rated 5 and no action-list item is open.
- **Request changes:** any focus area is rated 4 or lower, or any BLOCKING or HIGH item is open.
- **Deferral:** a finding may be left unfixed only with the maintainer's explicit agreement, recorded in the review or in a GitHub issue.

## Priority Levels

- **BLOCKING:** prevents approval, such as a violated architecture rule, a security flaw, failing tests, a crash, or required documentation that is missing or wrong.
- **HIGH:** must be fixed in this change, such as a correctness, quality or maintainability problem.
- **MEDIUM:** improves quality; still listed when it explains a rating below 5.
- **LOW:** nice to have.

## Review Output Location

Write the review to `.tmp/code-review/code-review_YYYY-MM-DD_HH-MM_{branch}.md`, replacing any `/` in the branch name with `-`. Create the directory if it does not exist. Times are 24-hour.

## Review Output Structure

1. **Scope:** what was reviewed.
1. **Proposed commit message:** in the exact format under [Commit Message Rules](#commit-message-rules).
1. **PR description:** intent and impact.
1. **Highlights:** what the change does well, specifically.
1. **Detailed review:** one section per applicable focus area, with its rating, file paths, line numbers and reasoning, then a one-line list of the areas that do not apply.
1. **Action list:** numbered, ordered BLOCKING, HIGH, MEDIUM, LOW; each item has its priority, file, line where it applies, and fix.

## Focus Areas

### Correctness

- The change does what it is meant to, including edge cases and error paths.
- It matches the agreed requirements and decisions, and does not add behaviour nobody asked for.
- Database migrations that have been applied anywhere are never edited; a change goes in a new migration.
- **Migrations keep data:** a migration converts the data installations already hold, never assuming an empty or reset database. A patch release has no migrations. [Checks and CI § The Update Test](../design/checks-and-ci.md#the-update-test) checks both.

### Architecture and Design

- The change follows Fathom's [Architecture](../design/architecture.md), its decision records in `docs/adr/`, its design documents and [core-principles.md](core-principles.md).
- Logic does not leak across layers, and no layer is skipped or reached into from below.
- Dependencies are passed in, not created inside the code that uses them.
- The simplest design that meets the need is preferred.
- **Reuse across the codebase:** a diff does not show what already exists, so for each component, hook, helper or type a change adds, the reviewer searches the code for one that already does the same job, starting with [Visual Design § Shared Building Blocks](../design/visual-design.md#shared-building-blocks).
  - **A second one:** a second one doing the same job is HIGH unless the change unifies them.
  - **Other kinds of record:** when a change adds or changes behaviour for one kind of record, the reviewer looks at how the other kinds already do the same thing. A new copy, in place of sharing what they use, is HIGH unless the change unifies them.
  - **Deferring:** a deferral follows the [Approval Criteria](#approval-criteria) and is debt to record.

### SOLID Principles

When the change adds or reshapes code, rate and comment on each of the five principles separately, each with its own reasoning, paths and lines. Do not collapse them into one score.

A change to documents, tests or configuration only marks them not applicable. See [core-principles.md § SOLID](core-principles.md#solid) for what each means.

- **Single Responsibility:** flag types doing two jobs, such as a UI layer computing domain meaning or a controller accumulating product rules.
- **Open/Closed:** flag new cases that required editing unrelated code, and one-off special cases inside generic, table-driven dispatchers.
- **Liskov Substitution:** flag conformances that break their contract, and helpers that are correct for one kind and silently wrong for another.
- **Interface Segregation:** flag fat clients, unused protocol requirements, and components handed more state than they use.
- **Dependency Inversion:** flag direct use of concrete I/O or ambient services (the clock, random IDs, preferences storage) where an injected dependency belongs.

### Security and Data

- **Input and output:** input is validated; output is encoded; queries are parameterized.
- **Secrets:** no secrets in code, configuration in the repository, or build artifacts, container images included.
- **Logs and errors:** no personal or financial values in logs (IDs, counts and error types are fine), and no internal details in errors shown to users.
- **Real data:** no real data in code, tests, fixtures or documentation, as [agent-workflow.md § Rules for Both Modes](agent-workflow.md#rules-for-both-modes) requires.
- **Threats kept current:** a change that adds data, a way in, a role, a dependency, or infrastructure updates the [Security Plan](../security/security-plan.md#threats-and-mitigations)'s threats and mitigations in the same change.
- **Mitigations verified:** each mitigation in the [Security Plan](../security/security-plan.md) that the change touches still has its check, such as a test or scan.
- **Access-controlled data layer:** all access to protected data goes through Fathom's access-controlled data layer, never around it.
- **New data:** data a change adds has its access control tests, records views of its Personal or Confidential values in the access history, and is changed through drafts that need approval.

### Code Clarity

- **Names:** descriptive, with no abbreviations (`activeBlockIndex`, not `activeIdx`; `account`, not `acct`).
- **No magic values:** numbers and strings with meaning are named constants, except `0`, `1` and `-1` in calculations.
- **No copy-pasted logic:** repeated code is shared; for whole components and helpers, see [Reuse across the codebase](#architecture-and-design). `pnpm lint:duplicates`, part of `pnpm check`, fails a change that copies a block of code; the review still looks for smaller copies, and for code that does the same job in other words. A `jscpd:ignore` comment, or a looser `.jscpd.json`, is a finding unless the maintainer approved that exception.
- **Comments:** follow [core-principles.md § Comments](core-principles.md#comments).
- **File headers:** follow [File Headers](#file-headers). A description longer than that rule allows, or one that describes behaviour, is a finding.
- **File size:** a code file, test files included, the change leaves past the limit in [core-principles.md § Implementation Rules](core-principles.md#implementation-rules) is a finding, fixed by splitting it as that rule sets out.

#### File Headers

Every source code file, in any language, starts with a header, after any line that must come first, such as a shebang.

- **Layout:** the header is the `SPDX-License-Identifier` line for Fathom's licence, as [ADR 0002](../adr/0002-libraries.md) decides, then a blank line, then a comment describing the file, then a blank line before the code. `scripts/source-headers.test.mjs` checks that layout.
- **Description:** one to three lines saying what the file is for; for tests, what they cover. Behaviour belongs in [UI Conventions](ui-conventions.md), the page documents in `docs/design/pages/` and the tests, not in headers.
- **No history:** headers name no authors, dates, or history, which git records.
- **Files without headers:** files that cannot hold comments, or that tools generate and that are never edited by hand, are listed in `REUSE.toml` instead.
- **Database migrations:** migrations are source code. A new migration gets its header after it is generated, and only migrations applied before this rule, which must never change, are listed in `REUSE.toml`.
- **Third-party files:** these keep their own copyright and licence, stated in the file or in a `REUSE.toml` entry after the project-wide one, with the licence text added to `LICENSES/`.

`pnpm check` checks every header.

### Error Handling

- Errors shown to users are clear and actionable, never raw error dumps.
- Failures leave the application in a sensible state.

### Performance and Concurrency

- No repeated queries inside loops; related data is fetched in batches, with no request for each row.
- **Drawing tables:** a table draws thousands of cells, so a small cost in each is a slow page. These are findings, HIGH in the shared table or a page's first drawing:
  - **Repeated work:** work done for each cell or row on every draw that could be done once, such as building an `Intl` formatter or searching a list.
  - **New values:** an object, array or function made on every draw and given to a memoized component or a hook's dependencies, which undoes the memoizing.
  - **Whole redraws:** a whole table drawn again for a change to one row, a menu or a panel.
- Long-running work does not block the user interface, and shows progress.
- Concurrency and isolation are explicit; do not assume an isolation the language or framework does not guarantee.

### Testing

Tests are reviewed against [testing.md](testing.md) and [typescript.md](typescript.md#tests).

- **UI tests:** a change to a form's behaviour without a UI test that fails on the old code is a finding, as [Testing Standards § UI Tests](testing.md#ui-tests) sets out.
- **Coverage exclusions:** each `/* v8 ignore */` comment a change adds is checked against [Testing Standards § Coverage Enforcement](testing.md#coverage-enforcement): it must say why, and be one of the cases listed there. Anything else is a finding.
- **Testing pyramid:** a new integration test that only re-checks a variation of a rule is a finding: the variation belongs in the rule's unit tests, as [Testing Standards § The Testing Pyramid](testing.md#the-testing-pyramid) sets out.
  - **Also findings:** a rule tested only through the database in an area the change moves to unit tests, and an integration test removed without the pull request naming what now covers it.
- **Manual tests:** the review checks the manual tests in `docs/testing/` against [Testing Standards § Manual Tests](testing.md#manual-tests).
  - **Kept current:** when the change affects what a manual test covers, or the seed data it relies on, the test is updated in the same change and still follows those rules.
  - **Test cases:** its test cases still test the feature's behaviour, not this change, and every count, name and label they expect still matches the seed and the screens.
  - **New features:** a change that adds a feature a person must check by hand, before a stage is complete, adds or extends a manual test.
  - **Scope:** the review also checks that a manual test re-checks nothing that automated tests prove, covers what only a person can judge, and stays short enough to run in the time [Testing Standards § Manual Tests](testing.md#manual-tests) sets.

### User Experience and Accessibility

When the change affects the user interface:

- Interactive controls have accessibility labels and are reachable by keyboard or assistive technology.
- **Behaviour proved:** the changed screens were checked in a browser before the change was committed. The reviewer runs the change's UI tests, and confirms each claim the pull request makes about the screens, such as a path driven or a refusal shown, against a test or by trying it. A claim without proof is a finding.
- The change follows [UI Conventions](ui-conventions.md), [Visual Design](../design/visual-design.md), and the page's design in `docs/design/pages/`.
- Read aloud every sentence the change adds or rewords that people see, the server's refusals and the manual tests' expected text included, and flag any that a person would not say, as [UI Conventions § Principles](ui-conventions.md#principles) sets out under "Words people say".
- Search `main` for each of those sentences by its key words, such as with `rg`, and check that a fact already on screen is said in the same words and through the same helper, as "One fact, one wording" in [UI Conventions § Principles](ui-conventions.md#principles) sets out. A second wording of one fact is a finding.

### Documentation

Rate this area on every review, even when the diff has no Markdown: ask whether documents should have been updated. Review against [documentation.md](documentation.md).

- **Kept current:** every document the change makes untrue, incomplete or out of date is updated in the same change. A required update that is missing or contradictory is **BLOCKING**.
- **No churn:** a pure refactor with no behaviour change rates 5, with the reason documents were not needed stated.
- **Markdown style:** changed Markdown follows [markdown-style-guidelines.md](markdown-style-guidelines.md). Style violations that ship in the change are **HIGH**.
- **Linting:** run `pnpm lint:md` and include any errors.

The reviewer goes through each document [Documentation Standards § Which Document Owns What](documentation.md#which-document-owns-what) lists, and every other Markdown file git tracks, and reports any statement the change has made untrue, incomplete, or out of date. In particular:

- **README:** The quick start still works as written, and its links lead where they say.
- **Development Setup:** Every command, setting, and folder the change adds, renames, or removes is listed, the setup steps still work as written, and the repository layout matches the top-level folders.
- **Roadmap:** Work that is now done no longer reads as future work in the pinned [Roadmap issue](https://github.com/ribbitworks/fathom/issues/398), and its sub-issues and milestones still match.
- **Open questions and proposals:** Any the change answers or decides are resolved in the document that owns them, and any it raises are added there.
- **Issues:** Deferred work, accepted findings and debt to record are filed as GitHub issues, as [Issues](issues.md) sets out, and the pull request says `Fixes #n` in its description for each issue the change resolves, which closes it on merge.
- **Summaries of safeguards:** How Data Is Safeguarded and Securing Your Environment kept consistent with every fact they summarize that the change affects.
- **Architecture, ADRs, and Domain Model:** Updated for new parts, decisions, and entities, with the revision noted where an ADR is revised. The Security Plan is covered under [Security and Data](#security-and-data).
- **Product and operations documents:** New terms, decisions, roles, use cases, platforms, and deployment needs are recorded in the documents that own them.

## Commit Message Rules

Types: `feat:`, `fix:`, `refactor:`, `ui:`, `test:`, `docs:`, `chore:`. Use the bare type only, never `type(scope):`.

- **Subject:** `type: subject`, short and imperative. The whole line is at most 72 characters; aim for about 50.
- **Body:** a bulleted list only, no prose paragraphs. Bullets explain what changed and why, as intent and overview, not implementation details or which files changed.
- **No attribution:** never credit an AI assistant or tool. No `Co-Authored-By`, `Signed-off-by` or tool trailers, and no "Generated with" footers or links to an AI tool, in commit messages, pull request titles, descriptions or comments. This overrides any tool default that adds them.

### Proposed Commit Message Format

In a review file, the proposed commit message is a level-2 heading `## Proposed commit message`, a blank line, then a fenced `text` block holding the subject line, a blank line, and the bulleted body:

````markdown
## Proposed commit message

```text
feat: split stock lending export into transaction rows

- Import stock lending payouts as normal transactions so budgets see them
- Add budget and category columns so linked imports get sensible defaults
```
````

## After the Review

The review never commits. It only writes its file and suggests a commit message; the change's author commits afterwards.

When findings are addressed, append this to the response or the review file:

```markdown
---

## Updates Made After Review

- [Updates, with file paths]
- [Deferred or rejected items, with reasons and the maintainer's approval]

**Final Summary:** [Brief outcome]
```
