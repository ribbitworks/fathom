// SPDX-License-Identifier: Apache-2.0

// The signed-in person's own pages under Mine, as read and changed through the API.

import {
  type FieldRequest,
  type ListedPrivatePage,
  listedPrivatePageSchema,
  pageNeeds,
  type Permission,
  type PrivatePage,
  privatePageLengths,
  privatePageRequestSchema,
  privatePageSchema,
  savedPrivatePageSchema,
  sameName,
  savedSchema,
  privatePageCaps,
  type PrivatePagePosition,
  reaches,
  roomLeft,
  tooManyColumns,
} from "@fathom/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { CellChange } from "./cell-kinds.tsx";
import { getJson, sendDeleteFor, sendJsonFor } from "./api.ts";
import { takenNameProblem } from "./lists.ts";
import { movedItem } from "./table-view.ts";
import type { Saved } from "./saving.ts";
import { sessionQuery } from "./session.ts";

const pagesPath = "/api/private-pages";
const pagePath = (pageId: string) =>
  `${pagesPath}/${encodeURIComponent(pageId)}`;
const rowPath = (pageId: string, rowId: string) =>
  `${pagePath(pageId)}/rows/${encodeURIComponent(rowId)}`;
const columnPath = (pageId: string, columnId: string) =>
  `${pagePath(pageId)}/columns/${encodeURIComponent(columnId)}`;

export const privatePagesQuery = queryOptions({
  queryKey: ["private-pages"],
  queryFn: () => getJson(pagesPath, z.array(listedPrivatePageSchema)),
});

// Whether a role's permissions show Mine.
export const showsMine = (permissions: readonly Permission[]): boolean =>
  reaches(pageNeeds.mine, permissions);

// The user's private pages, asked for only where the role shows Mine, since the server refuses any
// other role, and only while the caller needs them.
export function usePrivatePages(needed = true) {
  const permissions = useQuery(sessionQuery).data?.permissions ?? [];
  return useQuery({
    ...privatePagesQuery,
    enabled: needed && showsMine(permissions),
  });
}

export const privatePageQuery = (pageId: string) =>
  queryOptions({
    queryKey: [...privatePagesQuery.queryKey, pageId],
    queryFn: () => getJson(pagePath(pageId), privatePageSchema),
  });

// A page saved, as the server reads it back, and the change set it was saved in.
export interface SavedPage {
  page: PrivatePage;
  changeSetId: string | null;
}

// A save's answer, with the page as it now is, shown without reading it again.
export const pageSaved = ({
  page,
  changeSetId,
}: SavedPage): Saved<never, PrivatePage> => ({ changeSetId, data: page });

export const makePrivatePage = (
  request: z.input<typeof privatePageRequestSchema>,
) => sendJsonFor("POST", pagesPath, request, savedPrivatePageSchema);

export const addPrivateRow = (pageId: string, change: CellChange) =>
  sendJsonFor(
    "POST",
    `${pagePath(pageId)}/rows`,
    change,
    savedPrivatePageSchema,
  );

export const changePrivateRow = (
  pageId: string,
  rowId: string,
  change: CellChange,
) =>
  sendJsonFor("PATCH", rowPath(pageId, rowId), change, savedPrivatePageSchema);

export const removePrivateRow = (pageId: string, rowId: string) =>
  sendDeleteFor(rowPath(pageId, rowId), savedPrivatePageSchema);

export const addPrivateColumn = (pageId: string, request: FieldRequest) =>
  sendJsonFor(
    "POST",
    `${pagePath(pageId)}/columns`,
    request,
    savedPrivatePageSchema,
  );

export const changePrivateColumn = (
  pageId: string,
  columnId: string,
  request: FieldRequest,
) =>
  sendJsonFor(
    "PUT",
    columnPath(pageId, columnId),
    request,
    savedPrivatePageSchema,
  );

export const removePrivateColumn = (pageId: string, columnId: string) =>
  sendDeleteFor(columnPath(pageId, columnId), savedPrivatePageSchema);

export const renamePrivatePage = (pageId: string, name: string) =>
  sendJsonFor("PATCH", pagePath(pageId), { name }, savedPrivatePageSchema);

export const removePrivatePage = (pageId: string) =>
  sendDeleteFor(pagePath(pageId), savedSchema);

// Moves a page to a place among its maker's pages, counting from the first.
export const movePrivatePage = (pageId: string, position: number) =>
  sendJsonFor(
    "PUT",
    `${pagePath(pageId)}/position`,
    { position } satisfies PrivatePagePosition,
    savedSchema,
  );

// The pages in their new order once one moves to a place, each with its place.
export const pagesMoved = (
  pages: readonly ListedPrivatePage[],
  pageId: string,
  to: number,
): ListedPrivatePage[] => {
  const from = pages.findIndex(({ id }) => id === pageId);
  return from < 0
    ? [...pages]
    : movedItem(pages, from, to).map((page, position) => ({
        ...page,
        position,
      }));
};

// The id of a page's link under Mine, which keeps focus as the page moves.
export const minePageLinkId = (pageId: string) => `mine-page-${pageId}`;

// Where removing a page leaves its maker: the page after it under Mine, or else the one before, or
// none, for the Overview, once Mine is empty.
export function landingAfter(
  pages: readonly { id: string }[],
  removed: string,
): string | undefined {
  const at = pages.findIndex(({ id }) => id === removed);
  if (at < 0) return undefined;
  return (pages[at + 1] ?? (at > 0 ? pages[at - 1] : undefined))?.id;
}

// The name's problem, if any: needed, too long, or another of the maker's pages has it already,
// or the server said so of the name last sent.
export const pageNameProblem = (
  name: string,
  pages: readonly Pick<ListedPrivatePage, "id" | "name">[],
  renaming: string | undefined,
  refusedAsTaken: boolean,
) =>
  takenNameProblem(
    "page",
    name,
    privatePageLengths.name,
    refusedAsTaken ||
      pages.some((page) => page.id !== renaming && sameName(page.name, name)),
  );

// Why a page can take no more columns, or none while it can, or isn't read yet.
export const newColumnTurnedOff = (
  page: Pick<PrivatePage, "columns"> | undefined,
): string | undefined =>
  page !== undefined &&
  roomLeft(privatePageCaps.columns, page.columns.length) === 0
    ? tooManyColumns
    : undefined;
