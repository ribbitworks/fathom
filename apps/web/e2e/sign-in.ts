// SPDX-License-Identifier: Apache-2.0

// Signs a development account in through the API rather than the sign-in page, for the UI tests and
// the speed check.

import type { APIRequestContext } from "@playwright/test";

export async function signIn(
  request: APIRequestContext,
  address: string,
  email: string,
  password: string,
): Promise<void> {
  const { origin } = new URL(address);
  // The server refuses a sign-in that names no origin, as a browser's always does.
  const response = await request.post(`${origin}/api/auth/sign-in/email`, {
    data: { email, password },
    headers: { origin },
  });
  if (!response.ok())
    throw new Error(
      `Couldn't sign in as ${email}: ${String(response.status())}`,
    );
}
