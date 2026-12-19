// SPDX-License-Identifier: Apache-2.0

// Tests for picking choices: checks, Enter and Tab, the arrows from the value held, a ticked choice
// kept in view, descriptions, the word for none, the list's width, and the New option.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChoicePicker, fitList } from "./choice-picker.tsx";
import { testTheme } from "./test-support.tsx";

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
];

function renderPicker(
  multiple: boolean,
  onDone: (values: string[], finish: string) => void = () => undefined,
) {
  render(
    <MantineProvider theme={testTheme}>
      <ChoicePicker
        id="picker"
        label="Teams"
        options={options}
        multiple={multiple}
        initial={["b"]}
        typed=""
        onDone={onDone}
        onCancel={() => undefined}
      />
    </MantineProvider>,
  );
}

const checkOf = (label: string) =>
  screen.getByRole("option", { name: label }).querySelector("svg");

describe("picking choices", () => {
  it("checks each choice picked where several can be", () => {
    renderPicker(true);

    expect(checkOf("Beta")?.getAttribute("visibility")).toBe("visible");
    expect(checkOf("Alpha")?.getAttribute("visibility")).toBe("hidden");
  });

  it("checks the word for none where nothing is picked", () => {
    // Given an optional value with nothing picked
    renderOptional(undefined, false, []);

    // Then only the word for none is ticked
    expect(checkOf("No site")?.getAttribute("visibility")).toBe("visible");
    expect(checkOf("Alpha")?.getAttribute("visibility")).toBe("hidden");
  });

  it("checks the choice picked where one can be, as a Select does", () => {
    renderPicker(false);

    expect(checkOf("Beta")?.getAttribute("visibility")).toBe("visible");
    expect(checkOf("Alpha")?.getAttribute("visibility")).toBe("hidden");
  });

  it.each([
    ["typed", "alp{Enter}{Enter}"],
    ["moved to", "{ArrowDown}{Enter}{Enter}"],
  ])(
    "finishes with Enter after picking the choice %s, where several can be",
    async (_, keys) => {
      const onDone = vi.fn();
      renderPicker(true, onDone);

      await userEvent.click(screen.getByLabelText("Teams"));
      await userEvent.keyboard(keys);

      expect(onDone).toHaveBeenCalledExactlyOnceWith(["a", "b"], "enter");
    },
  );

  it("finishes with Enter, keeping what was picked, once a search is emptied", async () => {
    // Given a picker where one can be picked, with no word for none, and a match typed
    const onDone = vi.fn();
    renderPicker(false, onDone);
    await userEvent.type(screen.getByLabelText("Teams"), "alp");

    // When the search is emptied and Enter pressed
    await userEvent.keyboard("{Backspace}{Backspace}{Backspace}{Enter}");

    // Then the picker finishes with Beta, as picked before
    expect(onDone).toHaveBeenCalledExactlyOnceWith(["b"], "enter");
  });
});

describe("a refused choice shown again", () => {
  // Ops's name is within DevOps's, which comes first.
  const renderRefused = (
    onDone: (values: string[], finish: string) => void,
    opsTurnedOff?: string,
  ) =>
    render(
      <MantineProvider theme={testTheme}>
        <ChoicePicker
          id="picker"
          label="Team"
          invalid
          options={[
            { value: "d", label: "DevOps" },
            { value: "o", label: "Ops", turnedOff: opsTurnedOff },
          ]}
          multiple={false}
          initial={["o"]}
          typed=""
          onDone={onDone}
          onCancel={() => undefined}
        />
      </MantineProvider>,
    );

  it.each([
    ["{Enter}", "enter"],
    ["{Tab}", "next"],
  ])(
    "is kept with %s, not another choice whose name holds it",
    async (key, finish) => {
      // Given Ops, refused, shown again
      const onDone = vi.fn();
      renderRefused(onDone);
      screen.getByLabelText("Team").focus();

      // When the key is pressed
      await userEvent.keyboard(key);

      // Then Ops is kept
      expect(onDone).toHaveBeenCalledExactlyOnceWith(["o"], finish);
    },
  );

  it("highlights nothing where it may no longer be picked, so Enter keeps it", async () => {
    // Given Ops, refused and turned off, shown again
    const onDone = vi.fn();
    renderRefused(onDone, "No longer offered");
    screen.getByLabelText("Team").focus();

    // When Enter is pressed
    await userEvent.keyboard("{Enter}");

    // Then nothing is highlighted, and Ops is kept
    expect(
      screen
        .getAllByRole("option")
        .some((option) => option.hasAttribute("data-combobox-selected")),
    ).toBe(false);
    expect(onDone).toHaveBeenCalledExactlyOnceWith(["o"], "enter");
  });
});

function renderOptional(
  onDone: (values: string[], finish: string) => void = () => undefined,
  multiple = false,
  initial = ["a"],
) {
  render(
    <MantineProvider theme={testTheme}>
      <ChoicePicker
        id="picker"
        label="Site"
        options={[
          { value: "a", label: "Alpha" },
          { value: "n", label: "Northmere", description: "The research site." },
        ]}
        none="No site"
        multiple={multiple}
        initial={initial}
        typed=""
        onDone={onDone}
        onCancel={() => undefined}
      />
    </MantineProvider>,
  );
}

const optionNames = () =>
  screen.getAllByRole("option").map(({ textContent }) => textContent);

describe("a choice's description", () => {
  it("shows under the choice's name", () => {
    renderOptional();

    expect(optionNames()).toContain("NorthmereThe research site.");
  });

  it("finds the choice when typed", async () => {
    renderOptional();

    await userEvent.type(screen.getByLabelText("Site"), "research");

    expect(optionNames()).toEqual(["NorthmereThe research site."]);
  });
});

describe("choosing none", () => {
  it("is offered first, and empties the value when picked", async () => {
    const onDone = vi.fn();
    renderOptional(onDone);

    expect(optionNames()[0]).toBe("No site");
    await userEvent.click(screen.getByRole("option", { name: "No site" }));

    expect(onDone).toHaveBeenCalledExactlyOnceWith([], "enter");
  });

  it("is not offered once something is typed, when the first match is picked with Enter", async () => {
    const onDone = vi.fn();
    renderOptional(onDone);

    await userEvent.type(screen.getByLabelText("Site"), "n{Enter}");

    expect(onDone).toHaveBeenCalledExactlyOnceWith(["n"], "enter");
  });

  it("is not offered where several can be picked", () => {
    renderOptional(undefined, true);

    expect(optionNames()).not.toContain("No site");
  });

  it("highlights nothing as the list opens, so Enter and Tab change nothing", async () => {
    const onDone = vi.fn();
    renderOptional(onDone, false, ["n"]);

    expect(
      screen
        .getAllByRole("option")
        .some((option) => option.hasAttribute("data-combobox-selected")),
    ).toBe(false);
    await userEvent.click(screen.getByLabelText("Site"));
    await userEvent.keyboard("{Enter}");

    expect(onDone).toHaveBeenCalledExactlyOnceWith(["n"], "enter");
  });

  it("goes with Down to the first choice after none", async () => {
    const onDone = vi.fn();
    renderOptional(onDone, false, []);

    await userEvent.click(screen.getByLabelText("Site"));
    await userEvent.keyboard("{ArrowDown}");

    expect(
      screen
        .getByRole("option", { name: "Alpha" })
        .hasAttribute("data-combobox-selected"),
    ).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(onDone).toHaveBeenCalledExactlyOnceWith(["a"], "enter");
  });
});

describe("moving from the value held", () => {
  it.each([
    ["Down", "a", "{ArrowDown}", "n"],
    ["Up", "n", "{ArrowUp}", "a"],
  ])(
    "goes with %s to the choice next to the value held",
    async (_, held, keys, next) => {
      // Given a value holding one choice
      const onDone = vi.fn();
      renderOptional(onDone, false, [held]);

      // When the arrow is pressed, then Enter
      await userEvent.click(screen.getByLabelText("Site"));
      await userEvent.keyboard(`${keys}{Enter}`);

      // Then the choice next to it is picked
      expect(onDone).toHaveBeenCalledExactlyOnceWith([next], "enter");
    },
  );
});

describe("ticking a choice found by typing", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the choice in view as the list shows every choice again", async () => {
    // Given a value that takes several choices
    renderPicker(true);
    const scrolled: Element[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      scrolled.push(this);
    });

    // When a choice is found by typing and ticked with Enter
    await userEvent.click(screen.getByLabelText("Teams"));
    await userEvent.keyboard("alp");
    scrolled.length = 0;
    await userEvent.keyboard("{Enter}");

    // Then every choice is listed again, with the one ticked brought into view
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(scrolled.at(-1)).toBe(screen.getByRole("option", { name: "Alpha" }));
  });
});

describe("the list's width", () => {
  const fitted = (cell: number) => {
    const floating = document.createElement("div");
    fitList({ rects: { reference: { width: cell } }, elements: { floating } });
    return [floating.style.minWidth, floating.style.maxWidth];
  };

  it("is at least the cell's, growing to 320 pixels to fit a choice", () => {
    expect(fitted(80)).toEqual(["80px", "320px"]);
  });

  it("grows no wider than a cell wider than that", () => {
    expect(fitted(400)).toEqual(["400px", "400px"]);
  });
});

describe("finding a choice", () => {
  it("finds every word typed, ignoring accents and letters drawn with a stroke, as every search does", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <ChoicePicker
          id="picker"
          label="Members"
          options={[
            { value: "s", label: "Silje Holm-Schrøder" },
            { value: "e", label: "Élodie Marchand" },
            { value: "o", label: "Other Fictional" },
          ]}
          multiple
          initial={[]}
          typed=""
          onDone={() => undefined}
          onCancel={() => undefined}
        />
      </MantineProvider>,
    );

    await userEvent.type(screen.getByLabelText("Members"), "schroder");
    expect(
      screen.getAllByRole("option").map(({ textContent }) => textContent),
    ).toEqual(["Silje Holm-Schrøder"]);

    await userEvent.clear(screen.getByLabelText("Members"));
    await userEvent.type(screen.getByLabelText("Members"), "silje schroder");
    expect(
      screen.getAllByRole("option").map(({ textContent }) => textContent),
    ).toEqual(["Silje Holm-Schrøder"]);

    await userEvent.clear(screen.getByLabelText("Members"));
    await userEvent.type(screen.getByLabelText("Members"), "elodie");
    expect(
      screen.getAllByRole("option").map(({ textContent }) => textContent),
    ).toEqual(["Élodie Marchand"]);
  });
});

function renderAdding(
  onNew: (typed: string) => void,
  onDone = vi.fn(),
  multiple = true,
) {
  render(
    <MantineProvider theme={testTheme}>
      <ChoicePicker
        id="picker"
        label="Customers"
        options={options}
        multiple={multiple}
        initial={["b"]}
        typed=""
        adding={{ one: "customer", onNew }}
        onDone={onDone}
        onCancel={() => undefined}
      />
    </MantineProvider>,
  );
  return onDone;
}

describe("adding the record a picker names", () => {
  it("offers New last, with what was typed in quotes", async () => {
    renderAdding(vi.fn());
    expect(optionNames().at(-1)).toBe("New customer");

    await userEvent.type(screen.getByLabelText("Customers"), "al");

    expect(optionNames()).toEqual(["Alpha", "New customer “al”"]);
  });

  it("picks New with Enter when nothing else matches, keeping what was picked", async () => {
    const onNew = vi.fn();
    const onDone = renderAdding(onNew);

    await userEvent.type(screen.getByLabelText("Customers"), "Gamma");
    expect(screen.queryByText("No matches")).toBeNull();
    expect(optionNames()).toEqual(["New customer “Gamma”"]);
    await userEvent.keyboard("{Enter}");

    expect([onDone.mock.calls, onNew.mock.calls]).toEqual([
      [[["b"], "leave"]],
      [["Gamma"]],
    ]);
  });

  it("offers no New to a picker that may not add", () => {
    renderPicker(true);

    expect(optionNames()).toEqual(["Alpha", "Beta"]);
  });
  it.each([
    ["several", true],
    ["one", false],
  ])(
    "moves on with Tab from New, picking nothing, where %s can be picked",
    async (_, multiple) => {
      const onNew = vi.fn();
      const onDone = renderAdding(onNew, vi.fn(), multiple);

      await userEvent.type(screen.getByLabelText("Customers"), "Gamma");
      await userEvent.keyboard("{Tab}");

      expect([onDone.mock.calls, onNew.mock.calls]).toEqual([
        [[["b"], "next"]],
        [],
      ]);
    },
  );
});

describe("keys typed before the picker has focus", () => {
  const picker = (typed: string) => (
    <MantineProvider theme={testTheme}>
      <ChoicePicker
        id="picker"
        label="Teams"
        options={options}
        multiple
        initial={[]}
        typed={typed}
        onDone={() => undefined}
        onCancel={() => undefined}
      />
    </MantineProvider>
  );

  it("adds them to the search while nothing has been typed into it since", async () => {
    const { rerender } = render(picker("A"));
    rerender(picker("Al"));
    const search = screen.getByLabelText<HTMLInputElement>("Teams");
    expect(search.value).toBe("Al");

    await userEvent.type(search, "p");
    rerender(picker("Alx"));

    expect(search.value).toBe("Alp");
  });

  it("picks the first match with Enter when they opened it, before anything else is typed", async () => {
    // Given a picker where one can be picked, opened by keys that narrow it to Beta
    const onDone = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <ChoicePicker
          id="picker"
          label="Teams"
          options={options}
          multiple={false}
          initial={[]}
          typed="Bet"
          onDone={onDone}
          onCancel={() => undefined}
        />
      </MantineProvider>,
    );
    screen.getByLabelText("Teams").focus();

    // When Enter is pressed straight away
    await userEvent.keyboard("{Enter}");

    // Then Beta is picked
    expect(onDone).toHaveBeenCalledExactlyOnceWith(["b"], "enter");
  });
});
