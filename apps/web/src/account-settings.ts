// SPDX-License-Identifier: Apache-2.0

// The settings the signed-in account keeps for itself on the server, such as the sidebar's folded
// sections and the messages' order: read once for the session, and changed as the account changes
// them.

import {
  type AccountSettings,
  type AccountSettingsChange,
  accountSettingsSchema,
  withSettingsChange,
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

// A change sent, and what to say if it is the last one sent and is refused.
interface Sent {
  change: AccountSettingsChange;
  refused?: string;
}

// What to say of a change: if it is the last one sent and is refused, and if the settings aren't
// read yet. A change with nothing to say when refused is one nobody asked for, such as a last page,
// which the next page opened sends again; one with nothing to say unread is left unsent.
interface Saying {
  refused?: string;
  unread?: string;
}

// Changes the settings: each change shown at once and kept with the account. Until the settings are
// read, a change is left unsent, so it never drops settings not yet known. Changes go one at a
// time, each sending only what it changes, so a change in one browser never undoes another's.
// Once none is left to send, a refused change goes back to the settings the server last kept, then
// reads them again. A change is made from the settings shown, or is undefined when it changes
// nothing.
function useSettingsChange() {
  const client = useQueryClient();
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
  return (
    made: (now: AccountSettings) => AccountSettingsChange | undefined,
    { refused, unread }: Saying = {},
  ) => {
    const now = client.getQueryData(accountSettingsQuery.queryKey);
    if (now === undefined) {
      if (unread === undefined) return;
      notifyFailure(unread);
      void client.invalidateQueries(accountSettingsQuery);
      return;
    }
    const sent = made(now);
    if (sent === undefined) return;
    // With no change on its way, what shows is what the server keeps.
    if (client.isMutating({ mutationKey: changing }) === 0)
      client.setQueryData(keptKey, now);
    void client.cancelQueries(accountSettingsQuery);
    client.setQueryData<AccountSettings>(
      accountSettingsQuery.queryKey,
      withSettingsChange(now, sent),
    );
    change.mutate(
      refused === undefined ? { change: sent } : { change: sent, refused },
    );
  };
}

// The sidebar's folds: whether a section is folded and the last page opened in it, folding or
// opening a section, and keeping the page opened. Until the folds are read, a heading doesn't fold
// but says so.
export function useFolds(): {
  read: boolean;
  folded: (section: SidebarSection) => boolean;
  lastPage: (section: SidebarSection) => string | undefined;
  flip: (section: SidebarSection) => void;
  keepLast: (section: SidebarSection, page: string) => void;
} {
  const data = useQuery(accountSettingsQuery).data;
  const settings = data ?? defaultAccountSettings;
  const keep = useSettingsChange();
  return {
    read: data !== undefined,
    folded: (section) => settings.foldedSections.includes(section),
    // The section is one of the sidebar's own keys, never a value from outside.
    // eslint-disable-next-line security/detect-object-injection
    lastPage: (section) => settings.lastPages[section],
    flip: (section) => {
      keep(
        (now) => ({
          folds: { [section]: !now.foldedSections.includes(section) },
        }),
        {
          refused: "Fathom could not keep the sidebar's folds.",
          unread: "Fathom could not read the sidebar's folds. Try again.",
        },
      );
    },
    keepLast: (section, page) => {
      keep((now) =>
        // The section is one of the sidebar's own keys here too.
        // eslint-disable-next-line security/detect-object-injection
        now.lastPages[section] === page
          ? undefined
          : { lastPages: { [section]: page } },
      );
    },
  };
}

// The order a discussion lists its messages in, oldest first until the account chooses newest
// first, and choosing it.
export function useMessageOrder(): {
  newestFirst: boolean;
  choose: (newestFirst: boolean) => void;
} {
  const keep = useSettingsChange();
  return {
    newestFirst: (useQuery(accountSettingsQuery).data ?? defaultAccountSettings)
      .newestFirst,
    choose: (newestFirst) => {
      keep(() => ({ newestFirst }), {
        refused: "Fathom could not keep the messages' order.",
        unread: "Fathom could not read the messages' order. Try again.",
      });
    },
  };
}
