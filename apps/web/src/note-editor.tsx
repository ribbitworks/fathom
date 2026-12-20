// SPDX-License-Identifier: Apache-2.0

// Notes in the browser: a side panel that shows a note, and edits it with a toolbar or as Markdown
// for those who may change it.

import { notePlainText, noteProblem } from "@fathom/shared";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useEffect, useEffectEvent, useState } from "react";
import { noteQuestion, useDiscardQuestion } from "./discard-question.tsx";
import { focusSoon } from "./focus.ts";
import { NoteView } from "./note-view.tsx";
import { noteWriting, useNoteWriter } from "./note-writer.tsx";
import { SidePanelFrame, useNarrow } from "./side-panel.tsx";
import { useSteady } from "./steady.ts";

// Shows a note as it reads, and edits it in the editor or as Markdown, which people switch between
// freely, saving it cleaned to what notes allow.
function NoteEditorPanel({
  id,
  title,
  note,
  refused,
  narrow,
  writes,
  onWriting,
  onChanged,
  onSave,
  onCancel,
}: {
  id: string;
  title: string;
  note: string;
  refused: string | undefined;
  narrow: boolean;
  writes: boolean;
  onWriting: ((writing: boolean) => void) | undefined;
  onChanged: ((changed: boolean) => void) | undefined;
  onSave: (note: string) => void;
  onCancel: () => void;
}) {
  const [problem, setProblem] = useState<string>();
  const {
    writer,
    current,
    droppedLink,
    clear,
    changed,
    changedNow,
    reading,
    write,
  } = useNoteWriter({ id, note, setup: noteWriting, onRefused: setProblem });
  const startWriting = useEffectEvent(write);
  useEffect(() => {
    if (writes) startWriting();
  }, [writes]);
  // Reading the note as it was, Esc closes the panel, and the table may be used meanwhile; otherwise
  // the table waits for Save, Cancel or the close button.
  useEffect(() => {
    onWriting?.(!reading);
  }, [reading, onWriting]);
  useEffect(() => {
    onChanged?.(changed);
  }, [changed, onChanged]);
  // A panel closed by its page, rather than by its buttons, leaves nothing being written.
  useEffect(
    () => () => {
      onWriting?.(false);
    },
    [onWriting],
  );
  const question = useDiscardQuestion();
  // The rows may move while the question is open, so it closes the note as the page has it then.
  const cancel = useSteady(onCancel);
  const leave = () => {
    question.ask(changedNow() ? noteQuestion : undefined, cancel);
  };
  return (
    <SidePanelFrame
      id={`${id}-panel`}
      titleId={noteTitleId(id)}
      title={title}
      narrow={narrow}
      // Closing a note being changed asks first; Esc, pressed easily by mistake, does nothing.
      close={{ label: "Close note", onClose: leave, byEscape: reading }}
      {...(reading
        ? {}
        : {
            foot: (
              <Stack gap="xs">
                {(problem ?? refused) !== undefined && (
                  <Text fz="sm" c="red" role="alert">
                    {problem ?? refused}
                  </Text>
                )}
                <Group justify="space-between" gap="xs">
                  <Button
                    variant="default"
                    onClick={() => {
                      clear();
                      setProblem(undefined);
                    }}
                  >
                    Clear
                  </Button>
                  <Group gap="xs">
                    <Button variant="default" onClick={leave}>
                      Cancel
                    </Button>
                    <Button
                      onClick={() => {
                        const kept = current();
                        const found = droppedLink() ?? noteProblem(kept);
                        setProblem(found);
                        if (found === undefined) onSave(kept);
                      }}
                    >
                      Save
                    </Button>
                  </Group>
                </Group>
              </Stack>
            ),
          })}
    >
      {question.dialog}
      {writer}
    </SidePanelFrame>
  );
}

// The title of a note's panel that may be changed, named after its editor.
export const noteTitleId = (id: string) => `${id}-title`;

// Puts focus in a note's panel once drawn: in its editor, or, where the note opens as it reads with
// its editor hidden, on its title. A note only shown is titled by the editor's own ID.
export const focusNoteSoon = (id: string) => {
  focusSoon(id, noteTitleId(id));
};

// A note in the side panel beside the page: edited by those who may change it, and otherwise shown,
// closed by its close button or Esc.
export function NotePanel({
  id,
  title,
  note,
  refused,
  canEdit,
  writes = false,
  onWriting,
  onChanged,
  onSave,
  onClose,
}: {
  // Where focus goes as the panel opens: the editor, or the title of a note only shown.
  id: string;
  title: string;
  note: string;
  // Why the note last saved was refused, if it was.
  refused?: string | undefined;
  canEdit: boolean;
  // Whether the editor is asked for, for a note that opens as it reads.
  writes?: boolean | undefined;
  // Whether the note is being changed, rather than only read.
  onWriting?: ((writing: boolean) => void) | undefined;
  // Whether the note now differs from the one it opened with.
  onChanged?: ((changed: boolean) => void) | undefined;
  onSave: (note: string) => void;
  onClose: () => void;
}) {
  const narrow = useNarrow();
  if (canEdit) {
    return (
      <NoteEditorPanel
        id={id}
        title={title}
        note={note}
        refused={refused}
        narrow={narrow}
        writes={writes}
        onWriting={onWriting}
        onChanged={onChanged}
        onSave={onSave}
        onCancel={onClose}
      />
    );
  }
  return (
    <SidePanelFrame
      id={`${id}-panel`}
      titleId={id}
      title={title}
      narrow={narrow}
      close={{ label: "Close note", onClose }}
    >
      {note === "" ? (
        <Text fz="sm" c="dimmed">
          No note yet.
        </Text>
      ) : (
        <NoteView note={note} />
      )}
    </SidePanelFrame>
  );
}

// How many characters a note's preview holds, so a long note never fills a tooltip or what a screen
// reader says of its cell.
const previewLength = 200;

// A note's words on one line, cut short at the preview's length.
export function notePreview(note: string): string {
  const words = notePlainText(note, true).replaceAll("\n", " ");
  return words.length > previewLength
    ? `${words.slice(0, previewLength - 1)}…`
    : words;
}

// How many characters wide a note's column is, until its width is set.
export const noteCellChars = 15;

// A note's words on one line, as a cell previews it, cut short at the cell's width as any value is,
// so a draft's dot stays on its line.
export function NoteCell({ note }: { note: string }) {
  const words = notePreview(note);
  return words === "" ? null : <span title={words}>{words}</span>;
}
