// SPDX-License-Identifier: Apache-2.0

// The view each page last showed, kept on the server for the signed-in account: reading them
// once, deciding when a page opens on its last view and at which address, and keeping the view a
// page shows.

import {
  firstTableOf,
  type LastView,
  type LastViewRequest,
  lastViewRequestSchema,
  lastViewsSchema,
  type TableKeys,
  viewPageOf,
  type ViewTable,
  viewWith,
} from "@fathom/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { getJson, sendJson } from "./api.ts";
import { sameView, savedFor, type View, viewFrom } from "./table-view.ts";

// How long after the last change the view is kept, so typing a search sends it once.
const keptAfter = 1000;

export const lastViewsPath = "/api/last-views";

export const readLastViews = () => getJson(lastViewsPath, lastViewsSchema);

// Read once for the session, which signing in or out starts afresh.
export const lastViewsQuery = queryOptions({
  queryKey: ["last-views"],
  queryFn: readLastViews,
  staleTime: Number.POSITIVE_INFINITY,
  retry: false,
});

// The history state the left-hand menu's links carry, so a page chosen there while it is already
// open shows its last view too, as it would if opened from another page.
export const menuChoice = { fromMenu: true } as const;

export const menuChoiceSchema = z.object({ fromMenu: z.literal(true) });

// Whether a page opens on its last view: when it is opened from another page, or chosen in the
// left-hand menu while it is open, but not when its own view changes, such as by Clear view.
export const opensLastView = (cause: string, fromMenu: boolean): boolean =>
  cause === "enter" || fromMenu;

// The view a page shows, with the saved view it started from, the page's mode, and the day or month
// it shows when not today's, as it is kept.
export interface Shown {
  table: ViewTable;
  view: View;
  applied: string | undefined;
  mode?: string | undefined;
  day?: string | undefined;
  // The page's choices that narrow what it lists, such as a tab, one team or a day, which a link
  // naming an item must not have laid over it, so the item is listed.
  narrowing?: readonly string[];
}

// The view a page keeps, naming only what its table has, when the page says, as the server keeps it.
export function requestFor(shown: Shown, keys?: TableKeys): LastViewRequest {
  const definition = {
    ...savedFor(shown.view),
    ...(shown.day === undefined ? {} : { day: shown.day }),
  };
  return {
    table: shown.table,
    definition: keys === undefined ? definition : viewWith(definition, keys),
    ...(shown.applied === undefined ? {} : { view: shown.applied }),
    ...(shown.mode === undefined ? {} : { mode: shown.mode }),
  };
}

// Whether the page's address names no view, saved view, mode or day, so the last view may be shown.
export const namesNoView = (shown: Shown): boolean =>
  shown.applied === undefined &&
  shown.mode === undefined &&
  shown.day === undefined &&
  Object.keys(savedFor(shown.view)).length === 0;

// Whether the view shown is the one kept, so keeping it again would change nothing.
export function isKept(shown: Shown, last: LastView | undefined): boolean {
  return (
    last !== undefined &&
    last.table === shown.table &&
    last.view === shown.applied &&
    last.mode === shown.mode &&
    last.definition.day === shown.day &&
    sameView(viewFrom(last.definition), shown.view)
  );
}

// The address to open a page on, by the names it gives a view, and the table the last view was on:
// none when the address names a view, already shows the last view, names a tab other than the
// page's first and the last view's, or names something on the tab shown, as a link to a record does.
// An address naming an item takes no choice that would narrow what is listed, so the item is listed,
// nor the saved view such a choice was part of; and none when nothing else would be kept.
export function lastViewAddress(
  shown: Shown,
  last: LastView | undefined,
  namesItem = false,
): { table: ViewTable; address: Record<string, unknown> } | undefined {
  if (last === undefined || !namesNoView(shown) || isKept(shown, last)) {
    return undefined;
  }
  const page = viewPageOf(shown.table);
  const onFirstTab = shown.table === firstTableOf(page);
  if (last.table !== shown.table && (!onFirstTab || namesItem)) {
    return undefined;
  }
  const { choices, ...definition } = last.definition;
  const narrowing = new Set(namesItem ? shown.narrowing : []);
  const keptOf = (parts: object) =>
    Object.entries(parts).filter(([key]) => !narrowing.has(key));
  const kept = [...keptOf(definition), ...keptOf(choices ?? {})];
  const narrowed =
    kept.length <
    Object.keys(definition).length + Object.keys(choices ?? {}).length;
  const address = {
    ...Object.fromEntries(kept),
    ...(last.view === undefined || narrowed ? {} : { view: last.view }),
    ...(last.mode === undefined ? {} : { mode: last.mode }),
  };
  if (last.table === shown.table && Object.keys(address).length === 0) {
    return undefined;
  }
  return { table: last.table, address };
}

// Keeps the view a page shows as its last view, once the views kept have been read, naming only what
// its table has, for a page that says, such as a column removed since.
export function useLastView(shown: Shown, keys?: TableKeys): void {
  const page = viewPageOf(shown.table);
  const queryClient = useQueryClient();
  const { isFetched } = useQuery(lastViewsQuery);
  // Read from the cache, since reading more of the query than isFetched would draw the page again as
  // each view is kept.
  const views = queryClient.getQueryData(lastViewsQuery.queryKey);
  // The page is always one of the fixed pages.
  // eslint-disable-next-line security/detect-object-injection
  const stored = views?.[page];
  // A page that opened on its default, on its first tab, with nothing kept, has nothing to keep
  // either; another tab is kept, so the page opens on it again.
  const unchanged =
    isKept(shown, stored) ||
    (stored === undefined &&
      namesNoView(shown) &&
      shown.table === firstTableOf(page));
  const key = JSON.stringify(requestFor(shown, keys));
  // The view waiting to be kept, kept at once if the page is left or reloaded first.
  const pending = useRef<() => void>(undefined);
  useEffect(() => {
    const keepNow = () => {
      pending.current?.();
    };
    window.addEventListener("pagehide", keepNow);
    return () => {
      window.removeEventListener("pagehide", keepNow);
      keepNow();
    };
  }, []);
  useEffect(() => {
    pending.current = undefined;
    if (!isFetched) return;
    if (unchanged) return;
    let kept = false;
    // Once at most, since a page the browser keeps whole as it is left runs on when it comes back.
    const keep = () => {
      if (kept) return;
      kept = true;
      pending.current = undefined;
      // A view the server would refuse, such as one with too long a search, is not kept.
      const request = lastViewRequestSchema.safeParse(JSON.parse(key)).data;
      if (request === undefined) return;
      queryClient.setQueryData(lastViewsQuery.queryKey, (views) => ({
        ...views,
        [page]: request,
      }));
      // Keeping the view is a convenience, so a failure is left unsaid.
      sendJson("PUT", `${lastViewsPath}/${page}`, request, {
        outlivesPage: true,
      }).catch(() => undefined);
    };
    pending.current = keep;
    const timer = setTimeout(keep, keptAfter);
    return () => {
      clearTimeout(timer);
    };
  }, [isFetched, unchanged, key, page, queryClient]);
}
