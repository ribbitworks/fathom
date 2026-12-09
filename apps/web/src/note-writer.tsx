// SPDX-License-Identifier: Apache-2.0

// Writing a note or a message: the note as it reads, the editor with its toolbar, and the Markdown,
// which people switch between freely. Each place that writes one sets its toolbar, its views, its
// height and its keys, and keeps its own buttons.

import {
  cleanNote,
  type Link,
  type NoteColour,
  noteColours,
  shownLinkText,
  toggleCheckbox,
} from "@fathom/shared";
import {
  Menu,
  Popover,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { RichTextEditor } from "@mantine/tiptap";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { type Editor, useEditor, useEditorState } from "@tiptap/react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react";
import { Icon } from "./icons.tsx";
import { useLinkForm } from "./link-field.tsx";
import { Swatch } from "./colour-swatch.tsx";
import { colourWords } from "./colours.ts";
import { composingWord } from "./composing.ts";
import { type Account, mentionExtension } from "./mention-picker.tsx";
import { mentionableQuery, type Subject } from "./discussions.ts";
import { NoteView } from "./note-view.tsx";
import { recordKeysExtension } from "./record-picker.tsx";
import { recordsToLinkQuery } from "./record-names.ts";
import { fathomOrigin } from "./record-links.ts";
import { docToNote, noteToDoc } from "./note-markdown.ts";
import classes from "./note-editor.module.css";
import { colourText, noteExtensions } from "./note-format.ts";

function ColourControl({ editor }: { editor: Editor }) {
  const choose = (colour: NoteColour | null) => {
    const chain = editor.chain().focus();
    (colour === null
      ? chain.unsetMark("colour")
      : chain.setMark("colour", { colour })
    ).run();
  };
  return (
    <Menu position="bottom-start" withinPortal>
      <Menu.Target>
        <RichTextEditor.Control aria-label="Colour" title="Colour">
          <Swatch colour="gray" alone />
        </RichTextEditor.Control>
      </Menu.Target>
      <Menu.Dropdown>
        {noteColours.map((colour) => (
          <Menu.Item
            key={colour}
            leftSection={
              <Swatch colour={colour} shown={colourText(colour)} alone />
            }
            onClick={() => {
              choose(colour);
            }}
          >
            {colourWords(colour)}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Item
          onClick={() => {
            choose(null);
          }}
        >
          No colour
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

// The form for a link in the note, as a web link cell has.
function NoteLinkForm({
  id,
  initial,
  onDone,
  onCancel,
}: {
  id: string;
  initial: Link;
  onDone: (link: Link | null) => void;
  onCancel: () => void;
}) {
  const { form } = useLinkForm({
    id,
    name: "Link",
    initial,
    typed: undefined,
    place: "note",
    onDone,
    onCancel,
  });
  return form;
}

// What marks where one paragraph or list item ends and the next starts in the words chosen: the
// paragraph separator, which typing never gives.
const blockBreak = " ";

// Adds a link, or changes or removes the one at the cursor: its address and the text to show, which
// shows the address when left empty. Text chosen and left as it was keeps its formatting; text
// across paragraphs or list items cannot be linked as one. Clicking away leaves the note as it was.
function LinkControl({ id, editor }: { id: string; editor: Editor }) {
  // The link as the form starts, and the words chosen as it opened.
  const [editing, setEditing] = useState<{ link: Link; chosen: string }>();
  const { active, across } = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      active: current.isActive("link"),
      across: current.state.doc
        .textBetween(
          current.state.selection.from,
          current.state.selection.to,
          blockBreak,
        )
        .includes(blockBreak),
    }),
  });
  const open = () => {
    editor.chain().extendMarkRange("link").run();
    const { from, to } = editor.state.selection;
    const address =
      (editor.getAttributes("link").href as string | undefined) ?? "";
    const chosen = editor.state.doc.textBetween(from, to);
    setEditing({
      link: {
        address,
        text:
          address !== "" && shownLinkText(address, chosen) !== chosen
            ? ""
            : chosen,
      },
      chosen,
    });
  };
  const done = (link: Link | null, chosen: string) => {
    setEditing(undefined);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (link === null) chain.unsetLink();
    else if (chosen !== "" && link.text === chosen.trim()) {
      chain.setLink({ href: link.address });
    } else {
      chain.insertContent({
        type: "text",
        text: link.text || link.address,
        marks: [{ type: "link", attrs: { href: link.address } }],
      });
    }
    chain.run();
  };
  return (
    <Popover
      opened={editing !== undefined}
      onDismiss={() => {
        setEditing(undefined);
      }}
      // The form's own Esc cancels, so an Esc that belongs to a word being composed is left alone.
      closeOnEscape={false}
      trapFocus
      position="bottom-start"
      width={360}
      withinPortal
    >
      <Popover.Target>
        <RichTextEditor.Control
          aria-label="Link"
          title="Link"
          active={active}
          disabled={across}
          onClick={open}
        >
          <Icon name="link" />
        </RichTextEditor.Control>
      </Popover.Target>
      <Popover.Dropdown>
        {editing !== undefined && (
          <NoteLinkForm
            id={`${id}-link`}
            initial={editing.link}
            onDone={(link) => {
              done(link, editing.chosen);
            }}
            onCancel={() => {
              setEditing(undefined);
              editor.commands.focus();
            }}
          />
        )}
      </Popover.Dropdown>
    </Popover>
  );
}

// A note, or a message, which is written in a discussion, offers its readers to mention with @ and
// keeps its mentions. Both link records with #.
export type WritingSetup = {
  headingsAndColour: boolean;
  reads: boolean;
  // Whether it fills the room it's given and scrolls in it, rather than growing with what's written.
  fills: boolean;
} & (
  | { name: "Note"; discussion?: undefined; mentionable?: undefined }
  | {
      name: "Message";
      discussion: Subject;
      // The accounts that may be mentioned, as kept for the discussion.
      mentionable: () => Promise<readonly Account[]>;
    }
);

export const noteWriting: WritingSetup = {
  name: "Note",
  headingsAndColour: true,
  reads: true,
  fills: false,
};

export const messageWriting = (
  discussion: Subject,
  queryClient: QueryClient,
): WritingSetup => ({
  name: "Message",
  discussion,
  mentionable: async () =>
    queryClient.query({ ...mentionableQuery(discussion), staleTime: "static" }),
  headingsAndColour: false,
  reads: false,
  fills: true,
});

// How many lines a note's Markdown shows at first, as many as its editor.
const noteRows = 10;

type View = "note" | "editor" | "markdown";

// The editor's own attributes, named for the place writing, and marked while what is written is
// refused.
const editorAttributes = (id: string, name: string, refused: boolean) => ({
  id,
  "aria-label": name,
  role: "textbox",
  ...(refused ? { "aria-invalid": "true" } : {}),
});

const allViews: { value: View; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "editor", label: "Editor" },
  { value: "markdown", label: "Markdown" },
];

// The keys a place may answer: Cmd or Ctrl+Enter to save or post, which the editor would otherwise
// take as a line break, and Esc with nothing typed to close. Esc with words typed is let through, so
// the place keeps its own Esc off while writing, as the note panel does.
export interface WritingKeys {
  onSubmit?: (() => void) | undefined;
  onEmptyEscape?: (() => void) | undefined;
}

// Writes a note or a message, given as Markdown, in the views its setup offers, and gives back what
// is written, cleaned to what notes allow, with the views to show.
export function useNoteWriter({
  id,
  note,
  setup,
  onSubmit,
  onEmptyEscape,
  refused = false,
}: {
  // Where focus goes in the editor.
  id: string;
  note: string;
  setup: WritingSetup;
  // Whether what is written was refused, outlining it in red.
  refused?: boolean;
} & WritingKeys) {
  const { discussion } = setup;
  const noun = discussion === undefined ? "note" : "message";
  const clean = useCallback(
    (markdown: string) => cleanNote(markdown, noun),
    [noun],
  );
  const queryClient = useQueryClient();
  // A writer's discussion stays the same while it is open.
  const [extensions] = useState(() => [
    ...noteExtensions,
    recordKeysExtension(fathomOrigin(), async () =>
      queryClient.query(recordsToLinkQuery),
    ),
    ...(setup.discussion === undefined
      ? []
      : [mentionExtension(setup.discussion, setup.mentionable)]),
  ]);
  // A note opens as it reads, with its links to follow, and an empty one ready to write.
  const [view, setView] = useState<View>(
    setup.reads && note !== "" ? "note" : "editor",
  );
  const [markdown, setMarkdown] = useState(note);
  // The note as it was, written as the editor writes it, however the server was given it.
  const [original] = useState(() => clean(note));
  // Whether the editor holds a note different from the one opened, kept as it is typed, which does
  // not draw the page again.
  const [edited, setEdited] = useState(false);
  const editor = useEditor({
    extensions,
    content: noteToDoc(note),
    immediatelyRender: true,
    editorProps: { attributes: editorAttributes(id, setup.name, refused) },
    shouldRerenderOnTransaction: false,
  });
  useEffect(() => {
    editor.setOptions({
      editorProps: { attributes: editorAttributes(id, setup.name, refused) },
    });
  }, [editor, id, setup.name, refused]);
  const current = (): string =>
    clean(view === "editor" ? docToNote(editor.getJSON()) : markdown);
  // The note as it reads and the Markdown view both show the Markdown kept here.
  const switchTo = (next: View) => {
    const kept = current();
    if (next === "editor") {
      editor.commands.setContent(noteToDoc(kept));
      setEdited(kept !== original);
    } else setMarkdown(kept);
    setView(next);
  };
  useEffect(() => {
    const update = () => {
      setEdited(clean(docToNote(editor.getJSON())) !== original);
    };
    editor.on("update", update);
    return () => {
      editor.off("update", update);
    };
  }, [editor, original, clean]);
  const changed = view === "editor" ? edited : clean(markdown) !== original;
  const clear = () => {
    editor.commands.clearContent();
    setMarkdown("");
  };
  // Caught before the editor hears them, so Cmd or Ctrl+Enter makes no line break.
  const keys = (event: KeyboardEvent) => {
    // The link form is drawn elsewhere on the page, though its keys reach here, and answers its own.
    if (
      composingWord(event) ||
      !event.currentTarget.contains(event.target as Node)
    )
      return;
    const answer =
      event.key === "Enter" && (event.metaKey || event.ctrlKey)
        ? onSubmit
        : event.key === "Escape" && current() === ""
          ? onEmptyEscape
          : undefined;
    if (answer === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    answer();
  };
  const fillingClass = setup.fills ? classes.filling : undefined;
  const writer: ReactNode = (
    <Stack gap="sm" className={fillingClass} onKeyDownCapture={keys}>
      <SegmentedControl
        aria-label={`Show the ${setup.name.toLowerCase()} as`}
        value={view}
        onChange={(value) => {
          switchTo(value);
        }}
        data={
          setup.reads
            ? allViews
            : allViews.filter(({ value }) => value !== "note")
        }
      />
      {view === "note" && (
        <div className={classes.read}>
          {markdown === "" ? (
            <Text fz="sm" c="dimmed">
              No note yet.
            </Text>
          ) : (
            <NoteView
              note={markdown}
              mentionsOf={discussion}
              onToggle={(at) => {
                setMarkdown(toggleCheckbox(markdown, at));
              }}
            />
          )}
        </div>
      )}
      <div hidden={view !== "editor"} className={fillingClass}>
        {/* @mantine/tiptap's types load Tiptap's CommonJS declarations of the same editor. */}
        <RichTextEditor
          editor={editor as never}
          className={[
            setup.fills ? classes.filling : classes.editor,
            refused ? classes.refused : "",
          ].join(" ")}
          classNames={
            setup.fills
              ? { Typography: classes.filling, content: classes.fillingContent }
              : {}
          }
        >
          {/* Stays in sight as a long note scrolls under it. */}
          <RichTextEditor.Toolbar sticky stickyOffset={0}>
            {setup.headingsAndColour && (
              <RichTextEditor.ControlsGroup>
                <RichTextEditor.H1 />
                <RichTextEditor.H2 />
                <RichTextEditor.H3 />
              </RichTextEditor.ControlsGroup>
            )}
            <RichTextEditor.ControlsGroup>
              <RichTextEditor.Bold />
              <RichTextEditor.Italic />
              <RichTextEditor.Strikethrough />
              <RichTextEditor.Code />
              {setup.headingsAndColour && <ColourControl editor={editor} />}
            </RichTextEditor.ControlsGroup>
            <RichTextEditor.ControlsGroup>
              <RichTextEditor.BulletList />
              <RichTextEditor.OrderedList
                aria-label="Numbered list"
                title="Numbered list"
              />
              <RichTextEditor.TaskList
                aria-label="Checkbox list"
                title="Checkbox list"
              />
            </RichTextEditor.ControlsGroup>
            <RichTextEditor.ControlsGroup>
              <LinkControl id={id} editor={editor} />
              <RichTextEditor.Unlink />
            </RichTextEditor.ControlsGroup>
          </RichTextEditor.Toolbar>
          <RichTextEditor.Content />
        </RichTextEditor>
      </div>
      {view === "markdown" && (
        <Textarea
          id={`${id}-markdown`}
          aria-label="Markdown"
          {...(setup.fills
            ? {
                classNames: {
                  root: classes.filling,
                  wrapper: classes.filling,
                  input: [classes.markdown, classes.fillingContent].join(" "),
                },
              }
            : {
                autosize: true,
                minRows: noteRows,
                classNames: { input: classes.markdown },
              })}
          error={refused}
          value={markdown}
          onChange={(event) => {
            setMarkdown(event.currentTarget.value);
          }}
        />
      )}
    </Stack>
  );
  return {
    writer,
    // Where focus goes to write: the Markdown when it shows, otherwise the editor.
    focusId: view === "markdown" ? `${id}-markdown` : id,
    current,
    clear,
    changed,
    reading: view === "note" && clean(markdown) === original,
  };
}
