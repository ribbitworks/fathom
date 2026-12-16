// SPDX-License-Identifier: Apache-2.0

// Tests of asking before a submitted draft is discarded: the question, its words, where focus goes
// once it is answered, and the notification of a discard that can't be undone.

import { MantineProvider, Menu } from "@mantine/core";
import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AskDiscard,
  DiscardDraftProvider,
  discardAsking,
  notifyDiscarded,
  useAfterDiscardAsked,
  useAskDiscard,
} from "./discard-draft.tsx";
import { notifySuccess } from "./notices.tsx";
import { SidePanelFrame } from "./side-panel.tsx";
import { pageHeadingId } from "./page-header.tsx";
import { testTheme } from "./test-support.tsx";

vi.mock("./notices.tsx", async (original) => ({
  ...(await original<typeof import("./notices.tsx")>()),
  notifySuccess: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
});

const subject = "the draft of Fictional Row";

interface Asked {
  // The draft's own words, as its menu's item reads them.
  unpublished?: boolean;
  // Whether a submitted draft stands under the private change.
  shared?: boolean;
  undoable?: boolean;
  // What becomes of the ⋯ once the draft is discarded: kept, drawn anew, or gone with the draft, at
  // once or only once the discard is saved.
  after?: "kept" | "redrawn" | "gone" | "goneOnceSaved";
  // Where the menu that asked moves focus itself, told whether the draft was discarded.
  moves?: (discarded: boolean) => boolean;
  // Whether it is asked from a button of its own rather than an item in the ⋯'s menu.
  fromButton?: boolean;
  // Whether the ⋯ is in a side panel, which stays open.
  inPanel?: boolean;
}

function Asking({
  unpublished = false,
  shared = false,
  undoable = false,
  after = "kept",
  moves,
  fromButton = false,
  inPanel = false,
  onDiscard,
}: Asked & { onDiscard: () => void }) {
  const askDiscard = useAskDiscard();
  const afterAsked = useAfterDiscardAsked();
  const [drawn, setDrawn] = useState(0);
  const [gone, setGone] = useState(false);
  const ask = () => {
    const draft = shared ? { unpublished, shared: {} } : { unpublished };
    askDiscard(draft, { subject, asked: subject, undoable }, () => {
      onDiscard();
      if (after === "redrawn") setDrawn((count) => count + 1);
      if (after === "gone") setGone(true);
    });
    if (moves !== undefined) afterAsked(moves);
  };
  const more = !gone && (
    <Menu key={drawn}>
      <Menu.Target>
        <button type="button" aria-label="Actions for Fictional Row">
          ⋯
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={ask}>Discard draft…</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
  return (
    <>
      <h1 id={pageHeadingId} tabIndex={-1}>
        Fictional Page
      </h1>
      <button
        type="button"
        onClick={() => {
          if (after === "goneOnceSaved") setGone(true);
        }}
      >
        Save
      </button>
      {fromButton ? (
        <button type="button" onClick={ask}>
          Discard draft…
        </button>
      ) : (
        !inPanel && more
      )}
      {inPanel && (
        <SidePanelFrame
          id="panel"
          titleId="panel-title"
          title="Fictional Row"
          narrow={false}
        >
          {more}
        </SidePanelFrame>
      )}
    </>
  );
}

function renderAsking(asked: Asked = {}) {
  const onDiscard = vi.fn();
  render(
    <MantineProvider theme={testTheme}>
      <DiscardDraftProvider>
        <Asking {...asked} onDiscard={onDiscard} />
      </DiscardDraftProvider>
    </MantineProvider>,
  );
  return onDiscard;
}

async function chooseDiscard(fromButton = false) {
  if (!fromButton) {
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Fictional Row" }),
    );
  }
  await userEvent.click(
    await screen.findByRole(fromButton ? "button" : "menuitem", {
      name: "Discard draft…",
    }),
  );
}

const question = () =>
  screen.findByRole("dialog", { name: `Discard ${subject}?` });

const answer = async (button: "Cancel" | "Discard") => {
  await userEvent.click(screen.getByRole("button", { name: button }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
};

const focused = () =>
  document.activeElement?.getAttribute("aria-label") ??
  document.activeElement?.textContent;

describe("asking before a submitted draft is discarded", () => {
  it("asks, saying it can't be undone, with Cancel focused", async () => {
    const onDiscard = renderAsking();
    await chooseDiscard();
    const dialog = await question();
    expect(dialog.textContent).toContain("This can't be undone.");
    expect(document.activeElement?.textContent).toBe("Cancel");
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("has no line under the question where Undo is offered", async () => {
    renderAsking({ undoable: true });
    await chooseDiscard();
    const dialog = await question();
    expect(dialog.querySelector("p")).toBeNull();
    expect(dialog.textContent).not.toContain("This can't be undone.");
  });

  it("discards nothing once cancelled, putting focus back on the ⋯", async () => {
    const onDiscard = renderAsking();
    await chooseDiscard();
    await question();
    await answer("Cancel");
    expect(onDiscard).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(focused()).toBe("Actions for Fictional Row");
    });
  });

  it("discards once answered, putting focus back on the ⋯ drawn anew", async () => {
    const onDiscard = renderAsking({ after: "redrawn" });
    await chooseDiscard();
    await question();
    await answer("Discard");
    expect(onDiscard).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(focused()).toBe("Actions for Fictional Row");
    });
  });

  it("puts focus on the page's heading once the ⋯ went with the draft", async () => {
    renderAsking({ after: "gone" });
    await chooseDiscard();
    await question();
    await answer("Discard");
    await waitFor(() => {
      expect(document.activeElement?.id).toBe(pageHeadingId);
    });
  });

  it("puts focus on the title of the panel the ⋯ was in, while the panel is open", async () => {
    // Given a discard asked from a ⋯ in a panel
    renderAsking({ after: "gone", inPanel: true });
    await chooseDiscard();
    await question();

    // When the draft is discarded, taking the ⋯ away
    await answer("Discard");

    // Then focus stays in the panel
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("panel-title");
    });
  });

  it.each([
    ["asked first", {}],
    ["discarded privately", { unpublished: true }],
  ])(
    "puts focus on the page's heading once the ⋯ goes as the discard is saved, %s",
    async (_, asked: Asked) => {
      // Given a discard whose ⋯ stays until it is saved
      renderAsking({ ...asked, after: "goneOnceSaved" });
      await chooseDiscard();
      if (asked.unpublished !== true) {
        await question();
        await answer("Discard");
      }
      await waitFor(() => {
        expect(focused()).toBe("Actions for Fictional Row");
      });

      // When it is saved, with nothing pressed
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      // Then focus isn't left on the page
      await waitFor(() => {
        expect(document.activeElement?.id).toBe(pageHeadingId);
      });
    },
  );

  it("puts focus back on the button that asked, outside a menu", async () => {
    renderAsking({ fromButton: true });
    await chooseDiscard(true);
    await question();
    await answer("Cancel");
    await waitFor(() => {
      expect(focused()).toBe("Discard draft…");
    });
  });

  it("leaves focus to the menu that asked, telling it whether the draft was discarded", async () => {
    const moves = vi.fn(() => true);
    renderAsking({ moves });
    await chooseDiscard();
    await question();
    expect(moves).not.toHaveBeenCalled();
    await answer("Cancel");
    expect(moves).toHaveBeenLastCalledWith(false);
    await chooseDiscard();
    await question();
    await answer("Discard");
    expect(moves).toHaveBeenLastCalledWith(true);
  });

  it.each([
    ["asked first", {}],
    ["discarded privately", { unpublished: true }],
  ])(
    "puts focus back itself where the menu that asked moves none, %s",
    async (_, asked: Asked) => {
      renderAsking({ ...asked, moves: () => false });
      await chooseDiscard();
      if (asked.unpublished !== true) {
        await question();
        await answer("Discard");
      }
      await waitFor(() => {
        expect(focused()).toBe("Actions for Fictional Row");
      });
    },
  );

  it("asks before discarding a private change over a submitted draft, which goes too", async () => {
    const onDiscard = renderAsking({ unpublished: true, shared: true });
    await chooseDiscard();
    await question();
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("discards a private change at once, without asking", async () => {
    const moves = vi.fn(() => true);
    const onDiscard = renderAsking({ unpublished: true, moves });
    await chooseDiscard();
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(moves).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("asking outside the provider", () => {
  it("is refused, since nothing would ask", () => {
    const { result } = renderHook(() => ({
      ask: useAskDiscard(),
      after: useAfterDiscardAsked(),
    }));
    const refusal = "A discard is asked for outside DiscardDraftProvider";
    expect(() => {
      result.current.ask(
        undefined,
        { subject, asked: subject, undoable: false },
        vi.fn(),
      );
    }).toThrow(refusal);
    expect(() => {
      result.current.after(vi.fn());
    }).toThrow(refusal);
  });
});

describe("discarding a record's draft as every page does", () => {
  const asking = vi.fn<AskDiscard>((_draft, _asked, discard) => {
    discard();
  });
  // Saves at once, as the server answers with a change set.
  const saving = (changeSetId: string | null = "change-1") => ({
    save: vi.fn(
      (
        _failure: string,
        onSaved: (changeSetId: string | null, before: string) => void,
      ) => {
        onSaved(changeSetId, "before");
      },
    ),
    done: vi.fn(),
  });

  it("asks about the draft of the record named, saying it is done with its Undo", () => {
    const saved = saving();
    discardAsking(
      asking,
      {
        draft: { action: "changed" },
        target: { kind: "person", id: "p1" },
        name: "Fictional Row",
      },
      saved,
    );
    expect(asking).toHaveBeenCalledWith(
      { action: "changed" },
      { subject, asked: subject, undoable: true },
      expect.any(Function),
    );
    expect(saved.save).toHaveBeenCalledWith(
      "Fathom could not discard the draft of Fictional Row.",
      expect.any(Function),
    );
    expect(saved.done).toHaveBeenCalledWith(
      "Discarded the draft of Fictional Row.",
      "change-1",
      "before",
    );
  });

  it("names a draft adding its record as adding it", () => {
    const saved = saving();
    discardAsking(
      asking,
      {
        draft: { action: "created" },
        target: { kind: "person", id: "p1" },
        name: "Fictional Row",
      },
      saved,
    );
    expect(asking).toHaveBeenCalledWith(
      { action: "created" },
      {
        subject: "the draft adding Fictional Row",
        asked: "adding Fictional Row",
        undoable: true,
      },
      expect.any(Function),
    );
    expect(saved.done).toHaveBeenCalledWith(
      "Discarded the draft adding Fictional Row.",
      "change-1",
      "before",
    );
  });

  it("names a draft as adding its record where told so, whatever the draft says", () => {
    discardAsking(
      asking,
      {
        draft: undefined,
        target: { kind: "record", ref: { type: "release", id: "r1" } },
        name: "Fictional Four",
        adding: true,
      },
      saving(),
    );
    expect(asking).toHaveBeenCalledWith(
      undefined,
      {
        subject: "the draft adding Fictional Four",
        asked: "adding Fictional Four",
        undoable: false,
      },
      expect.any(Function),
    );
  });

  it("says a discard that can't be undone is done, with no Undo, in the words given", () => {
    const saved = saving();
    discardAsking(
      asking,
      {
        draft: undefined,
        target: { kind: "record", ref: { type: "release", id: "r1" } },
        subject: "the draft of Fictional One in Fictional Majors",
      },
      saved,
    );
    expect(saved.done).not.toHaveBeenCalled();
    expect(notifySuccess).toHaveBeenCalledWith(
      "Discarded the draft of Fictional One in Fictional Majors.",
    );
  });

  it("says nothing where an undoable discard has no Undo to give and the server changed nothing", () => {
    const { save } = saving(null);
    discardAsking(
      asking,
      {
        draft: undefined,
        target: { kind: "person", id: "p1" },
        name: "Fictional Row",
      },
      { save },
    );
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe("the notification of a discard that can't be undone", () => {
  it("says the draft is discarded once the server made a change", () => {
    notifyDiscarded("the draft adding Fictional Row", "change-1");
    expect(notifySuccess).toHaveBeenCalledWith(
      "Discarded the draft adding Fictional Row.",
    );
  });

  it("says nothing where the server changed nothing", () => {
    notifyDiscarded(subject, null);
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});
