// SPDX-License-Identifier: Apache-2.0

// A table's saved views, through the server's API, for every page that has them: reading, saving,
// renaming, updating, sharing, and deleting them, and undoing each change.

import {
  changeSetIdSchema,
  type KeptTime,
  keptTimeOf,
  type ListedView,
  listedViewSchema,
  monthOf,
  savedSchema,
  type SavedView,
  type SavedViewChange,
  type SavedViewRequest,
  type TableKeys,
  type UnusableView,
  type ViewTable,
} from "@fathom/shared";
import { Modal } from "@mantine/core";
import { type QueryKey, queryOptions, useQuery } from "@tanstack/react-query";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { z } from "zod";
import { getJson, sendDeleteFor, sendJsonFor } from "./api.ts";
import { formatDay, formatMonth } from "./day-formats.ts";
import { useLastView } from "./last-views.ts";
import { notifySuccess } from "./notices.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { useSaving } from "./saving.ts";
import { useSteady } from "./steady.ts";
import { type SavedViews, type ViewPart, viewScopes } from "./views-menu.tsx";
import { type ApplyView, savedFor, type View } from "./table-view.ts";
import {
  type NamedView,
  type SavedViewResult,
  ViewDialog,
} from "./view-dialog.tsx";
import { noUndo } from "./dialog-actions.tsx";

const viewsPath = (table: ViewTable) => `/api/views/${table}`;
const viewPath = (table: ViewTable, id: string) =>
  `${viewsPath(table)}/${encodeURIComponent(id)}`;
const viewResponse = z.object({
  view: listedViewSchema,
  changeSetId: changeSetIdSchema,
});

// A table's views, under the key of the page's records, so whatever reloads them, such as an
// approval or a change of class, reloads the views too.
const readViews = (table: ViewTable) =>
  getJson(viewsPath(table), z.array(listedViewSchema));

const viewsQuery = (table: ViewTable, within: QueryKey) =>
  queryOptions({
    queryKey: [...within, "views", table],
    queryFn: () => readViews(table),
  });

const isUsable = (view: ListedView): view is SavedView => "definition" in view;

// The day or month a saved view opens on, as its reader is sent it.
const dayOf = (listed: readonly ListedView[], id: string) =>
  listed.filter(isUsable).find((each) => each.id === id)?.definition.day;

const isUnusable = (view: ListedView): view is UnusableView => !isUsable(view);

async function createView(
  table: ViewTable,
  request: SavedViewRequest,
): Promise<SavedViewResult> {
  return sendJsonFor("POST", viewsPath(table), request, viewResponse);
}

// Renames a saved view, saves a new view over it, shares it or takes it back, or any of these.
async function updateView(
  table: ViewTable,
  id: string,
  change: SavedViewChange,
): Promise<SavedViewResult> {
  return sendJsonFor("PUT", viewPath(table, id), change, viewResponse);
}

async function deleteView(
  table: ViewTable,
  id: string,
): Promise<string | null> {
  return (await sendDeleteFor(viewPath(table, id), savedSchema)).changeSetId;
}

// The views with one added or replaced.
function withView(
  views: readonly ListedView[],
  saved: ListedView,
): ListedView[] {
  return views.some((other) => other.id === saved.id)
    ? views.map((other) => (other.id === saved.id ? saved : other))
    : [...views, saved];
}

// A view as the naming dialog checks a name against it, one that can't be used being personal.
const nameable = (view: ListedView): NamedView => ({
  id: view.id,
  name: view.name,
  scope: isUsable(view) ? view.scope : "personal",
});

// Naming a saved view: a new one for the view shown, with what saving it keeps and the day it may
// keep, or one to rename.
type Naming =
  | { view: View; parts: readonly ViewPart[]; day: string | undefined }
  | { renaming: SavedView | UnusableView };

// The time a page shows, for a page whose saved views may keep it: People's day, or the month a
// month grid's count is for.
export interface ShownTime {
  kept: KeptTime;
  // The day, or the month's first day, shown now.
  shown: () => string;
  // The day the address asks for, which a view just saved stays on; none for today.
  asked: string | undefined;
  // Today, or the current month's first day, which a page shows when none is asked for.
  today: string;
}

// The day or month a view keeps, or a page shows, as kept: none for today's, which a page shows
// unless asked for another.
export const keptAs = (day: string | undefined, today: string) =>
  day === today ? undefined : day;

// The day or month kept, as a view's line and Save view's Includes name it.
const keptWords = (kept: KeptTime, day: string) =>
  kept === "month" ? formatMonth(monthOf(day)) : formatDay(day);

const keptPartNames: Record<KeptTime, string> = {
  day: "Date",
  month: "Month",
};

// A definition keeping the day given, if any.
const onDay = (view: View, day: string | undefined) =>
  day === undefined ? savedFor(view) : { ...savedFor(view), day };

type Handlers = Omit<
  SavedViews,
  "views" | "unusable" | "applied" | "keptOn" | "keepsTime" | "timeChanged"
>;

const noViews: ListedView[] = [];

// The page's saved views, and keeping the view it shows as its last view, which the router shows
// again when the page opens with no view in its address.
export function useSavedViews({
  table,
  within,
  view,
  applied,
  mode,
  onApply,
  canShare,
  time,
  blocked = false,
  keys,
}: {
  table: ViewTable;
  // The key of the page's records.
  within: QueryKey;
  view: View;
  // The saved view the page's view started from, as its address names it.
  applied: string | undefined;
  // The page's mode, such as Features' Board, for a page with modes.
  mode?: string | undefined;
  onApply: ApplyView;
  canShare: boolean;
  // For a page whose views may keep the time it shows, and only while it shows other times.
  time?: ShownTime | undefined;
  // While another of the page's dialogs is open, which Cmd+Z leaves alone.
  blocked?: boolean;
  // What the page's table has, for a table whose columns change, so its last view names no other.
  keys?: TableKeys | undefined;
}): { saved: SavedViews; dialogs: ReactNode; opened: boolean } {
  // The day or month shown, as a view keeps it, which marks the view changed as any other part does.
  const shownDay =
    time === undefined ? undefined : keptAs(time.asked, time.today);
  useLastView({ table, view, applied, mode, day: shownDay }, keys);
  const query = viewsQuery(table, within);
  // Until the views load, the page offers none, and a view's name is checked against none.
  const listed = useQuery(query).data ?? noViews;
  const [naming, setNaming] = useState<Naming>();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const deleteQuestion = useRemovalQuestion();
  const deleteOpened = deleteQuestion.asking;
  const changes = useSaving<ListedView[]>({
    queryKey: query.queryKey,
    removed:
      "Someone else has removed this view. The views have been refreshed.",
    blocked: blocked || opened || deleteOpened,
  });

  // What acting on a view does now, as the page's handlers and the views' state change.
  const handlers: Handlers = {
    onApply: (shown, id) => {
      onApply(shown, id, false, dayOf(listed, id));
    },
    onSave: (shown, parts) => {
      setNaming({ view: shown, parts, day: time?.shown() });
      setOpened(true);
    },
    onRename: (view) => {
      setNaming({ renaming: view });
      setOpened(true);
    },
    onUpdate: (view, shown) => {
      // The day on screen, which on a month grid can be a month the address hasn't caught up with.
      const definition = onDay(
        shown,
        time === undefined ? undefined : keptAs(time.shown(), time.today),
      );
      changes.save({
        next: (data) => withView(data, { ...view, definition }),
        save: async () =>
          (await updateView(table, view.id, { definition })).changeSetId,
        failure: `Fathom could not update ${view.name}.`,
        onSaved: changes.undoable,
      });
    },
    onDelete: (view) => {
      changes.save({
        next: (data) => data.filter((other) => other.id !== view.id),
        save: () => deleteView(table, view.id),
        failure: `Fathom could not delete ${view.name}.`,
        onSaved: (changeSetId, before) => {
          changes.done(`Deleted the ${view.name} view.`, changeSetId, before);
        },
      });
    },
    onDeleteUnusable: (view) => {
      deleteQuestion.ask(
        {
          title: `Delete the ${view.name} view?`,
          detail: noUndo,
          action: "Delete",
        },
        () => {
          deleteUnusable(view);
        },
      );
    },
    onScope: (view, scope) => {
      changes.save({
        next: (data) => withView(data, { ...view, scope }),
        save: async () =>
          (await updateView(table, view.id, { scope })).changeSetId,
        failure: `Fathom could not change ${view.name}.`,
        onSaved: (changeSetId, before) => {
          changes.done(
            `${viewScopes[view.scope].changedVerb} the ${view.name} view.`,
            changeSetId,
            before,
          );
        },
      });
    },
  };
  const kept = keptTimeOf(table);
  const keptOn = useCallback(
    ({ definition: { day } }: SavedView) =>
      day === undefined || kept === undefined
        ? undefined
        : keptWords(kept, day),
    [kept],
  );
  const today = time?.today;
  const timeChanged = useCallback(
    (current: SavedView | undefined) =>
      today !== undefined &&
      keptAs(current?.definition.day, today) !== shownDay,
    [today, shownDay],
  );
  const onApplyNow = useSteady(handlers.onApply);
  const onSaveNow = useSteady(handlers.onSave);
  const onRenameNow = useSteady(handlers.onRename);
  const onUpdateNow = useSteady(handlers.onUpdate);
  const onDeleteNow = useSteady(handlers.onDelete);
  const onDeleteUnusableNow = useSteady(handlers.onDeleteUnusable);
  const onScopeNow = useSteady(handlers.onScope);
  // The same while the views and the one applied are, so the table needn't be drawn again.
  const keepsTime = time !== undefined;
  const saved = useMemo(
    (): SavedViews => ({
      views: listed.filter(isUsable),
      unusable: listed.filter(isUnusable),
      applied,
      keptOn,
      keepsTime,
      timeChanged,
      onApply: onApplyNow,
      onSave: onSaveNow,
      onRename: onRenameNow,
      onUpdate: onUpdateNow,
      onDelete: onDeleteNow,
      onDeleteUnusable: onDeleteUnusableNow,
      onScope: onScopeNow,
    }),
    [
      listed,
      applied,
      keptOn,
      keepsTime,
      timeChanged,
      onApplyNow,
      onSaveNow,
      onRenameNow,
      onUpdateNow,
      onDeleteNow,
      onDeleteUnusableNow,
      onScopeNow,
    ],
  );

  // The dialog saved the view itself, so the page shows it at once. A new view is then the one
  // applied. Renaming a view that can't be used can't be undone, nor anything before it.
  const named = ({ view, changeSetId }: SavedViewResult) => {
    setOpened(false);
    changes.shown(
      (data) => withView(data, view),
      changeSetId,
      (_saved, before) => {
        changes.undoable(isUsable(view) ? changeSetId : null, before);
      },
    );
    if (naming !== undefined && "view" in naming && isUsable(view)) {
      onApply(naming.view, view.id, true, view.definition.day ?? time?.asked);
    }
  };

  const deleteUnusable = (view: UnusableView) => {
    changes.save({
      next: (data) => data.filter((other) => other.id !== view.id),
      save: () => deleteView(table, view.id),
      failure: `Fathom could not delete ${view.name}.`,
      onSaved: (_changeSetId, before) => {
        changes.undoable(null, before);
        notifySuccess(`Deleted the ${view.name} view.`);
      },
    });
  };

  const dialogs = (
    <>
      <Modal
        opened={opened}
        onClose={() => {
          setOpened(false);
        }}
        closeOnEscape={!busy}
        closeOnClickOutside={!busy}
        withCloseButton={!busy}
        title={
          naming !== undefined && "renaming" in naming
            ? "Rename view"
            : "Save view"
        }
      >
        {naming && (
          <ViewDialog
            {...("renaming" in naming
              ? { view: nameable(naming.renaming) }
              : {
                  canSaveShared: canShare,
                  saves: naming.parts,
                  keeps:
                    time === undefined || naming.day === undefined
                      ? undefined
                      : {
                          time: time.kept,
                          part: {
                            name: keptPartNames[time.kept],
                            value: keptWords(time.kept, naming.day),
                          },
                        },
                })}
            views={listed.map(nameable)}
            save={(name, scope, keepsTime) =>
              "renaming" in naming
                ? updateView(table, naming.renaming.id, { name })
                : createView(table, {
                    name,
                    scope,
                    definition: onDay(
                      naming.view,
                      keepsTime ? naming.day : undefined,
                    ),
                  })
            }
            onSaved={named}
            onCancel={() => {
              setOpened(false);
            }}
            onBusy={setBusy}
          />
        )}
      </Modal>
      {deleteQuestion.dialog}
    </>
  );

  return { saved, dialogs, opened: opened || deleteOpened };
}
