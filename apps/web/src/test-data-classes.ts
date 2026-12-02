// SPDX-License-Identifier: Apache-2.0

// Fictional columns and lists for the Data classes page's tests, and the permissions of a role that
// classifies data.

import type { Field, List, Permission } from "@fathom/shared";
import { draftToDecide } from "./test-draft-lists.ts";

export const classifierPermissions: Permission[] = [
  "plan:view",
  "features:view",
  "people:view",
  "personal:view",
  "configuration:view",
  "data:classify",
];

const addedDraft = { ...draftToDecide, action: "created" as const };
const removedDraft = { ...draftToDecide, action: "deleted" as const };

const fictionalField = (
  id: string,
  keyNumber: number,
  name: string,
  extra: Partial<Field>,
): Field => ({
  id,
  keyNumber,
  name,
  type: "link",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  ...extra,
});

export const sites: List = {
  id: "00000000-0000-4000-8000-00000000c101",
  keyNumber: 3,
  name: "Sites",
  description: "",
  visibility: "general",
  retired: false,
  choices: [],
  usedBy: [{ page: "People", column: "Site" }],
};

export const sizes: List = {
  ...sites,
  id: "00000000-0000-4000-8000-00000000c102",
  keyNumber: 4,
  name: "Sizes",
  onFeatures: true,
  usedBy: [
    { page: "Activities", column: "Size" },
    { page: "Features", column: "Size" },
  ],
};

export const unused: List = {
  ...sites,
  id: "00000000-0000-4000-8000-00000000c105",
  keyNumber: 5,
  name: "Certifications",
  usedBy: [],
};

export const draftedList: List = {
  ...sites,
  id: "00000000-0000-4000-8000-00000000c103",
  name: "Drafted",
  draft: { ...addedDraft, changed: [], live: {} },
};

export const removedList: List = {
  ...sites,
  id: "00000000-0000-4000-8000-00000000c104",
  name: "Removed",
  draft: { ...removedDraft, changed: [], live: {} },
};

export const site = fictionalField(
  "00000000-0000-4000-8000-00000000c201",
  7,
  "Site",
  {
    type: "choice",
    listId: sites.id,
    visibility: null,
  },
);

export const profile = fictionalField(
  "00000000-0000-4000-8000-00000000c202",
  8,
  "Profile",
  {
    visibility: "personal",
  },
);

export const draftedColumn = fictionalField(
  "00000000-0000-4000-8000-00000000c203",
  9,
  "Drafted column",
  {
    draft: { ...addedDraft, changed: [], live: {} },
  },
);
