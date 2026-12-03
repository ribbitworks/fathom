// SPDX-License-Identifier: Apache-2.0

// What the tests of who may change, discard and decide schedules share: the roles that may, and a
// draft of a schedule or of its cycles, waiting for approval.

import { type Role, roleSchema } from "@fathom/shared";
import { unique } from "./test-app.ts";
import {
  test,
  configurer,
  quarters,
  readStreams,
  liveStream,
} from "./test-releases.ts";

// Schedules and their cycles are changed by those who edit the plan or planning configuration, and
// their drafts decided by those who approve either, as Roles sets out.
export const scheduleEditors: readonly Role[] = [
  "product-manager",
  "project-manager",
  "engineering-manager",
  "engineering-director",
  "workforce-administrator",
];
export const scheduleApprovers: readonly Role[] = [
  "product-manager",
  "project-manager",
  "engineering-director",
];
export const others = (allowed: readonly Role[]) =>
  roleSchema.options.filter((role) => !allowed.includes(role));

// A live schedule renamed, or its cycles renamed, by the Workforce Administrator, as a draft waiting
// for approval.
export const drafted = {
  schedule: async () => {
    const stream = await liveStream();
    await test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${stream.id}`,
      { name: unique("Fictional Drafted") },
    );
    return { type: "release-stream", id: stream.id };
  },
  "change of cycles": async () => {
    const stream = await liveStream();
    const id = String(stream.patterns[0]?.id);
    await test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/patterns/${id}`,
      { ...quarters, naming: "Q{N} {YYYY}" },
    );
    return { type: "cycle-pattern", id };
  },
};
export const draftedKinds = Object.entries(drafted);

// A schedule's or a change of cycles' draft, if it has one.
export const draftOf = async ({ type, id }: { type: string; id: string }) => {
  const stream = (await readStreams()).streams.find(
    (each) =>
      each.id === id || each.patterns.some((pattern) => pattern.id === id),
  );
  return type === "release-stream"
    ? stream?.draft
    : stream?.patterns.find((pattern) => pattern.id === id)?.draft;
};
