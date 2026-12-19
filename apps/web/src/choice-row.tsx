// SPDX-License-Identifier: Apache-2.0

// A choice's row in a list's panel: its cells, marked where drafts change them, and how the row is
// selected, edited and dragged.

import {
  Draggable,
  type DraggableProvidedDragHandleProps,
} from "@hello-pangea/dnd";
import {
  type Choice,
  type List,
  type Meaning,
  meaningName,
  type Show,
} from "@fathom/shared";
import { VisuallyHidden } from "@mantine/core";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import type { Field } from "./choice-fields.tsx";
import { rowId } from "./choice-ids.ts";
import { draftRowClass, ordinal } from "./list-drafts.tsx";
import { Grip, gripHolder } from "./move-items.tsx";
import { liftedWhileDragging } from "./moving.ts";
import { withRetiring } from "./lists.ts";
import { decimal } from "./numbers.ts";
import { listClasses } from "./page-styles.ts";
import { recordMark } from "./draft-marks.ts";
import { fromShared } from "./grid-drafts.ts";
import { DraftedItem } from "./status-mark.tsx";
import { DraftedValue } from "./drafted-value.tsx";

// A choice's meaning in words, or nothing for one the server no longer knows, which it sends
// without one.
export const meaningText = (meaning: Meaning | undefined) =>
  meaning === undefined ? "" : meaningName(meaning);

export const weightText = (weight: number | undefined) =>
  weight === undefined ? "" : decimal(weight);

// What a choice's row shows of the choice, each marked by its own dot where a draft changes it.
export const choiceRowFields = new Set(["label", "description"]);

export const choiceShape = (meanings: readonly Meaning[], weighed: boolean) => [
  listClasses.choice,
  gripHolder,
  meanings.length > 0 ? listClasses.choiceWithMeaning : "",
  weighed ? listClasses.choiceWithWeight : "",
];

// The draft a choice's value is marked with: under the user's private change, the published draft
// it stands over, where the value comes from that draft; else the choice's own.
const valueDraft = (
  original: Choice,
  published: Choice | undefined,
  field: "label" | "description",
) =>
  published !== undefined &&
  fromShared(
    {
      value: (choice: Partial<Record<typeof field, string | undefined>>) =>
        field === "label" ? choice.label : choice.description,
    },
    original,
    published,
    { ...original, ...original.draft?.live },
  )
    ? published.draft
    : original.draft;

export function ChoiceCells({
  choice,
  original,
  published,
  movedBy,
  livePlace,
  meanings,
  weighed,
  cellRole,
}: {
  choice: Choice;
  // The choice with every draft, which the marks are worked out from.
  original: Choice;
  // The choice as the published draft the user's private change stands over makes it, if it does.
  published?: Choice | undefined;
  // The draft of the list's order that moves the choice, if one does.
  movedBy: List["orderDraft"];
  // The choice's place in the live order, when the order shown moves it.
  livePlace: number | undefined;
  meanings: readonly Meaning[];
  weighed: boolean;
  // None in a row assistive technology doesn't hear.
  cellRole: "gridcell" | "cell" | undefined;
}) {
  return (
    <>
      <span
        className={listClasses.choiceName}
        role={cellRole}
        data-field="label"
      >
        <DraftedItem
          // The choice's own draft where it changes what the row doesn't show; otherwise a
          // new order moving it, marked as the order's draft, whose state and reason it is.
          draft={
            original.draft !== undefined &&
            recordMark(original.draft, choiceRowFields) !== undefined
              ? withRetiring({ ...original, draft: original.draft })
              : movedBy
                ? { ...movedBy, moved: true }
                : undefined
          }
          slot
        >
          <DraftedValue
            draft={valueDraft(original, published, "label")}
            fields={["label"]}
            named="Name"
          >
            {choice.label}
          </DraftedValue>
        </DraftedItem>
        {livePlace !== undefined && (
          <VisuallyHidden>, live place {ordinal(livePlace)}</VisuallyHidden>
        )}
      </span>
      <span
        className={listClasses.choiceDescription}
        role={cellRole}
        data-field="description"
        data-hangs-dot
      >
        <DraftedValue
          draft={valueDraft(original, published, "description")}
          fields={["description"]}
          named="Description"
          emptied={choice.description === ""}
        >
          {choice.description}
        </DraftedValue>
      </span>
      {meanings.length > 0 && (
        <span
          className={listClasses.choiceMeaning}
          role={cellRole}
          data-field="meaning"
        >
          {meaningText(choice.meaning)}
        </span>
      )}
      {weighed && (
        <span
          className={listClasses.choiceWeight}
          role={cellRole}
          data-field="weight"
        >
          {weightText(choice.weight)}
        </span>
      )}
    </>
  );
}

export function ChoiceRow({
  choice,
  index,
  shape,
  canEdit,
  selected,
  editing,
  tabStop,
  draggable,
  amongRetired,
  moved,
  orderDraft,
  show,
  onKeyDown,
  onSelect,
  onStartEdit,
  onLeave,
  children,
}: {
  choice: Choice;
  index: number;
  shape: readonly (string | undefined)[];
  canEdit: boolean;
  selected: boolean;
  editing: boolean;
  tabStop: boolean;
  draggable: boolean;
  // Whether the choice shows among the retired, outside the choices that can be dragged.
  amongRetired: boolean;
  // Whether the order shown moves the choice from its live place.
  moved: boolean;
  // The list's order draft, whose state and privacy a moved choice's row is marked with.
  orderDraft: List["orderDraft"];
  show: Show;
  onKeyDown: (event: KeyboardEvent) => void;
  onSelect: () => void;
  onStartEdit: (field: Field) => void;
  onLeave: (event: FocusEvent) => void;
  children: ReactNode;
}) {
  const content = (handle?: DraggableProvidedDragHandleProps | null) => (
    <>
      {draggable && <Grip handle={handle} className={listClasses.grip} />}
      {children}
    </>
  );
  const movedBy =
    moved && orderDraft !== undefined
      ? { ...orderDraft, action: "changed" as const }
      : undefined;
  const rowProps = {
    id: rowId(choice),
    role: "row",
    "aria-selected": canEdit ? selected : undefined,
    className: [
      ...shape,
      choice.retired ? listClasses.choiceRetired : "",
      selected || editing ? listClasses.selectedRow : "",
      draftRowClass(choice.draft ?? movedBy, show, [movedBy]),
    ].join(" "),
    ...(canEdit
      ? {
          tabIndex: tabStop ? 0 : -1,
          onKeyDown,
          onFocus: onSelect,
          onClick: (event: { target: EventTarget }) => {
            if (editing) return;
            const { target } = event;
            if (!(target instanceof Element) || target.closest("button")) {
              return;
            }
            const field = target
              .closest("[data-field]")
              ?.getAttribute("data-field");
            onStartEdit(
              field === "description" ||
                field === "meaning" ||
                field === "weight"
                ? field
                : "label",
            );
          },
          onBlur: (event: FocusEvent) => {
            if (editing) onLeave(event);
          },
        }
      : {}),
  };
  // Only rows inside the DragDropContext may be Draggables; beside live, a choice drafted to be
  // restored is still shown among the retired.
  if (amongRetired) {
    return <div {...rowProps}>{content()}</div>;
  }
  return (
    <Draggable
      draggableId={choice.id}
      index={index}
      isDragDisabled={!draggable}
    >
      {(provided, snapshot) => (
        <div
          {...rowProps}
          ref={provided.innerRef}
          {...provided.draggableProps}
          className={liftedWhileDragging(
            rowProps.className,
            snapshot.isDragging,
            listClasses.choiceLifted,
          )}
        >
          {content(provided.dragHandleProps)}
        </div>
      )}
    </Draggable>
  );
}
