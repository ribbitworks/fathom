// SPDX-License-Identifier: Apache-2.0

// Tests for the shared writer as a message sets it up: its toolbar, its views and its keys. A note's
// set-up is tested through the note panel in note-editor.test.tsx.

import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  messageWriting,
  useNoteWriter,
  type WritingKeys,
} from "./note-writer.tsx";
import { composingKeys, testTheme } from "./test-support.tsx";

// The test browser lays nothing out, so the editor's measurements of where text is find nothing.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

function Message({
  note,
  keys,
  onWritten,
}: {
  note: string;
  keys: WritingKeys;
  onWritten: (written: string) => void;
}) {
  const { writer, current } = useNoteWriter({
    id: "message",
    note,
    setup: messageWriting,
    onSubmit:
      keys.onSubmit &&
      (() => {
        onWritten(current());
        keys.onSubmit?.();
      }),
    onEmptyEscape: keys.onEmptyEscape,
  });
  return writer;
}

function writing(note: string, keys: WritingKeys = {}) {
  const onWritten = vi.fn();
  render(
    <MantineProvider theme={testTheme}>
      <Message note={note} keys={keys} onWritten={onWritten} />
    </MantineProvider>,
  );
  const content = screen.getByRole("textbox", { name: "Message" });
  act(() => {
    content.focus();
  });
  return { content, onWritten };
}

describe("a message's writer", () => {
  it("offers the note's toolbar without headings or colour", () => {
    writing("");
    for (const name of ["Heading 1", "Heading 2", "Heading 3", "Colour"])
      expect(screen.queryByRole("button", { name })).toBeNull();
    for (const name of ["Bold", "Italic", "Numbered list", "Link"])
      expect(screen.getByRole("button", { name })).toBeDefined();
  });

  it("opens in the editor, with the Markdown to switch to and no note as it reads", async () => {
    writing("**Bold** words");
    expect(
      screen.getByRole("radiogroup", { name: "Show the message as" }),
    ).toBeDefined();
    expect(screen.queryByText("Note")).toBeNull();
    await userEvent.click(screen.getByText("Markdown"));
    expect(
      (screen.getByRole("textbox", { name: "Markdown" }) as HTMLTextAreaElement)
        .value,
    ).toBe("**Bold** words");
  });

  it.each([{ metaKey: true }, { ctrlKey: true }])(
    "sends what is written on Enter with %o, making no new line",
    async (mark) => {
      const onSubmit = vi.fn();
      const { content, onWritten } = writing("", { onSubmit });
      await userEvent.keyboard("First{Enter}Second");
      fireEvent.keyDown(content, { key: "Enter", ...mark });
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onWritten).toHaveBeenCalledWith("First\n\nSecond");
      expect(content.querySelectorAll("p, br")).toHaveLength(2);
    },
  );

  it("sends what is written in the Markdown too", async () => {
    const onSubmit = vi.fn();
    const { onWritten } = writing("", { onSubmit });
    await userEvent.click(screen.getByText("Markdown"));
    const markdown = screen.getByRole("textbox", { name: "Markdown" });
    await userEvent.type(markdown, "_Words_");
    fireEvent.keyDown(markdown, { key: "Enter", ctrlKey: true });
    expect(onWritten).toHaveBeenCalledWith("_Words_");
  });

  it("closes on Esc with nothing typed, and does nothing with words typed", async () => {
    const onEmptyEscape = vi.fn();
    const { content } = writing("", { onEmptyEscape });
    await userEvent.keyboard("Words");
    fireEvent.keyDown(content, { key: "Escape" });
    expect(onEmptyEscape).not.toHaveBeenCalled();
    await userEvent.keyboard("{Control>}a{/Control}{Backspace}");
    fireEvent.keyDown(content, { key: "Escape" });
    expect(onEmptyEscape).toHaveBeenCalledTimes(1);
  });

  it.each(composingKeys)(
    "leaves Enter and Esc pressed %s to the word being composed",
    (_, mark) => {
      const onSubmit = vi.fn();
      const onEmptyEscape = vi.fn();
      const { content } = writing("", { onSubmit, onEmptyEscape });
      fireEvent.keyDown(content, { key: "Enter", metaKey: true, ...mark });
      fireEvent.keyDown(content, { key: "Escape", ...mark });
      expect([onSubmit, onEmptyEscape].map((key) => key.mock.calls)).toEqual([
        [],
        [],
      ]);
    },
  );

  it("leaves Cmd or Ctrl+Enter and Esc to the editor where they are not answered", () => {
    const { content } = writing("");
    const enter = fireEvent.keyDown(content, { key: "Enter", ctrlKey: true });
    const escape = fireEvent.keyDown(content, { key: "Escape" });
    expect([enter, escape]).toEqual([false, true]);
  });
});
