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

// The settings the server last kept, which a refused change goes back to.
const keptKey = ["account-settings", "kept"];

// A change sent, and what to say if it is the last one sent and is refused; a last page refused says
// nothing, since nobody asked for it and the next page opened sends it again.
interface Sent {
  change: AccountSettingsChange;
  refused?: string;
}

// The sidebar's folds: whether a section is folded and the last page opened in it, folding or
// opening a section, and keeping the page opened, each shown at once and kept with the account.
// Until the folds are read, a heading doesn't fold but says so, so a change never drops folds not
// yet known. Changes go one at a time, each sending only what it changes, so a page opened in one
// browser never undoes a fold made in another. Once none is left to send, a refused change goes
// back to the settings the server last kept, then reads them again.
export function useFolds(): {
  read: boolean;
  folded: (section: SidebarSection) => boolean;
  lastPage: (section: SidebarSection) => string | undefined;
  flip: (section: SidebarSection) => void;
  keepLast: (section: SidebarSection, page: string) => void;
} {
  const client = useQueryClient();
  const data = useQuery(accountSettingsQuery).data;
  const settings = data ?? defaultAccountSettings;
  const lastOfThem = () => client.isMutating({ mutationKey: changing }) === 1;
  const change = useMutation({
    mutationKey: changing,
    scope: { id: changing.join("/") },
    mutationFn: ({ change: sent }: Sent) =>
      sendJsonFor("PATCH", path, sent, accountSettingsSchema),
    onSuccess: (kept) => {
      client.setQueryData(keptKey, kept);
      if (lastOfThem())
        client.setQueryData(accountSettingsQuery.queryKey, kept);
    },
    onError: async (error, { refused }) => {
      if (!lastOfThem()) return;
      if (refused !== undefined) notifyFailure(describeProblem(error, refused));
      client.setQueryData(
        accountSettingsQuery.queryKey,
        client.getQueryData<AccountSettings>(keptKey),
      );
      await client.invalidateQueries(accountSettingsQuery);
    },
  });
  const send = (now: AccountSettings, shown: AccountSettings, sent: Sent) => {
    // With no change on its way, what shows is what the server keeps.
    if (client.isMutating({ mutationKey: changing }) === 0)
      client.setQueryData(keptKey, now);
    void client.cancelQueries(accountSettingsQuery);
    client.setQueryData<AccountSettings>(accountSettingsQuery.queryKey, shown);
    change.mutate(sent);
  };
  return {
    read: data !== undefined,
    folded: (section) => settings.foldedSections.includes(section),
    // The section is one of the sidebar's own keys, never a value from outside.
    // eslint-disable-next-line security/detect-object-injection
    lastPage: (section) => settings.lastPages[section],
    flip: (section) => {
      const now = client.getQueryData(accountSettingsQuery.queryKey);
      if (now === undefined) {
        notifyFailure("Fathom could not read the sidebar's folds. Try again.");
        void client.invalidateQueries(accountSettingsQuery);
        return;
      }
      const foldedSections = now.foldedSections.includes(section)
        ? now.foldedSections.filter((one) => one !== section)
        : [...now.foldedSections, section];
      send(
        now,
        { ...now, foldedSections },
        {
          change: { foldedSections },
          refused: "Fathom could not keep the sidebar's folds.",
        },
      );
    },
    keepLast: (section, page) => {
      const now = client.getQueryData(accountSettingsQuery.queryKey);
      // The section is one of the sidebar's own keys here too.
      // eslint-disable-next-line security/detect-object-injection
      if (now === undefined || now.lastPages[section] === page) return;
      const lastPages = { [section]: page };
      send(
        now,
        { ...now, lastPages: { ...now.lastPages, ...lastPages } },
        { change: { lastPages } },
      );
    },
  };
}
