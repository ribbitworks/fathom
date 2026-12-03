// SPDX-License-Identifier: Apache-2.0

// Where a draft's record is shown, and its key.

import {
  capacityModeNeeds,
  type LinkedRecord,
  type PageNeeds,
  pageNeeds,
  type RecordKeyOf,
  type RecordPage,
  recordPage,
} from "@fathom/shared";
import type { LinkOptions } from "@tanstack/react-router";

// An allocation, which has no key, is shown in its details on Capacity's Allocations.
export interface AllocationPlace {
  kind: "allocation";
  id: string;
}

export type DraftPlace = LinkedRecord | AllocationPlace | "planning-settings";

// The key of a draft's record, or none for the planning settings or an allocation, which have none.
export const placeKey = (place: DraftPlace): RecordKeyOf | undefined =>
  place === "planning-settings" || place.kind === "allocation"
    ? undefined
    : { kind: place.kind, keyNumber: place.keyNumber };

// What each page a record opens on is called in a link to it, as People's Show on org chart calls
// the Org chart.
const pageNames: Record<RecordPage | "planning-settings", string> = {
  people: "People",
  lists: "Lists",
  releases: "Releases",
  features: "Features",
  activities: "Activities",
  projects: "Projects",
  "org-chart": "org chart",
  "planning-settings": "Planning settings",
  accounts: "Accounts",
  roles: "Roles",
};

export interface ShownPlace {
  pageName: string;
  needs: PageNeeds;
  address: LinkOptions;
}

const settingsPlace: ShownPlace = {
  pageName: pageNames["planning-settings"],
  needs: pageNeeds["planning-settings"],
  address: { to: "/planning-settings" },
};

// What Capacity's address holds to show an allocation's details.
const allocationSearch = (id: string) => ({ mode: "allocations", open: id });

// The address showing a record with no key, such as an allocation's details, which Copy link copies.
export const placeAddress = (place: DraftPlace): string | undefined =>
  place !== "planning-settings" && place.kind === "allocation"
    ? `/capacity?${new URLSearchParams(allocationSearch(place.id)).toString()}`
    : undefined;

export function shownPlace(place: DraftPlace): ShownPlace {
  if (place === "planning-settings") return settingsPlace;
  if (place.kind === "allocation") {
    return {
      pageName: "Capacity",
      needs: [capacityModeNeeds.allocations],
      address: {
        to: "/capacity",
        search: allocationSearch(place.id),
      },
    };
  }
  const page = recordPage(place);
  return {
    // The page is always one of the fixed pages.
    // eslint-disable-next-line security/detect-object-injection
    pageName: pageNames[page],
    // eslint-disable-next-line security/detect-object-injection
    needs: pageNeeds[page],
    address: {
      to: "/go/$kind/$keyNumber",
      params: { kind: place.kind, keyNumber: String(place.keyNumber) },
    },
  };
}
