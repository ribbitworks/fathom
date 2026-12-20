// SPDX-License-Identifier: Apache-2.0

// Tests for the shared writer: a message's toolbar, views and keys, and the editor's links, typing
// and pasting. The note panel's own behaviour is tested in note-editor.test.tsx.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { colourTag } from "@fathom/shared";
import { MantineProvider, Title } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Editor } from "@tiptap/core";
import { useLayoutEffect } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { noteExtensions, pastedCellGap } from "./note-format.ts";
import { docToNote } from "./note-markdown.ts";
import {
  messageWriting,
  noteWriting,
  useNoteWriter,
  type WritingKeys,
  type WritingSetup,
} from "./note-writer.tsx";
import { composingKeys, testTheme } from "./test-support.tsx";

const teal = colourTag("teal");

// The test browser lays nothing out, so the editor's measurements of where text is find nothing.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

// The writer under a heading, which is somewhere to click away to.
function Writer({
  note,
  setup,
  keys,
  onWritten,
}: {
  note: string;
  setup: WritingSetup;
  keys: WritingKeys;
  onWritten: (written: string) => void;
}) {
  const { writer, current } = useNoteWriter({
    id: "writer",
    note,
    setup,
    onSubmit:
      keys.onSubmit &&
      (() => {
        onWritten(current());
        keys.onSubmit?.();
      }),
    onEmptyEscape: keys.onEmptyEscape,
  });
  return (
    <>
      <Title order={2}>Fictional Note</Title>
      {writer}
    </>
  );
}

function renderWriter(
  note: string,
  setup: WritingSetup,
  keys: WritingKeys = {},
) {
  const onWritten = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider theme={testTheme}>
        <Writer note={note} setup={setup} keys={keys} onWritten={onWritten} />
      </MantineProvider>
    </QueryClientProvider>,
  );
  return { onWritten };
}

function writing(note: string, keys: WritingKeys = {}) {
  const { onWritten } = renderWriter(
    note,
    messageWriting(
      { kind: "feature", id: "00000000-0000-4000-8000-000000000009" },
      new QueryClient(),
    ),
    keys,
  );
  const content = screen.getByRole("textbox", { name: "Message" });
  act(() => {
    content.focus();
  });
  return { content, onWritten };
}

const markdownBox = () => screen.getByRole("textbox", { name: "Markdown" });

// A note opens as it reads; writing in it starts from the editor.
async function editing(note: string) {
  renderWriter(note, noteWriting);
  await userEvent.click(await screen.findByText("Editor"));
}

// The classes of the editor's parts around a textbox, by its name, from the box it scrolls in out
// to the editor's own.
const editorPartsOf = (name: string) => {
  const textbox = screen.getByRole("textbox", { name, hidden: true });
  return [
    ".mantine-RichTextEditor-content",
    ".mantine-RichTextEditor-Typography",
    ".mantine-RichTextEditor-root",
  ].map((part) => {
    const found = textbox.closest(part);
    if (found === null) throw new Error(`No ${part} around ${name}`);
    return found.className;
  });
};

describe("a message's writer", () => {
  it("fills the room its panel gives it, in the editor and in the Markdown", async () => {
    writing("");
    const [scroller, ...around] = editorPartsOf("Message");
    expect(scroller).toContain("fillingContent");
    for (const part of around) expect(part).toContain("filling");
    await userEvent.click(screen.getByText("Markdown"));
    expect(markdownBox().className).toContain("fillingContent");
  });

  it("leaves a note's writer to grow with what is written", async () => {
    await editing("Fictional words");
    for (const part of editorPartsOf("Note"))
      expect(part).not.toContain("filling");
    await userEvent.click(screen.getByText("Markdown"));
    expect(markdownBox().className).not.toContain("fillingContent");
  });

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
    expect((markdownBox() as HTMLTextAreaElement).value).toBe("**Bold** words");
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

  it("leaves the keys typed in the link form to the form", async () => {
    const onSubmit = vi.fn();
    const onEmptyEscape = vi.fn();
    writing("", { onSubmit, onEmptyEscape });
    await userEvent.click(screen.getByRole("button", { name: "Link" }));
    const form = await screen.findByRole("form", { name: "Link" });
    const address = within(form).getByRole("textbox", { name: "Address" });
    fireEvent.keyDown(address, { key: "Enter", metaKey: true });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("form", { name: "Link" })).toBeNull();
    });
    expect([onSubmit, onEmptyEscape].map((key) => key.mock.calls)).toEqual([
      [],
      [],
    ]);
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

describe("a link in the editor", () => {
  const editorWith = async (note: string) => {
    await editing(note);
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("{Control>}a{/Control}");
    await userEvent.click(screen.getByRole("button", { name: "Link" }));
    return {
      form: await screen.findByRole("form", { name: "Link" }),
    };
  };
  const field = (form: HTMLElement, name: string) =>
    within(form).getByRole("textbox", { name });
  const markdownOnSave = async () => {
    await userEvent.click(screen.getByText("Markdown"));
    return (markdownBox() as HTMLTextAreaElement).value;
  };

  it("links the text chosen, with the address typed", async () => {
    const { form } = await editorWith("Some words");
    expect(
      (field(form, "Text to show (optional)") as HTMLInputElement).value,
    ).toBe("Some words");
    await userEvent.type(field(form, "Address"), "example.com{Enter}");
    expect(await markdownOnSave()).toBe("[Some words](https://example.com/)");
  });

  it("links to a Help page, at a heading on it", async () => {
    const { form } = await editorWith("Some words");
    await userEvent.type(field(form, "Address"), "lists.md#add-choices{Enter}");
    expect(await markdownOnSave()).toBe("[Some words](lists.md#add-choices)");
  });

  it("keeps the formatting of what it links, left as chosen", async () => {
    const { form } = await editorWith("**Bold** words");
    await userEvent.type(field(form, "Address"), "example.com{Enter}");
    expect(await markdownOnSave()).toBe(
      "[**Bold** words](https://example.com/)",
    );
  });

  it("cannot link text across paragraphs as one", async () => {
    await editing("One\n\nTwo");
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("{Control>}a{/Control}");
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Link" }).disabled,
    ).toBe(true);
  });

  it("changes a link's text and address", async () => {
    const { form } = await editorWith("[Site](https://example.com/)");
    expect((field(form, "Address") as HTMLInputElement).value).toBe(
      "https://example.com/",
    );
    await userEvent.clear(field(form, "Text to show (optional)"));
    await userEvent.type(field(form, "Text to show (optional)"), "Home");
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect(await markdownOnSave()).toBe("[Home](https://example.com/)");
  });

  it("shows the address when there is no text to show", async () => {
    const { form } = await editorWith("[Site](https://example.com/news)");
    await userEvent.clear(field(form, "Text to show (optional)"));
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect(await markdownOnSave()).toBe("<https://example.com/news>");
  });

  it("offers no text to show for a link showing its address", async () => {
    const { form } = await editorWith("<https://example.com/news>");
    expect(
      (field(form, "Text to show (optional)") as HTMLInputElement).value,
    ).toBe("");
  });

  it("takes the link off its text when both fields are emptied", async () => {
    const { form } = await editorWith("[Site](https://example.com/)");
    await userEvent.clear(field(form, "Address"));
    await userEvent.clear(field(form, "Text to show (optional)"));
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect(await markdownOnSave()).toBe("Site");
  });

  it("refuses an address that is not a web address, saying why", async () => {
    const { form } = await editorWith("Some words");
    await userEvent.type(field(form, "Address"), "javascript:alert(1){Enter}");
    expect(field(form, "Address").getAttribute("aria-invalid")).toBe("true");
    expect(
      within(form).getByText(/or a Help page, such as lists\.md\.$/u),
    ).toBeDefined();
    expect(screen.getByRole("form", { name: "Link" })).toBe(form);
  });

  it.each(composingKeys)(
    "keeps the link form at an Esc pressed %s a word, closing at the reader's",
    async (_, composing) => {
      const { form } = await editorWith("Some words");
      const address = field(form, "Address");
      await userEvent.type(address, "example.com");
      fireEvent.keyDown(address, { key: "Escape", ...composing });
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByRole("form", { name: "Link" })).toBe(form);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("form", { name: "Link" })).toBeNull();
      });
    },
  );

  it("leaves the note as it was on Cancel or clicking away", async () => {
    const { form } = await editorWith("Some words");
    await userEvent.type(field(form, "Address"), "example.com");
    await userEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("form", { name: "Link" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Link" }));
    await screen.findByRole("form", { name: "Link" });
    await userEvent.click(
      screen.getByRole("heading", { name: "Fictional Note" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("form", { name: "Link" })).toBeNull();
    });
    expect(await markdownOnSave()).toBe("Some words");
  });
});

describe("typing an address in the editor", () => {
  it("links a web address, but never a Help page's file name, to the web", () => {
    const editor = new Editor({ extensions: noteExtensions, content: "" });
    editor.commands.insertContent("See example.com ");
    editor.commands.insertContent("and lists.md now");
    expect(docToNote(editor.getJSON())).toBe(
      "See [example.com](http://example.com) and lists.md now",
    );
    editor.destroy();
  });
});

describe("pasting into the editor", () => {
  it("keeps each row of a pasted table as a line, its cells apart", () => {
    const editor = new Editor({ extensions: noteExtensions, content: "" });
    // The test's browser has no clipboard event, so a plain one stands in.
    editor.view.pasteHTML(
      "<table><thead><tr><th>Site</th><th>People</th></tr></thead><tbody><tr><td><p><b>North</b>mere</p><p>East</p></td><td>12</td></tr></tbody></table>",
      new Event("paste") as ClipboardEvent,
    );
    expect(docToNote(editor.getJSON())).toBe(
      `Site${pastedCellGap}People\n\n**North**mere East${pastedCellGap}12`,
    );
    editor.destroy();
  });

  it("keeps a row of a pasted table on its line when a cell holds a list or another table", () => {
    const editor = new Editor({ extensions: noteExtensions, content: "" });
    editor.view.pasteHTML(
      "<table><tr><td><ul><li>North</li><li>East</li></ul></td><td><table><tr><td>A</td><td>B</td></tr></table></td></tr></table>",
      new Event("paste") as ClipboardEvent,
    );
    expect(docToNote(editor.getJSON())).toBe(
      `North East${pastedCellGap}A${pastedCellGap}B`,
    );
    editor.destroy();
  });

  it("keeps only the formats notes allow", () => {
    const editor = new Editor({
      extensions: noteExtensions,
      content:
        '<h1>Heading</h1><h5>Deep</h5><p><b>Bold</b> <mark>marked</mark> <span data-colour="sea">sea</span> <span data-colour="teal">teal</span> <span style="color: red">red</span> <a href="javascript:alert(1)">run</a> <a href="https://example.com/">site</a><img src="x" onerror="alert(1)"></p><script>alert(1)</script><ol start="3" type="a" style="list-style-type: lower-roman"><li>One<ul><li>Inner</li></ul></li></ol>',
    });
    expect(editor.getHTML()).toContain("<ol><li>");
    expect(docToNote(editor.getJSON())).toBe(
      `# Heading\n\n### Deep\n\n**Bold** marked sea ${teal}teal</span> red run [site](https://example.com/)\n\n1. One\n   - Inner`,
    );
    editor.destroy();
  });
});

describe("a note being written", () => {
  // Writes in the editor as soon as it is drawn, before the page has finished drawing, as a fast
  // typist or a busy browser may.
  function WritesAtOnce() {
    useLayoutEffect(() => {
      const box = document.getElementById("early") as
        (HTMLElement & { editor?: Editor }) | null;
      box?.editor?.commands.insertContent("Fictional words");
    }, []);
    return null;
  }

  function Early() {
    const { writer, changed } = useNoteWriter({
      id: "early",
      note: "",
      setup: noteWriting,
    });
    return (
      <>
        {writer}
        <WritesAtOnce />
        <p>{changed ? "Changed" : "As it was"}</p>
      </>
    );
  }

  it("counts what is written before the page has finished drawing as a change", async () => {
    // Given an empty note's editor, written in as it is drawn
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MantineProvider theme={testTheme}>
          <Early />
        </MantineProvider>
      </QueryClientProvider>,
    );

    // Then the note is changed
    const box = await screen.findByRole("textbox", { name: "Note" });
    expect(box.textContent).toBe("Fictional words");
    expect(screen.queryByText("Changed")).not.toBeNull();
  });
});
