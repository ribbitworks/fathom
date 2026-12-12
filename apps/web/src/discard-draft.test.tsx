// SPDX-License-Identifier: Apache-2.0

// Tests of asking before a submitted draft is discarded: the question, its words, where focus goes
// once it is answered, and the notification of a discard that can't be undone.

import { MantineProvider, Menu } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DiscardDraftProvider,
  notifyDiscarded,
  useAfterDiscardAsked,
  useAskDiscard,
} from "./discard-draft.tsx";
import { notifySuccess } from "./notices.tsx";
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
  undoable?: boolean;
  // What becomes of the ⋯ once the draft is discarded: kept, drawn anew, or gone with the draft.
  after?: "kept" | "redrawn" | "gone";
  // Where the menu that asked moves focus itself, told whether the draft was discarded.
  moves?: (discarded: boolean) => void;
  // Whether it is asked from a button of its own rather than an item in the ⋯'s menu.
  fromButton?: boolean;
}

function Asking({
  unpublished = false,
  undoable = false,
  after = "kept",
  moves,
  fromButton = false,
  onDiscard,
}: Asked & { onDiscard: () => void }) {
  const askDiscard = useAskDiscard();
  const afterAsked = useAfterDiscardAsked();
  const [drawn, setDrawn] = useState(0);
  const [gone, setGone] = useState(false);
  const ask = () => {
    askDiscard({ unpublished }, { subject, undoable }, () => {
      onDiscard();
      if (after === "redrawn") setDrawn((count) => count + 1);
      if (after === "gone") setGone(true);
    });
    if (moves !== undefined) afterAsked(moves);
  };
  return (
    <>
      <h1 id={pageHeadingId} tabIndex={-1}>
        Fictional Page
      </h1>
      {fromButton ? (
        <button type="button" onClick={ask}>
          Discard draft…
        </button>
      ) : (
        !gone && (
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
        )
      )}
    </>
  );
}

function renderAsking(asked: Asked = {}, provided = true) {
  const onDiscard = vi.fn();
  const page = <Asking {...asked} onDiscard={onDiscard} />;
  render(
    <MantineProvider theme={testTheme}>
      {provided ? <DiscardDraftProvider>{page}</DiscardDraftProvider> : page}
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
    expect(dialog.textContent).toContain(
      "The draft is discarded. This cannot be undone.",
    );
    expect(document.activeElement?.textContent).toBe("Cancel");
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("leaves out that it can't be undone where Undo is offered", async () => {
    renderAsking({ undoable: true });
    await chooseDiscard();
    const dialog = await question();
    expect(dialog.textContent).toContain("The draft is discarded.");
    expect(dialog.textContent).not.toContain("This cannot be undone.");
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
    const moves = vi.fn();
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

  it("discards a private change at once, without asking", async () => {
    const moves = vi.fn();
    const onDiscard = renderAsking({ unpublished: true, moves });
    await chooseDiscard();
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(moves).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("discards at once where no page asks", async () => {
    const moves = vi.fn();
    const onDiscard = renderAsking({ moves }, false);
    await chooseDiscard();
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(moves).toHaveBeenCalledWith(true);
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
