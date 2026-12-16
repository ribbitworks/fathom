// SPDX-License-Identifier: Apache-2.0

// Tests of the marks on drafts: the one rule that decides each mark in each Draft view, and the
// shared pieces that draw a record's row, its values and its parts.

import type { Show } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  ChangedWords,
  classMarkChars,
  DraftedItem,
  DraftedPartItem,
  DraftView,
  FromDay,
  LiveRowMarks,
  MarkedItem,
  marksIn,
  partLineClass,
  partShownIn,
  RowMarks,
  viewedDraft,
} from "./status-mark.tsx";
import { classWords } from "./class-marks.tsx";
import marks from "./status-mark.module.css";
import { DraftedValue, LiveValue } from "./drafted-value.tsx";
import {
  rejectedDraft as rejected,
  testTheme,
  waitingDraft as waiting,
} from "./test-support.tsx";

function renderIn(show: Show, node: ReactNode) {
  return render(
    <MantineProvider theme={testTheme}>
      <DraftView show={show}>{node}</DraftView>
    </MantineProvider>,
  );
}

describe("the Draft view's rule", () => {
  it("shows a draft beside live, rejected ones too", () => {
    expect(viewedDraft(waiting, "both")).toEqual({
      draft: waiting,
      live: false,
    });
    expect(viewedDraft(rejected, "both")).toEqual({
      draft: rejected,
      live: false,
    });
  });

  it("leaves rejected drafts out with the drafts applied", () => {
    expect(viewedDraft(waiting, "drafts").draft).toBe(waiting);
    expect(viewedDraft(rejected, "drafts")).toEqual({
      draft: undefined,
      live: false,
    });
  });

  it("marks only waiting drafts, as Live, live only", () => {
    expect(viewedDraft(waiting, "live")).toEqual({
      draft: undefined,
      live: true,
    });
    expect(viewedDraft(rejected, "live").live).toBe(false);
    expect(viewedDraft(undefined, "live").live).toBe(false);
  });

  it("shows a part as live, as drafted without rejected additions, or all beside live", () => {
    const added = { part: "added" as const, live: false };
    const removed = { part: "removed" as const, live: true };
    expect(partShownIn({ ...added, draft: waiting }, "live")).toBe(false);
    expect(partShownIn({ ...removed, draft: waiting }, "live")).toBe(true);
    expect(partShownIn({ ...added, draft: waiting }, "drafts")).toBe(true);
    expect(partShownIn({ ...added, draft: rejected }, "drafts")).toBe(false);
    expect(partShownIn({ ...removed, draft: rejected }, "drafts")).toBe(true);
    expect(partShownIn({ ...added, draft: rejected }, "both")).toBe(true);
  });

  it("says whether a view marks a draft at all", () => {
    expect(marksIn(waiting, "live")).toBe(true);
    expect(marksIn(rejected, "live")).toBe(false);
    expect(marksIn(rejected, "both")).toBe(true);
    expect(marksIn(undefined, "both")).toBe(false);
  });
});

describe("a draft's mark on screen", () => {
  it("reads a draft's words after the item beside live", () => {
    renderIn(
      "both",
      <DraftedItem draft={{ action: "created", state: "waiting" }}>
        Fictional Name
      </DraftedItem>,
    );
    expect(screen.getByText(", Draft: added")).toBeDefined();
  });

  it("puts a waiting draft's kind in a box, but never a rejected one's", () => {
    renderIn(
      "both",
      <>
        <DraftedItem draft={{ ...waiting, moved: true }}>Moved one</DraftedItem>
        <DraftedItem draft={{ ...rejected, moved: true }}>
          Rejected one
        </DraftedItem>
      </>,
    );
    expect(screen.getAllByText("Moved")).toHaveLength(1);
  });

  it("says when a shown draft takes effect, but not live only", () => {
    const item = (
      <DraftedItem draft={waiting} from="Dec 1, 2026">
        Fictional Name
      </DraftedItem>
    );
    const { unmount } = renderIn("both", item);
    expect(screen.getByText("from Dec 1, 2026")).toBeDefined();
    unmount();
    renderIn("live", item);
    expect(screen.queryByText("from Dec 1, 2026")).toBeNull();
  });

  it("adds the violet ring for a rejected draft's private changes, since a red dot can't be a ring", () => {
    renderIn(
      "both",
      <DraftedItem draft={{ ...rejected, unpublished: true }}>
        Fictional Name
      </DraftedItem>,
    );
    expect(
      screen.getAllByText("", { selector: '[aria-hidden="true"]' }),
    ).toHaveLength(2);
    expect(
      screen.getByText(", Rejected, private: Fictional reason."),
    ).toBeDefined();
  });

  it("marks a waiting draft Live, naming what waits, live only", () => {
    renderIn(
      "live",
      <DraftedItem draft={{ action: "deleted", state: "waiting" }}>
        Fictional Name
      </DraftedItem>,
    );
    expect(
      screen.getByText(", Live. Its removal is waiting for approval."),
    ).toBeDefined();
    expect(screen.queryByText(/Draft/)).toBeNull();
  });

  it("marks nothing for a rejected draft live only", () => {
    renderIn(
      "live",
      <DraftedItem draft={rejected}>Fictional Name</DraftedItem>,
    );
    expect(screen.getByText("Fictional Name")).toBeDefined();
    expect(screen.queryByText(/Rejected|Live/)).toBeNull();
  });

  it("marks the user's own private changes where no draft says so, except live only", () => {
    const item = <DraftedItem unpublished>Fictional Name</DraftedItem>;
    const { unmount } = renderIn("both", item);
    expect(screen.getByText(", Private")).toBeDefined();
    unmount();
    renderIn("live", item);
    expect(screen.queryByText(/Private/)).toBeNull();
  });

  it("reads a part's change in place of the draft's words", () => {
    renderIn(
      "both",
      <DraftedPartItem draft={waiting} part="added">
        Fictional Member
      </DraftedPartItem>,
    );
    expect(screen.getByText(", added")).toBeDefined();
    expect(screen.queryByText(/Draft/)).toBeNull();
  });

  it.each([
    ["added", "both"],
    ["added", "drafts"],
    ["removed", "both"],
    ["removed", "drafts"],
  ] as const)(
    "names a part %s, with Draft view %s, by a draft naming no action",
    async (part, show) => {
      // Given a draft holding only its state, as a person's drafted months give one
      const { container } = renderIn(
        show,
        <DraftedPartItem draft={{ state: "waiting" }} part={part}>
          Fictional Team
        </DraftedPartItem>,
      );

      // Then the part reads what the draft does to it, with no Reordered box, seen or unseen
      expect(screen.getByText(`, ${part}`)).toBeDefined();
      expect(container.textContent).not.toContain("Reordered");

      // And its dot's tip says so too
      await userEvent.hover(
        container.querySelector('[class*="statusDot"]') as HTMLElement,
      );
      expect((await screen.findByRole("tooltip")).textContent).toBe(
        `Draft: ${part}`,
      );
    },
  );

  it("says a part's draft was rejected, after what it does", () => {
    renderIn(
      "both",
      <DraftedPartItem draft={rejected} part="removed">
        Fictional Member
      </DraftedPartItem>,
    );
    expect(screen.getByText(", removed")).toBeDefined();
    expect(screen.getByText(", rejected")).toBeDefined();
  });

  it("reads aloud the day a part changes", () => {
    renderIn(
      "both",
      <DraftedPartItem draft={waiting} part="added" from="Dec 1, 2026">
        Fictional Team
      </DraftedPartItem>,
    );
    expect(screen.getByText(", added")).toBeDefined();
    expect(screen.getByText(", from Dec 1, 2026")).toBeDefined();
  });

  it("strikes through a part a shown draft takes away, but not live only", () => {
    const item = (
      <DraftedPartItem draft={waiting} part="removed">
        Fictional Member
      </DraftedPartItem>
    );
    const { unmount } = renderIn("both", item);
    expect(screen.getByText("Fictional Member").className).not.toBe("");
    unmount();
    renderIn("live", item);
    expect(screen.getByText("Fictional Member").className).toBe("");
  });

  it.each([
    ["removed", "Live. Its removal is waiting for approval."],
    ["changed", "Live. A change is waiting for approval."],
  ] as const)(
    "names the change waiting for a part as it is live, live only: %s",
    (part, words) => {
      renderIn(
        "live",
        <DraftedPartItem draft={waiting} part={part} live>
          Fictional Member
        </DraftedPartItem>,
      );
      expect(screen.getByText(`, ${words}`)).toBeDefined();
    },
  );

  it("marks a part as it is live in a Live row, unstruck", () => {
    renderIn(
      "both",
      <DraftedPartItem draft={waiting} part="removed" live>
        Fictional Member
      </DraftedPartItem>,
    );
    expect(screen.getByText(", live")).toBeDefined();
    expect(screen.queryByText(", removed")).toBeNull();
  });

  it("gives a part as it is live no mark without a draft", () => {
    renderIn(
      "both",
      <DraftedPartItem draft={undefined} part={undefined} live>
        Fictional Member
      </DraftedPartItem>,
    );
    expect(screen.queryByText(", live")).toBeNull();
  });
});

describe("a row's values", () => {
  const filled = {
    action: "changed" as const,
    state: "waiting" as const,
    changed: ["description"],
    live: { description: "" },
  };

  it("marks a value a draft empties with its dot alone, saying so in its words", () => {
    renderIn(
      "both",
      <DraftedValue
        draft={{ ...filled, live: { description: "Fictional words" } }}
        fields={["description"]}
        named="Description"
        emptied
      >
        {""}
      </DraftedValue>,
    );
    expect(screen.queryByText(/No description/u)).toBeNull();
    expect(
      screen.getByText(", Draft, emptied, was “Fictional words”"),
    ).toBeDefined();
  });

  it("says what a value was, from its draft's live value, only where the draft changes it", () => {
    const renamed = {
      action: "changed" as const,
      state: "waiting" as const,
      changed: ["name"],
      live: { name: "Fictional Before" },
    };
    const { unmount } = renderIn(
      "both",
      <DraftedValue draft={renamed} fields={["name"]} named="Name">
        Fictional After
      </DraftedValue>,
    );
    expect(
      screen.getByText(", Draft: changed from “Fictional Before”"),
    ).toBeDefined();
    unmount();
    renderIn(
      "both",
      <DraftedValue
        draft={{ ...renamed, changed: ["name", "colour"], live: {} }}
        fields={["name", "colour"]}
        named="Name"
      >
        Fictional After
      </DraftedValue>,
    );
    expect(screen.getByText(", Draft: filled in")).toBeDefined();
  });

  it("shows a value its draft keeps as it is, unmarked", () => {
    renderIn(
      "both",
      <DraftedValue draft={filled} fields={["name"]}>
        Fictional Name
      </DraftedValue>,
    );
    expect(screen.getByText("Fictional Name")).toBeDefined();
    expect(screen.queryByText(/Draft/)).toBeNull();
  });

  it("marks an empty live value under a changed one with Live's dot alone, read as empty", () => {
    renderIn(
      "both",
      <LiveValue draft={filled} fields={["description"]} emptied>
        {""}
      </LiveValue>,
    );
    expect(screen.queryByText(/No description/u)).toBeNull();
    expect(document.body.textContent).toMatch(/, live, empty$/u);
  });

  it("puts a record's own mark first in its row, and Live's in its Live row", () => {
    renderIn(
      "both",
      <>
        <RowMarks mark={{ action: "created", state: "waiting" }}>
          Fictional Name
        </RowMarks>
        <LiveRowMarks marked>Live Name</LiveRowMarks>
        <LiveRowMarks marked={false}>Plain Name</LiveRowMarks>
      </>,
    );
    expect(screen.getByText(", Draft: added")).toBeDefined();
    expect(screen.getAllByText(", live")).toHaveLength(1);
  });
});

describe("a class's mark", () => {
  it("names a class beyond General, and takes a symbol's room, not its words'", () => {
    expect(classWords("confidential")).toEqual(["Confidential"]);
    expect(classWords("general")).toEqual([]);
    expect(classWords(undefined)).toEqual([]);
    expect(classMarkChars("personal")).toBeLessThan("Personal".length);
    expect(classMarkChars("personal")).toBeGreaterThan(0);
    expect(classMarkChars("general")).toBe(0);
  });
});

describe("a warning", () => {
  // Read from a wrapper of its own, since the rendered page also holds Mantine's styles.
  const warning = (props: {
    empty?: boolean;
    slot?: boolean;
    children?: ReactNode;
  }) => {
    renderIn(
      "both",
      <span data-testid="marked">
        <MarkedItem
          tone="warning"
          words="Fictional warning"
          spoken="fictional reason"
          {...props}
        />
      </span>,
    );
    return screen.getByTestId("marked").textContent;
  };
  const box = () =>
    screen.getByText("Fictional warning").closest('[class*="warningKind"]');

  it("follows a value in a red box, read aloud with why", () => {
    expect(warning({ children: "Fictional value" })).toBe(
      "Fictional valueFictional warning, fictional reason",
    );
    expect(box()).not.toBeNull();
  });

  it("keeps a row's slot for its record's marks, empty, before the value", () => {
    warning({ slot: true, children: "Fictional value" });
    const marked = screen.getByTestId("marked");
    expect(marked.firstElementChild?.className).toContain("slot");
    expect(marked.firstElementChild?.textContent).toBe("");
  });

  it.each([
    ["an empty value", { empty: true, children: "" }],
    ["no value at all", {}],
  ])(
    "stands in %s's place as red words, with no box, read aloud the same",
    (_case, props) => {
      expect(warning(props)).toBe("Fictional warning, fictional reason");
      expect(box()).toBeNull();
      expect(screen.getByText("Fictional warning").className).toContain(
        "warningWords",
      );
    },
  );
});

describe("a day after an item", () => {
  it("is read aloud, unless a tip already says it", () => {
    renderIn("both", <FromDay day="Dec 1, 2026" />);
    expect(
      screen.getByText("from Dec 1, 2026").getAttribute("aria-hidden"),
    ).toBeNull();
  });

  it("is set apart by a space, which a line break drops, so a wrapped day starts at the line's edge", () => {
    renderIn("both", <FromDay day="Dec 1, 2026" />);
    expect(
      screen.getByText("from Dec 1, 2026").previousSibling?.textContent,
    ).toBe(" ");
  });
});

describe("a part on a line of its own", () => {
  // The dots partLine hangs back, as status-mark.module.css selects them.
  const line = `.${String(marks.partLine)}`;
  const dot = `.${String(marks.dotPlace)}`;
  const hung = [
    `${line} > ${dot}:first-child`,
    `${line} > :first-child > ${dot}:first-child`,
  ].join(", ");
  const renamed = {
    action: "changed" as const,
    state: "waiting" as const,
    changed: ["name"],
    live: { name: "Fictional Before" },
  };
  const partLine = (part: boolean) =>
    renderIn(
      "both",
      <span className={partLineClass}>
        <DraftedPartItem draft={part ? waiting : undefined} part="added">
          <DraftedValue draft={renamed} fields={["name"]} named="Name">
            Fictional Feature
          </DraftedValue>
        </DraftedPartItem>
      </span>,
    );

  it("hangs back only the part's own dot, not a rename's after it", () => {
    const { container } = partLine(true);
    expect(container.querySelectorAll(dot)).toHaveLength(2);
    expect(container.querySelectorAll(hung)).toHaveLength(1);
  });

  it("hangs back a rename's dot where the part has none", () => {
    const { container } = partLine(false);
    expect(container.querySelectorAll(dot)).toHaveLength(1);
    expect(container.querySelectorAll(hung)).toHaveLength(1);
  });
});

describe("a button's changed dot", () => {
  it("draws a dot after the words, hidden from screen readers, only while changed", () => {
    const { container, rerender } = render(
      <ChangedWords changed>Views</ChangedWords>,
    );
    const row = container.firstElementChild;
    expect(container.textContent).toBe("Views");
    expect(row?.children).toHaveLength(1);
    expect(row?.lastElementChild?.getAttribute("aria-hidden")).toBe("true");

    rerender(<ChangedWords changed={false}>Views</ChangedWords>);
    expect(container.textContent).toBe("Views");
    expect(container.firstElementChild?.children).toHaveLength(0);
  });
});
