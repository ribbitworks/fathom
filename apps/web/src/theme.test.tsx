// SPDX-License-Identifier: Apache-2.0

// Tests of what every page shares through the theme: its drop-down lists, Selects, dialogs, menus,
// words only screen readers hear, and turned-off controls in dark mode.

import {
  Combobox,
  DEFAULT_THEME,
  defaultCssVariablesResolver,
  MantineProvider,
  mergeMantineTheme,
  Menu,
  Modal,
  Popover,
  Select,
  useCombobox,
  VisuallyHidden,
} from "@mantine/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import comboboxClasses from "./combobox.module.css";
import overlayClasses from "./overlay.module.css";
import { testTheme } from "./test-support.tsx";
import { cssVariables, theme } from "./theme.ts";
import visuallyHiddenClasses from "./visually-hidden.module.css";

function OpenList() {
  const store = useCombobox({ opened: true });
  return (
    <Combobox store={store} withinPortal={false}>
      <Combobox.Target>
        <input aria-label="List" />
      </Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Options>
          <Combobox.Option value="a">Alpha</Combobox.Option>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}

describe("the keyboard's option in a drop-down list", () => {
  it("takes the theme's class in a list built on Combobox", () => {
    render(
      <MantineProvider theme={testTheme}>
        <OpenList />
      </MantineProvider>,
    );

    expect(
      screen
        .getByRole("option", { name: "Alpha" })
        .classList.contains(comboboxClasses.option as string),
    ).toBe(true);
  });

  it("takes the theme's class in a Select", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Select label="Colour" data={["Alpha"]} />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Colour" }));

    expect(
      (await screen.findByRole("option", { name: "Alpha" })).classList.contains(
        comboboxClasses.option as string,
      ),
    ).toBe(true);
  });
});

describe("a Select's choice", () => {
  it("stays when its option is chosen again", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Select label="Cycle" data={["Alpha", "Beta"]} defaultValue="Alpha" />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Cycle" }));
    await userEvent.click(await screen.findByRole("option", { name: "Alpha" }));

    expect(
      screen.getByRole<HTMLInputElement>("combobox", { name: "Cycle" }).value,
    ).toBe("Alpha");
  });
});

describe("a Select's search", () => {
  const optionNames = async () =>
    (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );

  it("finds options whatever their accents, and words in any order", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Select
          label="Person"
          searchable
          data={["Silje Holm-Schrøder", "José Fictional", "Avery Fictional"]}
        />
      </MantineProvider>,
    );

    await userEvent.type(
      screen.getByRole("combobox", { name: "Person" }),
      "schroder silje",
    );

    expect(await optionNames()).toEqual(["Silje Holm-Schrøder"]);
  });

  it("finds options within groups", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Select
          label="Find"
          searchable
          data={[
            { group: "People", items: ["José Fictional", "Avery Fictional"] },
            { group: "Teams", items: ["Jose's Fictional team"] },
          ]}
        />
      </MantineProvider>,
    );

    await userEvent.type(
      screen.getByRole("combobox", { name: "Find" }),
      "jose",
    );

    expect(await optionNames()).toEqual([
      "José Fictional",
      "Jose's Fictional team",
    ]);
  });
  it("shows no more options than its limit, within groups too", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Select
          label="Find"
          searchable
          limit={2}
          data={[
            { group: "People", items: ["José Fictional"] },
            {
              group: "Teams",
              items: ["Jose's Fictional team", "Jose's Fictional crew"],
            },
          ]}
        />
      </MantineProvider>,
    );

    await userEvent.type(
      screen.getByRole("combobox", { name: "Find" }),
      "jose",
    );

    expect(await optionNames()).toEqual([
      "José Fictional",
      "Jose's Fictional team",
    ]);
  });
});

describe("dialogs", () => {
  it("name their close button", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Modal opened onClose={() => undefined} title="Fictional dialog">
          Fictional text
        </Modal>
      </MantineProvider>,
    );

    expect(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Close dialog",
      }),
    ).toBeDefined();
  });
});

describe("menus, popovers and drop-down lists", () => {
  it("each take the theme's class for their edge and shadow", () => {
    render(
      <MantineProvider theme={testTheme}>
        <Menu opened withinPortal={false}>
          <Menu.Target>
            <button type="button">Menu</button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item>Item</Menu.Item>
          </Menu.Dropdown>
        </Menu>
        <Popover opened withinPortal={false}>
          <Popover.Target>
            <button type="button">Popover</button>
          </Popover.Target>
          <Popover.Dropdown>Inside</Popover.Dropdown>
        </Popover>
        <Select
          label="Choice"
          data={["Alpha"]}
          dropdownOpened
          comboboxProps={{ withinPortal: false }}
        />
      </MantineProvider>,
    );
    const marked = (element: HTMLElement | null) =>
      element
        ?.closest(`.${overlayClasses.dropdown as string}`)
        ?.contains(element) === true;
    expect([
      marked(screen.getByRole("menu")),
      marked(screen.getByText("Inside")),
      marked(screen.getByRole("option", { name: "Alpha" })),
    ]).toEqual([true, true, true]);
  });

  it.each(["keyboard", "click"])(
    "put focus on a menu's first item as it opens from a %s",
    async (opening) => {
      render(
        <MantineProvider theme={testTheme}>
          <Menu withinPortal={false}>
            <Menu.Target>
              <button type="button">Account</button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item>Account settings</Menu.Item>
              <Menu.Item>Sign out</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </MantineProvider>,
      );
      if (opening === "click") {
        await userEvent.click(screen.getByRole("button", { name: "Account" }));
      } else {
        await userEvent.tab();
        await userEvent.keyboard("{Enter}");
      }
      const first = await screen.findByRole("menuitem", {
        name: "Account settings",
      });
      await waitFor(() => {
        expect(document.activeElement).toBe(first);
      });
    },
  );
});

describe("words only screen readers hear", () => {
  it("are pinned to the item holding them, so they never stretch a frame or the page", () => {
    render(
      <MantineProvider theme={testTheme}>
        <VisuallyHidden>, draft</VisuallyHidden>
      </MantineProvider>,
    );
    expect(screen.getByText(", draft").classList).toContain(
      visuallyHiddenClasses.root,
    );
  });
});

describe("a turned-off control in dark mode", () => {
  // A colour as the variables give it, following a Mantine palette colour to its value.
  const resolved = (value: string): string => {
    const shade = /^var\(--mantine-color-(\w+)-(\d)\)$/u.exec(value);
    if (shade === null) return value;
    const [, name, step] = shade;
    const colour = theme.colors?.[String(name)]?.[Number(step)];
    if (colour === undefined) throw new Error(`No colour for ${value}`);
    return colour;
  };

  it("is filled with a colour of its own, not the panel's, so it reads as a control", () => {
    const merged = mergeMantineTheme(DEFAULT_THEME, theme);
    const dark = {
      ...defaultCssVariablesResolver(merged).dark,
      ...cssVariables(merged).dark,
    };
    expect(resolved(String(dark["--mantine-color-disabled"]))).not.toBe(
      resolved(String(dark["--mantine-color-body"])),
    );
  });
});
