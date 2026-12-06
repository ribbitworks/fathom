// SPDX-License-Identifier: Apache-2.0

// Renaming, moving and removing a page under Mine, with Undo. They're kept above every page, since
// removing the page that's open leaves it, and its Undo opens it again.

import type { ListedPrivatePage } from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createContext, type ReactNode, useContext } from "react";
import { useDialogState } from "./dialog-actions.tsx";
import { focusSoon } from "./focus.ts";
import { pageHeadingId } from "./page-header.tsx";
import {
  landingAfter,
  movePrivatePage,
  pagesMoved,
  privatePagesQuery,
  removePrivatePage,
} from "./private-pages.ts";
import {
  removalQuestion,
  removedWords,
  useRemovalQuestion,
} from "./removal-question.tsx";
import { RenamePageDialog } from "./rename-page-dialog.tsx";
import { useSaving } from "./saving.ts";

type Page = Pick<ListedPrivatePage, "id" | "name">;

interface MineChanges {
  // Each calls back to put focus where the change came from, once its dialog is left, or the page
  // renamed; removing the page lands elsewhere.
  rename: (page: Page, kept: () => void) => void;
  remove: (page: Page, kept: () => void) => void;
  // Moves a page to a place among the maker's pages, counting from the first.
  // Focus goes to the control with the id given, after the move and after its Undo.
  move: (page: Page, to: number, focusId: string) => void;
}

// Every page is drawn inside the provider, which the layout gives, so nothing is done without it.
const nothing = () => undefined;
const MineChangesContext = createContext<MineChanges>({
  rename: nothing,
  remove: nothing,
  move: nothing,
});

export const useMineChanges = () => useContext(MineChangesContext);

// The page landed on takes focus by its heading, so the next Tab starts from its top.
const focusHeading = () => {
  focusSoon(pageHeadingId);
};

export function MineChangesProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const question = useRemovalQuestion();
  const listed = useQuery(privatePagesQuery).data;
  const renaming = useDialogState<{ page: Page; kept: () => void }>();
  const changes = useSaving<ListedPrivatePage[]>({
    queryKey: privatePagesQuery.queryKey,
    removed: "This page was removed. Mine has been refreshed.",
    blocked: question.asking || renaming.opened,
  });
  const open = (pageId: string | undefined) => {
    void (
      pageId === undefined
        ? navigate({ to: "/" })
        : navigate({ to: "/mine/$pageId", params: { pageId } })
    ).then(focusHeading);
  };

  const remove = (page: Page, kept: () => void) => {
    const removed = { kind: "page", name: page.name };
    question.ask(
      removalQuestion(removed),
      () => {
        changes.save({
          next: (pages) => pages.filter(({ id }) => id !== page.id),
          save: async () => (await removePrivatePage(page.id)).changeSetId,
          failure: `Fathom could not remove ${page.name}.`,
          onFailed: kept,
          onSaved: (changeSetId, before) => {
            open(landingAfter(before, page.id));
            changes.done(
              removedWords(removed),
              changeSetId,
              before,
              undefined,
              () => {
                open(page.id);
              },
            );
          },
        });
      },
      kept,
    );
  };

  // Seen in place, so it shows no notification; Cmd+Z or Ctrl+Z undoes it.
  const move = (page: Page, to: number, focusId: string) => {
    changes.save({
      next: (pages) => pagesMoved(pages, page.id, to),
      save: async () => (await movePrivatePage(page.id, to)).changeSetId,
      failure: `Fathom could not move ${page.name}.`,
      onSaved: (changeSetId, before) => {
        changes.undoable(changeSetId, before, focusId);
      },
    });
    focusSoon(focusId);
  };

  return (
    <MineChangesContext.Provider
      value={{
        rename: (page, kept) => {
          renaming.open({ page, kept });
        },
        remove,
        move,
      }}
    >
      {children}
      {question.dialog}
      <RenamePageDialog
        page={renaming.dialog?.page}
        opened={renaming.opened}
        onClose={() => {
          renaming.close();
          renaming.dialog?.kept();
        }}
        onRenamed={(renamed, changeSetId) => {
          renaming.close();
          renaming.dialog?.kept();
          // With Mine's list unread, there is no name in it to change, nor to undo.
          if (listed === undefined) return;
          changes.shown(
            (pages) =>
              pages.map((one) =>
                one.id === renamed.id ? { ...one, name: renamed.name } : one,
              ),
            changeSetId,
            changes.undoable,
          );
        }}
      />
    </MineChangesContext.Provider>
  );
}
