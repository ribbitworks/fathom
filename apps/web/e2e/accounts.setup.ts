// SPDX-License-Identifier: Apache-2.0

// Signs each development account the UI tests use in once a run, through the API rather than the
// sign-in page, so no page snapshot or trace holds the password, and keeps its session.

import { test as setup } from "@playwright/test";
import { signIn } from "./sign-in.ts";
import { accounts, developmentPassword, signedInAs } from "./test-accounts.ts";

// The server limits how many times a minute an account signs in, so the list stays short.
for (const { name, email } of accounts) {
  setup(`signs in as ${email}`, async ({ request, baseURL }) => {
    await signIn(request, String(baseURL), email, developmentPassword());
    await request.storageState({ path: signedInAs(name) });
  });
}
