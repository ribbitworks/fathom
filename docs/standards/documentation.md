---
title: "Documentation Standards"
category: "Standards"
audience: "Contributors"
applies_to: ["**/*.md"]
dependencies: ["vendor/ai-toolkit/standards/documentation.md", "vendor/ai-toolkit/standards/markdown-style-guidelines.md", "docs/standards/help-pages.md", "docs/standards/testing.md"]
last_updated: "2026-12-23"
---

# Documentation Standards

How Fathom's documents are written and kept current, on top of the shared [Documentation](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/documentation.md) and [Markdown Style](https://github.com/ribbitworks/ai-toolkit/blob/main/standards/markdown-style-guidelines.md) standards.

Help pages also follow [Help Page Standards](help-pages.md), and manual tests [Testing Standards § Manual Tests](testing.md#manual-tests).

## Fathom's Rules

- **People first:** every document is written for contributors, so its `audience` is `"Contributors"`.
- **Canadian English:** documents and on-screen text use Canadian English, such as colour, harbour, centre, and licence as a noun.
- **Issues:** known problems, deferred work and accepted review findings are filed as GitHub issues through the issue forms, with the labels [Issues](issues.md) sets out. Any document that needs one links to it.
- **Diagrams Help shows** are SVG files, as [Help Page Standards](help-pages.md#rules) sets out, since Help can't draw Mermaid.
- **Links to the shared standards** go to ai-toolkit on GitHub, since GitHub can't open a link into a submodule. GitHub shows their latest version, while the one that applies is pinned in `vendor/ai-toolkit/`. Only the links in `AGENTS.md` and `CLAUDE.md` go there.

## Which Document Owns What

Each fact lives in the one document that owns it. The documents marked as summaries repeat facts on purpose, for outside readers, and are kept consistent with the documents that own those facts.

### For Outside Readers

| Document | Owns |
| --- | --- |
| [README](../../README.md) | What Fathom is, where its documents are, and a quick start for developers |
| [Contributing](../../CONTRIBUTING.md) | Who may contribute, and how issues and questions come in |
| [Security Policy](../../SECURITY.md) | How to report a vulnerability, and which versions are supported |
| [Code of Conduct](../../CODE_OF_CONDUCT.md) | The Contributor Covenant, and where reports go |
| [How Fathom Is Built](../how-fathom-is-built.md) | A summary of how Fathom is made and its quality checked, and the one home of the AI tool and models used |
| [How Data Is Safeguarded](../privacy/data-protection.md) | A summary of what safeguards Fathom's data, linking to the documents that own each fact, updated whenever those facts change |

### The Product

| Document | Owns |
| --- | --- |
| [Product Brief](../product/brief.md) | What Fathom is, its users, goals, scope and constraints, with one-line key decisions |
| [Domain Concepts](../product/domain.md) | Definitions of terms |
| [Use Cases](../product/use-cases.md) | Scenarios |
| [Roles](../product/roles.md) | Each role, and what it can do |

### Design and Building

| Document | Owns |
| --- | --- |
| [Architecture](../design/architecture.md) | Fathom's parts and how they connect, at the level of containers and networks |
| [Domain Model](../design/domain-model.md) | Entities, relationships and modelling proposals |
| [Visual Design](../design/visual-design.md) | The layout, type, colour and components every screen shares, and the shared building blocks |
| [Page designs](../design/pages/) | Each page's purpose, layout and the decisions a builder needs, one document per page |
| [Development Setup](../design/development-setup.md) | The repository layout, local development, the fictional data and development accounts, releases, and the repository's settings on GitHub |
| [Checks and CI](../design/checks-and-ci.md) | What each change runs, before its pull request and on GitHub, and the charts of every step from a change to its merge |
| [Architecture decision records](../adr/) | Technical decisions |
| [Standards](./) | How Fathom is built and reviewed, on top of the [shared standards](https://github.com/ribbitworks/ai-toolkit) in `vendor/ai-toolkit/`, with [UI Conventions](ui-conventions.md) for the principles and conventions every screen shares, each with the shared piece that draws it and an example, split into parts in `docs/standards/ui-conventions/`, and [Issues](issues.md) for filing and labelling issues |
| [GitHub Issues](https://github.com/ribbitworks/fathom/issues) | Known problems and deferred work, and, in the pinned [Roadmap](https://github.com/ribbitworks/fathom/issues/398) issue, the order in which Fathom's goals are delivered |

### Security and Operations

| Document | Owns |
| --- | --- |
| [Security Plan](../security/security-plan.md) | Threats and their mitigations, vulnerability scanning, and source code assurance |
| [Installing Fathom](../operations/installing-fathom.md) | How to install Fathom on a host, through to the first Administrator's sign-in, and how to choose and change its address |
| [Running Fathom for Yourself on Windows](../operations/running-fathom-on-windows.md) | How one person runs Fathom on their own Windows 11 PC, from WSL to the first sign-in |
| [Backing Up Fathom](../operations/backing-up-fathom.md) | How to make encrypted backups of Fathom, test them and restore them |
| [Securing Your Environment](../operations/securing-your-environment.md) | What whoever runs Fathom must secure, since Fathom can't |
| [Supported Platforms](../operations/supported-platforms.md) | The platforms Fathom is tested and supported on, and their setup needs |

### Testing and Help

| Document | Owns |
| --- | --- |
| [Manual tests](../testing/) | Manual tests: lasting step-by-step tests of a feature, by hand in a real browser, as [Testing Standards § Manual Tests](testing.md#manual-tests) sets out, with each role's workflow test as `docs/testing/<role>-workflows-manual-test.md`, the acceptance tests in `docs/testing/acceptance/`, and [Acceptance Tests](../testing/acceptance/README.md) for their run order |
| [Manual Test Basics](../testing/manual-test-basics.md) | What every manual test shares: its environment, where its accounts come from, the common procedures and terms |
| [Help pages](../help/) | How to use each page, and each role's most common work, listed in `docs/help/index.md`. A summary for the people who use Fathom, kept consistent with the documents above and updated by every change to the page it covers |
