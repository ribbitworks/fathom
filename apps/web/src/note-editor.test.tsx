// SPDX-License-Identifier: Apache-2.0

// Tests for the note panel, which shows a note, edits it in the editor or as Markdown, and saves it
// cleaned to what notes allow, and for a note's preview. The format is tested in notes.test.ts.

import { colourTag } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type TiptapEditorHTMLElement } from "@tiptap/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { NoteCell, NotePanel, notePreview } from "./note-editor.tsx";
import { testTheme } from "./test-support.tsx";

const teal = colourTag("teal");

// The test browser lays nothing out, so the editor's measurements of where text is find nothing.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

function sheet(note: string, canEdit = true) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider theme={testTheme}>
        <NotePanel
          id="note"
          title="Fictional Note"
          note={note}
          canEdit={canEdit}
          onSave={onSave}
          onClose={onClose}
        />
      </MantineProvider>
    </QueryClientProvider>,
  );
  return { onSave, onClose };
}

const markdownBox = () => screen.getByRole("textbox", { name: "Markdown" });

// A note opens as it reads; writing in it starts from the editor.
async function editing(note: string) {
  const opened = sheet(note);
  await userEvent.click(await screen.findByText("Editor"));
  return opened;
}

describe("a note's preview", () => {
  it("is the note's words on one line, cut short when long", () => {
    expect([
      notePreview("**One**\n\n- two"),
      notePreview("word ".repeat(60)).length,
      notePreview("word ".repeat(60)).at(-1),
    ]).toEqual(["One two", 200, "…"]);
  });

  it("is plain words with the whole preview in its tip, cut short by its cell as any value is", () => {
    render(
      <MantineProvider theme={testTheme}>
        <NoteCell note={"word ".repeat(60)} />
      </MantineProvider>,
    );
    const words = screen.getByTitle(notePreview("word ".repeat(60)));
    expect([words.tagName, getComputedStyle(words).display]).toEqual([
      "SPAN",
      "inline",
    ]);
  });
});

describe("the note panel", () => {
  it("shows the note to those who may not change it, closed by its close button or Esc", async () => {
    const { onClose } = sheet("**Bold** words", false);
    expect((await screen.findByText("Bold")).tagName).toBe("STRONG");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Close note" }));
    act(() => {
      screen.getByRole("heading", { name: "Fictional Note" }).focus();
    });
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("closes by Save, Cancel or its close button, which cancels, but not by Esc, while the note is being changed", async () => {
    const { onClose } = await editing("Words");
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Close note" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("clears the note, to be saved", async () => {
    const { onSave } = await editing("**Bold** words");
    await userEvent.click(await screen.findByRole("button", { name: "Clear" }));
    await userEvent.click(screen.getByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe("");
    await userEvent.type(markdownBox(), "#");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls).toEqual([[""], [""]]);
  });

  it("opens a note as it reads, with its links to follow, and shows what is written in the editor", async () => {
    const { onSave } = sheet("See <https://www.example.com/news>");
    const link = await screen.findByRole("link", { name: "example.com" });
    expect(link.getAttribute("href")).toBe("https://www.example.com/news");
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    await userEvent.click(screen.getByText("Markdown"));
    await userEvent.type(markdownBox(), " **now**");
    await userEvent.click(screen.getByText("Note"));
    expect((await screen.findByText("now")).tagName).toBe("STRONG");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("No note yet.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("");
  });

  it("closes by Esc too while the note is read unchanged, and offers Save and Cancel once changed", async () => {
    const { onClose } = sheet("Words");
    await screen.findByRole("button", { name: "Close note" });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Close note" }));
    act(() => {
      screen.getByRole("heading", { name: "Fictional Note" }).focus();
    });
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByText("Markdown"));
    await userEvent.type(markdownBox(), " more");
    await userEvent.click(screen.getByText("Note"));
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
    act(() => {
      screen.getByRole("heading", { name: "Fictional Note" }).focus();
    });
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("ticks a checkbox, named by its item's words, on the note as it reads, to be saved", async () => {
    const { onSave } = sheet("- [ ] Open\n- [x] Done");
    await screen.findByRole("button", { name: "Close note" });
    const boxes = () => screen.getAllByRole<HTMLInputElement>("checkbox");
    await userEvent.click(screen.getByRole("checkbox", { name: "Open" }));
    expect(boxes().map((box) => box.checked)).toEqual([true, true]);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("- [x] Open\n- [x] Done");
  });

  it("names a checkbox by its own item's words, not those of a list inside it", async () => {
    sheet("- [ ] Open\n  1. Inner\n  - Bullet");
    await screen.findByRole("button", { name: "Close note" });
    expect(screen.getByRole("checkbox", { name: "Open" })).toBeDefined();
  });

  it("makes a numbered list counting from 1, whatever number is typed", async () => {
    const { onSave } = sheet("");
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("3. Third");
    expect(content.querySelector("ol")?.getAttributeNames()).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("1. Third");
  });

  it.each([
    ["Numbered list", "1. Step"],
    ["Checkbox list", "- [ ] Step"],
  ])("makes a list from the toolbar's %s button", async (button, written) => {
    await editing("Step");
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.click(screen.getByRole("button", { name: button }));
    await userEvent.click(screen.getByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe(written);
  });

  it("reads a note kept in another form of Markdown as unchanged", async () => {
    sheet("* One\n* Two");
    await screen.findByRole("button", { name: "Close note" });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("opens an empty note ready to write", async () => {
    sheet("");
    expect(await screen.findByRole("textbox", { name: "Note" })).toBeDefined();
  });

  it("says when there is no note to show", async () => {
    sheet("", false);
    expect(await screen.findByText("No note yet.")).toBeDefined();
  });

  it("shows the note as Markdown, and saves what is written there", async () => {
    const { onSave } = sheet("**Bold** words");
    await userEvent.click(await screen.findByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe("**Bold** words");
    await userEvent.type(markdownBox(), " and _more_");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("**Bold** words and _more_");
  });

  it("cleans the Markdown written to what notes allow", async () => {
    const { onSave } = sheet("");
    await userEvent.click(await screen.findByText("Markdown"));
    await userEvent.click(markdownBox());
    await userEvent.paste(
      '#### Heading\n\nText <mark>marked</mark> <span data-colour="sea">sea</span> [Wiki](wiki.example.test/lilian)',
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      "### Heading\n\nText marked sea [Wiki](https://wiki.example.test/lilian)",
    );
  });

  it.each(["Save", "Editor"])(
    "refuses a link the Markdown holds that cleaning would drop on %s, keeping what was typed",
    async (control) => {
      const { onSave } = sheet("");
      await userEvent.click(await screen.findByText("Markdown"));
      await userEvent.click(markdownBox());
      const typed = "[Help](javascript:alert(1))";
      await userEvent.paste(typed);
      await userEvent.click(
        control === "Save"
          ? screen.getByRole("button", { name: "Save" })
          : screen.getByText("Editor"),
      );
      expect(screen.getByRole("alert").textContent).toBe(
        "A note's links must be web addresses, starting with http or https, or Help pages, such as lists.md.",
      );
      expect(onSave).not.toHaveBeenCalled();
      expect((markdownBox() as HTMLTextAreaElement).value).toBe(typed);
    },
  );

  it("keeps the note the same when switching between the editor and Markdown", async () => {
    const note = `# Title\n\n**Bold** ${teal}teal</span> [Site](https://example.com/)\n\n- One\n\n## Tasks\n\n- [ ] Open\n- [x] Done\n  - [ ] Nested`;
    const { onSave } = sheet(note);
    await userEvent.click(await screen.findByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe(note);
    await userEvent.click(screen.getByText("Editor"));
    await userEvent.click(screen.getByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe(note);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(note);
  });

  it("colours the text chosen from the palette, and takes the colour off again", async () => {
    await editing("Some words");
    const content = await screen.findByRole("textbox", { name: "Note" });
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("{Control>}a{/Control}");
    await userEvent.click(screen.getByRole("button", { name: "Colour" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Teal" }),
    );
    await userEvent.click(screen.getByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe(
      `${teal}Some words</span>`,
    );
    await userEvent.click(screen.getByText("Editor"));
    act(() => {
      content.focus();
    });
    await userEvent.keyboard("{Control>}a{/Control}");
    await userEvent.click(screen.getByRole("button", { name: "Colour" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "No colour" }),
    );
    await userEvent.click(screen.getByText("Markdown"));
    expect((markdownBox() as HTMLTextAreaElement).value).toBe("Some words");
  });

  it("refuses a note that is too long", async () => {
    const { onSave } = sheet("");
    await userEvent.click(await screen.findByText("Markdown"));
    await userEvent.click(markdownBox());
    await userEvent.paste("a".repeat(10_001));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "A note can be at most 10,000 characters.",
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Close note"])(
    "asks before %s drops what was written, and keeps it on Keep writing",
    async (leaving) => {
      const { onClose } = sheet("Words");
      await userEvent.click(await screen.findByText("Markdown"));
      await userEvent.type(markdownBox(), " more");

      await userEvent.click(screen.getByRole("button", { name: leaving }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Keep writing" }),
      );
      expect(onClose).not.toHaveBeenCalled();
      expect((markdownBox() as HTMLTextAreaElement).value).toBe("Words more");

      await userEvent.click(screen.getByRole("button", { name: leaving }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Discard" }),
      );
      expect(onClose).toHaveBeenCalledOnce();
    },
  );

  it("asks before Cancel drops a link that cleaning would drop, though the note reads as before", async () => {
    // Given a note's word made a link that cleaning drops, in the Markdown view
    const { onClose } = sheet("Help");
    await userEvent.click(await screen.findByText("Markdown"));
    await userEvent.clear(markdownBox());
    await userEvent.paste("[Help](ftp://example.com)");

    // When Cancel is chosen
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Then it asks, and closes nothing
    expect(
      await screen.findByRole("button", { name: "Keep writing" }),
    ).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(["Cancel", "Close note"])(
    "asks before %s drops words written a moment before, not yet drawn",
    async (leaving) => {
      // Given an empty note's editor
      const { onClose } = sheet("");
      await screen.findByRole("textbox", { name: "Note" });
      const box: TiptapEditorHTMLElement | null =
        document.getElementById("note");
      const button = screen.getByRole("button", { name: leaving });
      expect(box?.editor).toBeDefined();

      // When words are written and the button pressed before the panel is drawn again
      act(() => {
        box?.editor?.commands.insertContent("Fictional words");
        button.click();
      });

      // Then it asks, and closes nothing
      expect(
        await screen.findByRole("button", { name: "Keep writing" }),
      ).toBeDefined();
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it("closes on Cancel without asking for a note the editor writes another way, left as it was", async () => {
    // Given a note the editor writes another way, opened in the editor
    const { onClose } = await editing("**[Bold link](https://example.com/)**");

    // When it's cancelled untouched
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Then it closes without asking
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(screen.queryByRole("button", { name: "Keep writing" })).toBeNull();
  });

  it("closes on Cancel", async () => {
    const { onClose } = sheet("");
    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });
});
