// SPDX-License-Identifier: Apache-2.0

// Following a link to a record by its key: the server finds it under the reader's permissions, and
// the link gives way to the page that shows it, with its details open.

import {
  type ColumnTable,
  discussedKindSchema,
  fathomLinkKey,
  type FoundPrivateRecord,
  type FoundRecord,
  isCodedKey,
  isFoundPrivate,
  type LinkedTable,
  recordKey,
  type RecordKeyOf,
  recordLookupSchema,
  shownRecordKey,
} from "@fathom/shared";
import { useQueryClient } from "@tanstack/react-query";
import { redirect, useNavigate } from "@tanstack/react-router";
import { getJson } from "./api.ts";
import { discussionQuery, type Subject } from "./discussions.ts";
import { type KeptBeside, openDiscussionValue } from "./note-address.ts";
import { type PlanTab, planAddress } from "./projects.ts";
import type { LinkedPageOf } from "./column-details.tsx";

export type RecordAddress =
  | ReturnType<typeof planAddress>
  | {
      to: "/releases/{-$streamId}";
      params: { streamId: undefined };
      search: { tab?: "schedules"; open?: string; column?: string };
    }
  | { to: "/people"; search: { open: string | undefined } }
  | { to: "/org-chart"; search: { teams: "feature"; featureTeam: string } }
  | { to: "/lists/{-$listId}"; params: { listId: string } }
  | { to: "/features" | "/activities" | "/people"; search: { column: string } }
  | {
      to: "/projects";
      search: {
        tab?: "proposals" | "customers" | "milestones";
        column: string;
      };
    }
  | { to: "/accounts" | "/roles"; search: { open: string } };

// The address Fathom is open at, which its own links to records start with.
export const fathomOrigin = (): string => window.location.origin;

// The record a link names, when it is Fathom's own link to one.
export const fathomLinkOf = (address: string): RecordKeyOf | undefined =>
  fathomLinkKey(address, fathomOrigin());

// The router's address of a link to a record by its key, which opens the page that shows it.
export const goLink = (key: RecordKeyOf) =>
  isCodedKey(key)
    ? ({ to: "/go/$key", params: { key: recordKey(key) } } as const)
    : ({
        to: "/go/$kind/$keyNumber",
        params: { kind: key.kind, keyNumber: String(key.keyNumber) },
      } as const);

// A link to a record by its key with its discussion open, at a message if one is given.
export const discussionLink = (
  key: RecordKeyOf,
  subject: Subject,
  at?: string,
) => ({
  ...goLink(key),
  search: { discussion: openDiscussionValue(subject), at },
});

// A private page's address, or the page's with a row's details open.
export const privatePagePath = ({ kind, id, pageId }: FoundPrivateRecord) =>
  kind === "page"
    ? `/mine/${pageId}`
    : `/mine/${pageId}?${new URLSearchParams({ open: id }).toString()}`;

const releasesAddress = {
  to: "/releases/{-$streamId}",
  params: { streamId: undefined },
} as const;

// The page each table's added columns open on, the column shown, on the table's tab of Projects where
// it has one.
const columnPages: Record<ColumnTable, (id: string) => RecordAddress> = {
  people: (id) => ({ to: "/people", search: { column: id } }),
  features: (id) => ({ to: "/features", search: { column: id } }),
  activities: (id) => ({ to: "/activities", search: { column: id } }),
  proposals: (id) => ({
    to: "/projects",
    search: { tab: "proposals", column: id },
  }),
  projects: (id) => ({ to: "/projects", search: { column: id } }),
  customers: (id) => ({
    to: "/projects",
    search: { tab: "customers", column: id },
  }),
  milestones: (id) => ({
    to: "/projects",
    search: { tab: "milestones", column: id },
  }),
  releases: (id) => ({ ...releasesAddress, search: { column: id } }),
  schedules: (id) => ({
    ...releasesAddress,
    search: { tab: "schedules", column: id },
  }),
};

// A release stream's details on Releases.
export const streamAddress = (streamId: string) =>
  ({
    to: "/releases/{-$streamId}",
    params: { streamId: undefined },
    search: { tab: "schedules", open: streamId },
  }) as const;

// A release's details on Releases.
export const releaseAddress = (releaseId: string) =>
  ({ ...releasesAddress, search: { open: releaseId } }) as const;

// A feature team on the Org chart's feature teams.
export const teamAddress = (teamId: string) =>
  ({
    to: "/org-chart",
    search: { teams: "feature", featureTeam: teamId },
  }) as const;

// A person's or planned hire's details on People, by their record's ID, which People gives way to
// the ID it shows them by once its own read of the people is done, so nothing is read before it.
export const personAddress = (id: string) =>
  ({ to: "/people", search: { open: id } }) as const;

export function useShowPerson(): (personId: string) => void {
  const navigate = useNavigate();
  return (personId) => {
    void navigate(personAddress(personId));
  };
}

function recordAddress(
  found: Pick<FoundRecord, "kind" | "id" | "table">,
): RecordAddress {
  const { kind, id } = found;
  switch (kind) {
    case "feature":
      return planAddress("features", id);
    case "activity":
      return planAddress("activities", id);
    case "project":
      return planAddress("projects", id);
    case "proposal":
      return planAddress("proposals", id);
    case "customer":
      return planAddress("customers", id);
    case "milestone":
      return planAddress("milestones", id);
    case "schedule":
      return streamAddress(id);
    case "release":
      return releaseAddress(id);
    case "person":
    case "hire":
      return personAddress(id);
    case "team":
      return teamAddress(id);
    case "list":
      return { to: "/lists/{-$listId}", params: { listId: id } };
    case "column":
      return columnPages[found.table ?? "people"](id);
    case "account":
      return { to: "/accounts", search: { open: id } };
    case "role":
      return { to: "/roles", search: { open: id } };
  }
}

// A link to a record keeps its discussion open, at a message, on the record's page.
const withDiscussion = (
  address: RecordAddress,
  { discussion, at }: Partial<KeptBeside>,
) => ({
  ...address,
  search: { ...("search" in address ? address.search : {}), discussion, at },
  replace: true,
});

// Opens a record's page with its discussion open at a message, by the record's own address, for a
// record the reader is known to read, such as a mention's, so no lookup by its key comes first. The
// discussion is read beside the page's own reads.
export function useOpenAtMessage(): (subject: Subject, at: string) => void {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (subject, at) => {
    void navigate({
      ...withDiscussion(recordAddress(subject), {
        discussion: openDiscussionValue(subject),
        at,
      }),
      replace: false,
    });
    queryClient.infiniteQuery(discussionQuery(subject)).catch(() => undefined);
  };
}

// What a link that opens no record shows: the key it names, as typed when it names none, and
// whether its record was removed.
export async function followLink(
  parsed: RecordKeyOf | undefined,
  typed: string,
  kept: Partial<KeptBeside> = {},
): Promise<{ shownKey: string; removed: boolean }> {
  if (parsed === undefined) return { shownKey: typed, removed: false };
  const lookup = await getJson(
    isCodedKey(parsed)
      ? `/api/go/${recordKey(parsed)}`
      : `/api/go/${parsed.kind}/${String(parsed.keyNumber)}`,
    recordLookupSchema,
  );
  if (lookup.result === "found") {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to redirect
    throw isFoundPrivate(lookup)
      ? redirect({ href: privatePagePath(lookup), replace: true })
      : redirect(
          withDiscussion(
            recordAddress(lookup),
            discussedKindSchema.safeParse(lookup.kind).success ? kept : {},
          ),
        );
  }
  return {
    shownKey: shownRecordKey(parsed),
    removed: lookup.result === "removed",
  };
}

// What following a Record column's records needs: a planned hire is followed by its address, as it
// may not be among the people a page shows, and a record no page of the plan or People shows, such
// as a release, on the page that does.
interface FollowLinked {
  showRecord: (tab: PlanTab, id: string) => void;
  showPerson: (personId: string) => void;
  showHire: (hireId: string) => void;
  showAt: (address: RecordAddress) => void;
}

const onTab =
  (tab: PlanTab) =>
  (follow: FollowLinked, id: string): void => {
    follow.showRecord(tab, id);
  };

const toPerson = (follow: FollowLinked, id: string): void => {
  follow.showPerson(id);
};

const toHire = (follow: FollowLinked, id: string): void => {
  follow.showHire(id);
};

// Opens a record's address once the page has been left as it asks, such as after asking to discard
// what is being written.
export function useNavigateAway(
  leave: (then: () => void) => void,
): (address: RecordAddress) => void {
  const navigate = useNavigate();
  return (address) => {
    leave(() => {
      void navigate(address);
    });
  };
}

const at =
  (address: (id: string) => RecordAddress) =>
  (follow: FollowLinked, id: string): void => {
    follow.showAt(address(id));
  };

// How a Record column's records are followed: to the plan's pages, to the person or planned hire on
// People, or to the page that shows a release, a schedule or a feature team.
const linkedTablePages: Record<
  LinkedTable,
  (follow: FollowLinked, id: string) => void
> = {
  people: toPerson,
  features: onTab("features"),
  projects: onTab("projects"),
  proposals: onTab("proposals"),
  customers: onTab("customers"),
  milestones: onTab("milestones"),
  releases: at(releaseAddress),
  schedules: at(streamAddress),
  feature_teams: at(teamAddress),
  activities: onTab("activities"),
  planned_hires: toHire,
};

// The pages an added Record column's values are followed to.
export const linkedRecords =
  (follow: FollowLinked): LinkedPageOf =>
  ({ linksTo }) => {
    // The table is always one of the fixed tables.
    // eslint-disable-next-line security/detect-object-injection
    const page = linksTo && linkedTablePages[linksTo];
    return (
      page &&
      ((id) => {
        page(follow, id);
      })
    );
  };
