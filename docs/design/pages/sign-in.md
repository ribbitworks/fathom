---
title: "Sign-In and Problem Pages"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md"]
last_updated: "2026-12-19"
---

# Fathom: Sign-In and Problem Pages

The sign-in page, the first password change and the problem pages each show a single card on a background of their own. The first password change replaces every page for a user signed in with a password Fathom generated.

[Accounts help](../../help/accounts.md) describes generated passwords for the people who manage accounts, and [Visual Design](../visual-design.md) covers what every page shares.

## Layout

- **Brand:** Only Fathom's name and mark sit above the card, with no other words.
- **Background:** The theme's `--fathom-sign-in`, a light sea blue or, in dark mode, the sidebar's deep water.
- **First password change:** A Change password panel with the current password and the new one twice, then Sign out and Change password. The new password must differ from the generated one.
- **Password checklist:** Under the new password, here and in the Change password dialog, listing each rule from [Application settings](administration.md#password-requirements) from the start, and ending with the check that it isn't common or easy to guess.
  - Each line shows its state by mark and words, never colour alone: a green check, a dimmed circle while typing, a red cross once the field is left.
- **Sign-in refusals:** In red above the fields, each a sentence:
  - **No such account:** That email address and password do not match an account.
  - **Too many tries:** Too many attempts. Wait a minute, then try again.
  - **Another address:** Signing in at any address but `FATHOM_PUBLIC_URL` gives the server's words naming it, such as Open Fathom at `https://fathom.example.org`.
  - **No answer:** Fathom could not reach its server. Try again in a moment.
- **Problem pages:** Each in red, with Try again, which loads the page again:
  - **No answer as a page opens:** Fathom could not reach its server.
  - **A refusal as a page opens:** The server's words where it gives some, and otherwise Fathom could not open this page. Reload the page, then try again.
  - **A fault in the page itself:** Something went wrong on this page. The browser's console names the fault for whoever looks into it.
  - **An address naming no page:** There is no page at this address, with a link to the start page in place of Try again.
