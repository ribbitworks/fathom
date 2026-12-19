// SPDX-License-Identifier: Apache-2.0

// A refusal faked as the server sends it, for the web app's tests.

// An unworded refusal carries no `worded` at all, as the server sends it.
export function refusal(
  status: number,
  error = "Refused",
  {
    worded = true,
    ...details
  }: { worded?: boolean } & Record<string, unknown> = {},
): Response {
  return Response.json(
    { error, ...(worded ? { worded } : {}), ...details },
    { status },
  );
}
