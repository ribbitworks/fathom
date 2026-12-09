// SPDX-License-Identifier: Apache-2.0

// The routes any signed-in account may call about a record, whose answers depend on what its role
// sees, for the permission tests' table of every route.

import { randomUUID } from "node:crypto";
import { type Route, signedIn } from "./test-permission-needs.ts";

export const recordRoutes: Route[] = [
  // Any signed-in account may follow a link; what it finds depends on what the role sees, which
  // the record keys tests cover.
  { method: "GET", pattern: "/api/go/:kind/:keyNumber", needs: signedIn },
  { method: "GET", pattern: "/api/go/:key", needs: signedIn },
  {
    method: "POST",
    pattern: "/api/records/named",
    needs: signedIn,
    body: () => ({ keys: ["FEATURE-1"] }),
  },
  { method: "GET", pattern: "/api/records/to-link", needs: signedIn },
  // Who may add or open a file depends on its column and record, which the file transfer tests
  // cover for each starting role.
  { method: "POST", pattern: "/api/files/:columnId", needs: signedIn },
  {
    method: "GET",
    pattern: "/api/files/:kind/:recordId/:columnId/:fileId",
    needs: signedIn,
  },
  // Who reads a discussion depends on its record and the classes its kind needs, which the
  // discussion tests cover for each starting role.
  {
    method: "GET",
    pattern: "/api/discussions/counts/:kind",
    needs: signedIn,
  },
  { method: "GET", pattern: "/api/discussions/:kind/:id", needs: signedIn },
  {
    method: "POST",
    pattern: "/api/discussions/:kind/:id/messages",
    needs: signedIn,
    body: () => ({ body: "Hello" }),
  },
  {
    method: "PUT",
    pattern: "/api/discussions/:kind/:id/read",
    needs: signedIn,
    body: () => ({ messageId: randomUUID() }),
  },
  // Who may be mentioned, and whose mentions are shown, follow the same rule, which the mention
  // tests cover; an account's mentions are its own.
  {
    method: "GET",
    pattern: "/api/discussions/:kind/:id/mentionable",
    needs: signedIn,
  },
  {
    method: "POST",
    pattern: "/api/accounts/named",
    needs: signedIn,
    body: () => ({ kind: "feature", id: randomUUID(), accounts: [] }),
  },
  { method: "GET", pattern: "/api/mentions", needs: signedIn },
  { method: "GET", pattern: "/api/mentions/count", needs: signedIn },
  // Only a message's author edits or deletes it, which the discussion tests cover.
  {
    method: "PATCH",
    pattern: "/api/messages/:id",
    needs: signedIn,
    body: () => ({ body: "Hello" }),
  },
  { method: "DELETE", pattern: "/api/messages/:id", needs: signedIn },
];
