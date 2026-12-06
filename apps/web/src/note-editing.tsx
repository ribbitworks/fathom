// SPDX-License-Identifier: Apache-2.0

// A record's note, opened in a panel of its own under its details or form, or a file's preview in
// its place, kept open in the page's address. The page holds this, since it draws both panels.

import { useIsMutating } from "@tanstack/react-query";
import { type ReactNode, useContext, useEffect, useState } from "react";
import { noteQuestion, type useDiscardQuestion } from "./discard-question.tsx";
import { cellKinds, type EditorProps } from "./cell-kinds.tsx";
import {
  type FileOpening,
  FilePreview,
  previewId,
  previewTitleId,
} from "./file-preview.tsx";
import { focusSoon } from "./focus.ts";
import {
  noteLeftBehind,
  type OpenNoteAddress,
  OpenNoteContext,
  openFileValue,
  openNoteValue,
} from "./note-address.ts";
import {
  changeId,
  checked,
  editorId,
  type RecordEditingContext,
  type SaveChange,
  scopeOf,
  type ValueScope,
} from "./record-editing.tsx";
import type { Column, GridRecord } from "./record-table.ts";
import type { SidePanel } from "./side-panel.tsx";
import type { CellValue } from "./table-view.ts";

export type NoteContext<Rec extends GridRecord, Change> = RecordEditingContext<
  Rec,
  Change
> & { name: string };

// What is open beside the details, for the record it was opened for. A note of a record being added
// isn't kept in the address, since its form isn't; any other is, once the address has caught up
// with its opening.
interface Beside {
  recordId: string;
  address: string | undefined;
  inAddress: boolean;
}

// A note being written, for the column it was opened for. Finishing it saves the value given, or
// says why it will not do.
interface Writing extends Beside {
  kind: "note";
  name: string;
  column: EditorProps["column"];
  Editor: (props: EditorProps) => ReactNode;
  value: CellValue;
  readOnly: boolean;
  finish: (edited: CellValue) => string | undefined;
  // Whose values the note's row belongs to, for its button to take focus back.
  scope: ValueScope;
}

// A file's preview, read only, so never asked about before it closes.
type Previewing = Beside & FileOpening & { kind: "file" };

type Opening<Rec extends GridRecord, Change> = NoteContext<Rec, Change> & {
  save: SaveChange<Rec, Change> | undefined;
};

// Where focus goes back to as what is open closes, while its record is still shown: a note's button,
// or a file's name.
const openedFrom = (open: Writing | Previewing) =>
  open.kind === "note" ? changeId(open.column, open.scope) : open.nameId;

export function useNoteEditing(detailsTitleId: string) {
  const given = useContext(OpenNoteContext);
  const [ownAddress, setOwnAddress] = useState<string>();
  const address: OpenNoteAddress = given ?? {
    note: ownAddress,
    onNote: setOwnAddress,
  };
  const [beside, setBeside] = useState<Writing | Previewing>();
  // Whether a change is still saving, such as an Undo shown before the server answers, which may
  // yet be refused and shown undone again.
  const saving = useIsMutating() > 0;
  // Whether the note open differs from the one it opened with, so it is kept when another of the
  // record's notes is chosen, and showing another record asks first.
  const [changing, setChanging] = useState(false);
  // Why the note last saved was refused, if it was.
  const [refused, setRefused] = useState<string>();
  // The address of a note just closed or given up, which opens nothing until the address moves on.
  const [givenUp, setGivenUp] = useState<string>();
  if (givenUp !== undefined && givenUp !== address.note) setGivenUp(undefined);
  // An address naming a note no longer shown, taken out once the page is drawn.
  const [leftBehind, setLeftBehind] = useState<string>();
  if (leftBehind !== undefined && leftBehind !== address.note) {
    setLeftBehind(undefined);
  }
  const leave = (kept: string | undefined) => {
    if (kept !== undefined && kept === address.note && kept !== leftBehind) {
      setLeftBehind(kept);
    }
  };
  const { onNote } = address;
  useEffect(() => {
    if (leftBehind !== undefined) onNote(undefined, true);
  }, [leftBehind, onNote]);

  // Who may write is decided here, as the note opens, and holds while it stays open.
  const open = <Rec extends GridRecord, Change>(
    context: Opening<Rec, Change>,
    column: Column<Rec, Change>,
    readOnly: boolean,
    kept: string | undefined,
  ) => {
    setBeside({
      kind: "note",
      scope: scopeOf(context),
      recordId: context.id,
      name: context.name,
      column,
      // A kind written in the side panel has an editor.
      Editor: cellKinds[column.kind].Editor as Writing["Editor"],
      value: context.values[column.key] as CellValue,
      readOnly: readOnly || context.save === undefined,
      finish: (edited) => {
        const made = checked(context, column, edited);
        if (made !== undefined && "problem" in made) return made.problem;
        if (made !== undefined) context.save?.(made.change, column, edited);
        return undefined;
      },
      address: kept,
      inAddress: kept === undefined || kept === address.note,
    });
    setRefused(undefined);
    // A note with something in it opens as it reads, with its editor hidden, its title then taking
    // focus; a read-only note's panel is titled by the editor's own ID, as an empty note's editor is.
    focusSoon(
      readOnly || context.values[column.key] === ""
        ? editorId(column)
        : `${editorId(column)}-title`,
    );
  };

  // The note the address asks to open, while none is open and it wasn't just given up.
  const asking =
    beside === undefined && address.note !== givenUp ? address.note : undefined;

  // Whether a note being changed is open, which then keeps focus.
  const keepsChanged = () => {
    if (beside?.kind !== "note" || !changing) return false;
    focusSoon(`${editorId(beside.column)}-title`);
    return true;
  };

  // Opens a record's note, unless another being changed is open.
  const start = <Rec extends GridRecord, Change>(
    context: Opening<Rec, Change>,
    column: Column<Rec, Change>,
    readOnly = false,
  ) => {
    if (keepsChanged()) return;
    const kept =
      context.adding === true
        ? undefined
        : openNoteValue(context.id, column.key);
    open(context, column, readOnly, kept);
    if (kept !== undefined && kept !== address.note) {
      address.onNote(kept, false);
    }
  };

  // Opens the note the address asks for, as its record's details are drawn, without adding to Back's
  // history. Called only for a row whose `askedBy` is set, so the record and column are the ones
  // `asking` names.
  const reopen = <Rec extends GridRecord, Change>(
    context: Opening<Rec, Change>,
    column: Column<Rec, Change>,
    readOnly: boolean,
  ) => {
    open(context, column, readOnly, asking);
  };

  // Opens a file's preview, unless a note being changed is open, adding it to Back's history unless
  // the address already keeps it, as when it asks for it.
  const preview = (opening: FileOpening) => {
    if (keepsChanged()) return;
    const kept = openFileValue(opening.recordId, opening.file.id);
    setBeside({
      ...opening,
      kind: "file",
      address: kept,
      inAddress: kept === address.note,
    });
    setRefused(undefined);
    focusSoon(previewTitleId);
    if (kept !== address.note) address.onNote(kept, false);
  };

  // Whether what is open is the one shown: a note being changed always is; otherwise the record must
  // be shown and the address keep it open, once it has caught up with its opening.
  const stillOpen = (
    { recordId, address: kept, inAddress }: Beside,
    shown: string | undefined,
  ) =>
    changing ||
    (shown === recordId &&
      (kept === undefined || !inAddress || address.note === kept));

  // The panel of the note open, while there is one, given Fathom's own ID for the record shown, if
  // any. Showing another record, or none, closes it, unless it has been changed, which the page asks
  // about first, so it stays only when the address moved on its own, as by Back.
  const note = (shown: string | undefined): SidePanel | undefined => {
    if (noteLeftBehind(address.note, shown) && !changing) leave(address.note);
    if (beside === undefined) return undefined;
    if (!stillOpen(beside, shown)) {
      leave(beside.address);
      setBeside(undefined);
      return undefined;
    }
    if (!beside.inAddress && beside.address === address.note) {
      setBeside({ ...beside, inAddress: true });
    }
    const stillShown = shown === beside.recordId;
    const close = () => {
      forget();
      if (beside.address !== undefined && beside.address === address.note) {
        address.onNote(undefined, false);
      }
      focusAfterBeside(stillShown, openedFrom(beside), detailsTitleId);
    };
    if (beside.kind === "file") {
      return {
        key: previewId,
        id: previewId,
        name: beside.file.name,
        node: (
          <FilePreview
            key={beside.file.id}
            holder={beside.holder}
            columnKey={beside.columnKey}
            file={beside.file}
            onClose={close}
          />
        ),
      };
    }
    const { name, column, Editor, value, readOnly, finish } = beside;
    const id = editorId(column);
    return {
      key: "record-note",
      id: `${id}-panel`,
      name: column.label,
      node: (
        <Editor
          id={id}
          // Named for the record too, in case the address moves on while it is changed.
          column={{ ...column, label: `${column.label} for ${name}` }}
          value={value}
          typed=""
          invalid={refused !== undefined}
          problem={refused}
          readOnly={readOnly}
          onChanged={setChanging}
          onDone={(edited) => {
            const problem = finish(edited);
            if (problem !== undefined) {
              setRefused(problem);
              return;
            }
            close();
          }}
          onCancel={close}
        />
      ),
    };
  };

  function forget() {
    setGivenUp(beside?.address);
    setBeside(undefined);
    setChanging(false);
    setRefused(undefined);
  }

  // Gives up what is open, as before showing something else, or once a preview's file has gone,
  // taking it out of the address while the address names it.
  const discard = () => {
    leave(beside?.address);
    forget();
  };

  return {
    start,
    reopen,
    preview,
    // The file whose preview is open, if one is.
    previewing:
      beside?.kind === "file"
        ? {
            recordId: beside.recordId,
            columnKey: beside.columnKey,
            fileId: beside.file.id,
          }
        : undefined,
    asking,
    saving,
    note,
    changing: beside !== undefined && changing,
    // The record whose note is being changed, if any.
    changingFor: changing ? beside?.recordId : undefined,
    discard,
  };
}

export type NoteEditing = ReturnType<typeof useNoteEditing>;

// What a panel needs to open its record's notes, and its files' previews.
export type NoteOpening = Pick<
  NoteEditing,
  | "start"
  | "reopen"
  | "preview"
  | "previewing"
  | "discard"
  | "asking"
  | "saving"
>;

// Goes on once any note being changed has been given up, asking first.
export function afterNote(
  notes: Pick<NoteEditing, "changing" | "discard">,
  ask: ReturnType<typeof useDiscardQuestion>["ask"],
  go: () => void,
  kept?: () => void,
) {
  ask(
    notes.changing ? noteQuestion : undefined,
    () => {
      notes.discard();
      go();
    },
    kept,
  );
}

// A form the page may close to go on, such as a New form stacked under a record's details.
export interface LeftForm {
  saving: boolean;
  // What to ask before giving up what it holds, if anything is entered.
  question: { title: string; keep: string } | undefined;
  close: () => void;
}

// Puts focus back, as a panel opened beside a record's details closes, on what opened it, or, with
// another record shown, on the details' title.
export const focusAfterBeside = (
  stillShown: boolean,
  openerId: string,
  detailsTitleId: string,
) => {
  focusSoon(stillShown ? openerId : detailsTitleId);
};

// Goes on once the page's forms and any note being changed have been given up, asking first about
// the first holding something; nothing goes on while a form is saving.
export function leavingForms(
  forms: readonly LeftForm[],
  notes: Pick<NoteEditing, "changing" | "discard">,
  ask: ReturnType<typeof useDiscardQuestion>["ask"],
  go: () => void,
) {
  if (forms.some(({ saving }) => saving)) return;
  ask(
    forms.find(({ question }) => question !== undefined)?.question ??
      (notes.changing ? noteQuestion : undefined),
    () => {
      notes.discard();
      for (const form of forms) form.close();
      go();
    },
  );
}
