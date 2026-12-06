// SPDX-License-Identifier: Apache-2.0

// The settings the signed-in account keeps for itself on the server, such as the sidebar's folded
// sections: read once for the session, and changed as the account changes them.

import {
  type AccountSettings,
  type AccountSettingsChange,
  accountSettingsSchema,
  defaultAccountSettings,
  type SidebarSection,
} from "@fathom/shared";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { getJson, sendJsonFor } from "./api.ts";

const path = "/api/account-settings";

export const accountSettingsQuery = queryOptions({
  queryKey: ["account-settings"],
  queryFn: () => getJson(path, accountSettingsSchema),
  staleTime: Number.POSITIVE_INFINITY,
});

// The sidebar's folds: whether a section is folded, and folding or opening it, shown at once and
// kept with the account. A change the server refuses goes back to what it keeps.
export function useFolds(): {
  folded: (section: SidebarSection) => boolean;
  flip: (section: SidebarSection) => void;
} {
  const client = useQueryClient();
  const settings =
    useQuery(accountSettingsQuery).data ?? defaultAccountSettings;
  const change = useMutation({
    mutationFn: (foldedSections: SidebarSection[]) =>
      sendJsonFor(
        "PATCH",
        path,
        { foldedSections } satisfies AccountSettingsChange,
        accountSettingsSchema,
      ),
    onMutate: (foldedSections) => {
      client.setQueryData<AccountSettings>(
        accountSettingsQuery.queryKey,
        (kept) => ({ ...(kept ?? defaultAccountSettings), foldedSections }),
      );
    },
    onSuccess: (kept) => {
      client.setQueryData(accountSettingsQuery.queryKey, kept);
    },
    onError: () => client.invalidateQueries(accountSettingsQuery),
  });
  const folded = (section: SidebarSection) =>
    settings.foldedSections.includes(section);
  return {
    folded,
    flip: (section) => {
      change.mutate(
        folded(section)
          ? settings.foldedSections.filter((one) => one !== section)
          : [...settings.foldedSections, section],
      );
    },
  };
}
