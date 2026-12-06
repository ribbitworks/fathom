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
import { describeProblem, getJson, sendJsonFor } from "./api.ts";
import { notifyFailure } from "./notices.tsx";

const path = "/api/account-settings";

export const readAccountSettings = () => getJson(path, accountSettingsSchema);

export const accountSettingsQuery = queryOptions({
  queryKey: ["account-settings"],
  queryFn: readAccountSettings,
  staleTime: Number.POSITIVE_INFINITY,
});

const changing = ["account-settings", "change"];

// The folds the server last kept, which a refused change goes back to.
const keptKey = ["account-settings", "kept"];

// The sidebar's folds: whether a section is folded, and folding or opening it, shown at once and
// kept with the account. Until the folds are read, a heading doesn't fold but says so, so a change
// never drops folds not yet known. Each change sends every fold as of that click, and changes go one at a time,
// so the last one sent is what the server keeps. Once none is left to send, a refused change says so
// and goes back to the folds the server last kept, then reads them again.
export function useFolds(): {
  folded: (section: SidebarSection) => boolean;
  flip: (section: SidebarSection) => void;
} {
  const client = useQueryClient();
  const settings =
    useQuery(accountSettingsQuery).data ?? defaultAccountSettings;
  const lastOfThem = () => client.isMutating({ mutationKey: changing }) === 1;
  const change = useMutation({
    mutationKey: changing,
    scope: { id: changing.join("/") },
    mutationFn: (foldedSections: SidebarSection[]) =>
      sendJsonFor(
        "PATCH",
        path,
        { foldedSections } satisfies AccountSettingsChange,
        accountSettingsSchema,
      ),
    onSuccess: (kept) => {
      client.setQueryData(keptKey, kept);
      if (lastOfThem())
        client.setQueryData(accountSettingsQuery.queryKey, kept);
    },
    onError: async (error) => {
      if (!lastOfThem()) return;
      notifyFailure(
        describeProblem(error, "Fathom could not keep the sidebar's folds."),
      );
      client.setQueryData(
        accountSettingsQuery.queryKey,
        client.getQueryData<AccountSettings>(keptKey),
      );
      await client.invalidateQueries(accountSettingsQuery);
    },
  });
  const folded = (section: SidebarSection) =>
    settings.foldedSections.includes(section);
  return {
    folded,
    flip: (section) => {
      const now = client.getQueryData(accountSettingsQuery.queryKey);
      if (now === undefined) {
        notifyFailure("Fathom could not read the sidebar's folds. Try again.");
        void client.invalidateQueries(accountSettingsQuery);
        return;
      }
      // With no change on its way, what shows is what the server keeps.
      if (client.isMutating({ mutationKey: changing }) === 0)
        client.setQueryData(keptKey, now);
      const foldedSections = now.foldedSections.includes(section)
        ? now.foldedSections.filter((one) => one !== section)
        : [...now.foldedSections, section];
      void client.cancelQueries(accountSettingsQuery);
      client.setQueryData<AccountSettings>(accountSettingsQuery.queryKey, {
        ...now,
        foldedSections,
      });
      change.mutate(foldedSections);
    },
  };
}
