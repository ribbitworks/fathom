// SPDX-License-Identifier: Apache-2.0

// Fathom's visual design as a Mantine theme, with the defaults every page's components share.

import { matchesWords, searchWords } from "@fathom/shared";
import {
  Checkbox,
  CloseButton,
  Combobox,
  type ComboboxItem,
  type ComboboxParsedItem,
  type CSSVariablesResolver,
  createTheme,
  Input,
  isOptionsGroup,
  type MantineColorsTuple,
  Menu,
  type MenuProps,
  Modal,
  type OptionsFilter,
  PasswordInput,
  Popover,
  SegmentedControl,
  Select,
  type SelectProps,
  Table,
  VisuallyHidden,
} from "@mantine/core";
import { createElement } from "react";
import checkboxClasses from "./checkbox.module.css";
import comboboxClasses from "./combobox.module.css";
import focusClasses from "./focus.module.css";
import { focusRingClass } from "./mantine-classes.ts";
import { Icon } from "./icons.tsx";
import inputClasses from "./input.module.css";
import overlayClasses from "./overlay.module.css";
import tableClasses from "./table.module.css";
import visuallyHiddenClasses from "./visually-hidden.module.css";

const sea: MantineColorsTuple = [
  "#e5f3f8",
  "#cbe6ef",
  "#98cde0",
  "#62b2d0",
  "#3a9cc3",
  "#218fbb",
  "#0b6a87",
  "#095b74",
  "#064b60",
  "#033b4c",
];

// Dark mode's neutrals, with a slight lean toward the accent.
const deepWater: MantineColorsTuple = [
  "#e6edf2",
  "#c4d0da",
  "#9aa9b6",
  "#6f8190",
  "#2a3742",
  "#212d37",
  "#17212a",
  "#0f161c",
  "#0b1116",
  "#070c10",
];

// A drop-down list's search finds the options holding every word typed, in any order, whatever
// their accents, as every search in Fathom does, rather than by Mantine's own, which minds accents
// and order. Like Mantine's, it shows no more than a list's limit.
export const byWords: OptionsFilter = ({ options, search, limit }) => {
  const words = searchWords(search);
  let left = limit;
  const found = (items: readonly ComboboxItem[]) => {
    const shown = items
      .filter((item) => matchesWords(item.label, words))
      .slice(0, left);
    left -= shown.length;
    return shown;
  };
  return options.flatMap<ComboboxParsedItem>((option) =>
    isOptionsGroup(option)
      ? [{ ...option, items: found(option.items) }]
      : found([option]),
  );
};

// The room a menu or list held to the window keeps from its edge, in pixels.
export const menuWindowGap = 8;

// How a menu or a list shown whole is held to the window: one that fits neither below nor above
// opens on the side with more room, shifts to stay in view, and keeps its gap from the window's edge.
const heldToWindow = {
  flip: { fallbackStrategy: "bestFit" },
  shift: true,
  size: { padding: menuWindowGap },
} satisfies NonNullable<MenuProps["middlewares"]>;

// A drop-down list of a few fixed choices shown whole, such as New column's Type, rather than cut at
// Mantine's height for a list, which hid its last choice with no sign of it. Where the window has
// too little room, it is held to the room left, as a menu is, and its choices scroll inside it.
export const wholeList: Pick<
  SelectProps,
  "maxDropdownHeight" | "comboboxProps"
> = {
  maxDropdownHeight: "var(--whole-list-room, 100dvh)",
  comboboxProps: {
    middlewares: {
      ...heldToWindow,
      size: {
        ...heldToWindow.size,
        // The choices get the room left less the list's own edges and padding.
        apply: ({ availableHeight, elements: { floating } }) => {
          const { paddingTop, paddingBottom } = getComputedStyle(floating);
          const frame =
            floating.offsetHeight -
            floating.clientHeight +
            parseFloat(paddingTop) +
            parseFloat(paddingBottom);
          floating.style.setProperty(
            "--whole-list-room",
            `${String(availableHeight - frame)}px`,
          );
        },
      },
    },
  },
};

function PasswordEye({ reveal }: { reveal: boolean }) {
  return createElement(Icon, {
    name: reveal ? "hidePassword" : "showPassword",
  });
}

export const theme = createTheme({
  fontFamily:
    '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  headings: { fontWeight: "600" },
  primaryColor: "sea",
  // Deep enough in both modes for white text on filled buttons to stay readable.
  primaryShade: { light: 6, dark: 6 },
  colors: { sea, dark: deepWater },
  defaultRadius: "md",
  cursorType: "pointer",
  focusClassName: focusRingClass,
  components: {
    // As big as Mantine's own ×: a share of its button, or the size a notification sets.
    CloseButton: CloseButton.extend({
      defaultProps: {
        icon: createElement(Icon, {
          name: "close",
          size: "var(--cb-icon-size, 70%)",
        }),
      },
    }),
    // Select styles its options under its own name, so it takes the same class.
    Combobox: Combobox.extend({
      classNames: { option: comboboxClasses.option },
    }),
    // Every menu, popover and drop-down list stands out from the page by a darker edge and a clear
    // shadow; drop-down lists take it through Popover, while Menu passes its own classes to it. A
    // menu is held to the room left in the window, flipping and shifting as Mantine's do, and
    // scrolls inside itself rather than running past the window's edge. It opens with focus on its
    // first item, highlighted, rather than on Mantine's empty placeholder, so the arrows move on
    // from the item that shows it has focus.
    Menu: Menu.extend({
      classNames: {
        dropdown: [overlayClasses.dropdown, overlayClasses.menuDropdown].join(
          " ",
        ),
      },
      defaultProps: {
        middlewares: heldToWindow,
        withInitialFocusPlaceholder: false,
        // A menu with no item to focus yet, such as one whose items come once read, has focus on
        // itself, so it carries Mantine's mark, as the placeholder did, for Esc to close it alone
        // rather than the panel or dialog around it too.
        attributes: { dropdown: { "data-mantine-stop-propagation": "true" } },
      },
    }),
    Input: Input.extend({
      classNames: { input: inputClasses.input },
    }),
    // A field is needed unless its label says "(optional)", so no needed field is starred.
    InputWrapper: Input.Wrapper.extend({
      defaultProps: { withAsterisk: false },
    }),
    Checkbox: Checkbox.extend({
      classNames: {
        root: checkboxClasses.root,
        input: checkboxClasses.input,
        label: checkboxClasses.label,
      },
    }),
    PasswordInput: PasswordInput.extend({
      defaultProps: { visibilityToggleIcon: PasswordEye },
    }),
    Popover: Popover.extend({
      classNames: { dropdown: overlayClasses.dropdown },
    }),
    Select: Select.extend({
      classNames: { option: comboboxClasses.option },
      defaultProps: {
        filter: byWords,
        // Choosing the chosen option again keeps it, rather than emptying a value that may be
        // required; a Select that may be emptied offers its clear button.
        allowDeselect: false,
        // A list opening on focus would cover the fields and buttons under it as a dialog opens.
        openOnFocus: false,
      },
    }),
    // Every dialog's × is named for assistive technology, which otherwise hears only "button".
    Modal: Modal.extend({
      defaultProps: { closeButtonProps: { "aria-label": "Close dialog" } },
    }),
    // The chosen side of every switch is filled with the accent, as a choice made is, rather than
    // white on grey, which reads as turned off.
    SegmentedControl: SegmentedControl.extend({
      defaultProps: { color: "sea" },
      // It draws its own focus ring, without the theme's focus class.
      classNames: {
        root: focusClasses.segmentedRoot,
        input: focusClasses.segmentedInput,
        label: focusClasses.segmentedLabel,
      },
    }),
    VisuallyHidden: VisuallyHidden.extend({
      classNames: { root: visuallyHiddenClasses.root },
    }),
    Table: Table.extend({
      classNames: { table: tableClasses.table },
      defaultProps: {
        horizontalSpacing: "sm",
        verticalSpacing: "sm",
        stickyHeader: true,
      },
    }),
  },
});

// What removes or deletes, in a menu or as an outlined button, in the red of red words, which reads
// on white and on the dark panel, rather than Mantine's red, too faint for text on white.
export const removingColour = "var(--mantine-color-error)";

// The room a planned hire's Fill button takes beside its name, in a table's characters, so a name
// column measured in them makes room for it.
export const fillHireChars = 6;

// The widest a table's name column starts for a name by itself: no wider than most full names, so the
// columns after it get the room.
export const widestNameChars = 24;

export const focusRoomProperty = "--fathom-focus-room";

// Panels use Mantine's body colour; the canvas behind them is Fathom's own. The sidebar stays deep
// water in both modes. Dimmed text is darker than Mantine's default in light mode, so it stays
// readable on white.
// Mantine sets these for each scheme, so each scheme sets them again. Filled red buttons take
// Mantine's darkest red, so their white words read at 4.5 to 1, and an empty field's words take the
// dimmed grey, since Mantine's placeholder grey reads under 4.5 to 1.
const bothSchemes = {
  "--mantine-color-red-filled": "var(--mantine-color-red-9)",
  "--mantine-color-red-filled-hover":
    "color-mix(in srgb, var(--mantine-color-red-9) 88%, black)",
  "--mantine-color-placeholder": "var(--mantine-color-dimmed)",
};

export const cssVariables: CSSVariablesResolver = (mantine) => ({
  variables: {
    "--fathom-sidebar": "#0f2a38",
    "--fathom-sidebar-text": "#c9dbe4",
    "--fathom-sidebar-muted": "#7f9aab",
    "--fathom-sidebar-active": "#1c4559",
    "--fathom-sidebar-accent": "#4fb3d3",
    "--fathom-sidebar-line": "#2c4757",
    "--fathom-sidebar-strong": "#ffffff",
    "--fathom-mark": "#2b8fb5",
    "--fathom-mark-waves": "#ffffff",
    "--fathom-table-head-height": "2.25rem",
    // How far a cell's editor reaches past its cell's text on each side, to meet the cell's edges.
    "--fathom-cell-editor-bleed": "8px",
    "--fathom-cell-editor-height": "28px",
    // Mantine sets the size of its small icon buttons on each button only, out of a cell's reach.
    "--fathom-small-button-size": "calc(1.375rem * var(--mantine-scale))",
    "--fathom-fill-hire-room": `${String(fillHireChars)}ch`,
    "--fathom-widest-name": `${String(widestNameChars)}ch`,
    // Room for a focus ring, which Mantine draws 2px out with a 2px outline, inside an edge that clips.
    [focusRoomProperty]: "4px",
    "--fathom-selected-bar-width": "3px",
    // A selected row's bar on a dark surface, where the filled shade is too dark to see.
    "--fathom-selected-bar-on-dark": "var(--mantine-color-sea-4)",
    // A draft's dot, the gap after a mark, and the room a rejected dot's ring takes around it.
    "--fathom-dot-size": "7px",
    "--fathom-mark-gap": "6px",
    "--fathom-ring-room": "3px",
    // A dot's place before what it marks: the dot and its gap.
    "--fathom-dot-place":
      "calc(var(--fathom-dot-size) + var(--fathom-mark-gap))",
    // The room a dot hung back before a line takes, its ring's room too.
    "--fathom-hang-room":
      "calc(var(--fathom-ring-room) + var(--fathom-dot-place))",
    // A row's slot before its first value: a ring's room, then two places for a mark and its gap.
    "--fathom-slot-width":
      "calc(var(--fathom-ring-room) + 2 * (var(--fathom-dot-size) + var(--fathom-mark-gap)))",
    // Today, only ever as a thin line: a timeline's line, a strip's underline, a board's heading.
    "--fathom-today": "var(--mantine-color-red-6)",
    // The underline of the period holding today, such as a strip's quarter, a grid's month or a
    // board's heading.
    "--fathom-today-underline": "inset 0 -2px 0 var(--fathom-today)",
    // A page's heading, as tall as a button beside it, so every page's heading is one height.
    "--fathom-heading-height": "calc(2.25rem * var(--mantine-scale))",
    // The last lines of a long note folded in a panel fade out over this height.
    "--fathom-note-fade": "3rem",
    // A side panel's name, at its top, and the line it and its marks stand on.
    "--fathom-panel-name-size": "18px",
    "--fathom-panel-name-line": "28px",
    // A table's slim scroll bars, and the fade at an edge with more columns beyond it.
    "--fathom-scrollbar-size": "10px",
    "--fathom-scroll-fade-width": "24px",
  },
  light: {
    "--mantine-color-body": "#ffffff",
    ...bothSchemes,
    "--fathom-focus": "var(--mantine-primary-color-filled)",
    "--fathom-control-edge": "var(--mantine-color-default-border)",
    "--fathom-cycle-name": "var(--mantine-color-dimmed)",
    "--fathom-canvas": "#f4f6f8",
    // Behind the sign-in card, tinted so the white card stands out.
    "--fathom-sign-in": "var(--mantine-color-sea-1)",
    "--mantine-color-dimmed": mantine.colors.gray[7],
    // Red words, such as a refusal, and a refused value's outline, take Mantine's darkest red, so
    // 12px text reads on white and on a tinted row at WCAG's 4.5 to 1.
    "--mantine-color-red-text": "var(--mantine-color-red-9)",
    "--mantine-color-error": "var(--mantine-color-red-text)",
    // A row, column or card with a draft, faintly in its dot's colour: yellow, or red once rejected.
    // A cell the draft changes is tinted as its row is, since its dot and semibold value mark it.
    "--fathom-draft-tint": "var(--mantine-color-yellow-0)",
    "--fathom-draft-cell-tint": "var(--fathom-draft-tint)",
    "--fathom-rejected-tint": "var(--mantine-color-red-0)",
    "--fathom-rejected-cell-tint": "var(--fathom-rejected-tint)",
    "--fathom-private": "var(--mantine-color-violet-6)",
    "--fathom-private-line": "1.5px",
    // A size's blocks, light to dark blue-grey by position.
    "--fathom-size-1": "#b4c3d0",
    "--fathom-size-2": "#8399ad",
    "--fathom-size-3": "#566f86",
    "--fathom-size-4": "#2f4659",
    "--fathom-scrollbar-thumb": "var(--mantine-color-gray-4)",
    // The lines between a table's rows and columns, a step darker than Mantine's, and the fainter
    // line within a cell over a sum, such as a month's total allocation, so rows stand apart.
    "--fathom-row-line": "var(--mantine-color-gray-4)",
    "--fathom-sum-line": "var(--mantine-color-gray-3)",
    // A cell that doesn't apply to its record, such as a month outside someone's employment.
    "--fathom-outside": "#e6eaee",
    // A timeline's cycles, every other one in the second shade, in blue-greys beside the size marks',
    // each with a hairline edge, the lightest size mark here and a shade of its own in dark, so a
    // lane reads clearly against the panel.
    "--fathom-cycle": "#cfdae3",
    "--fathom-cycle-alternate": "#e2e9ef",
    "--fathom-cycle-edge": "var(--fathom-size-1)",
    // A menu's or popover's edge and shadow, dark enough to stand out over a tinted row or a panel.
    "--fathom-overlay-edge": "var(--mantine-color-gray-5)",
    "--fathom-overlay-shadow":
      "0 1px 3px rgb(15 42 56 / 18%), 0 8px 24px rgb(15 42 56 / 22%)",
  },
  dark: {
    "--mantine-color-body": "#17212a",
    ...bothSchemes,
    // The accent's filled shade is too deep to see on the dark panel at WCAG's 3 to 1, and so is
    // Mantine's dark border, so focus and fields take lighter shades.
    "--fathom-focus": "var(--mantine-color-sea-3)",
    "--fathom-control-edge": "var(--mantine-color-dark-3)",
    // Lighter than the dimmed words, which fall under 4.5 to 1 on the lighter cycle blocks.
    "--fathom-cycle-name": "var(--mantine-color-dark-1)",
    "--fathom-canvas": "#0f161c",
    "--fathom-sign-in": "var(--fathom-sidebar)",
    // Mantine's own dark error red is too deep to read on the dark panel; red words' lighter shade
    // reads well.
    "--mantine-color-error": "var(--mantine-color-red-text)",
    // Mantine fills a turned-off control with dark-6, which is the dark panel's own colour, so a
    // turned-off button would lose its box; two steps lighter stands out as light mode's grey does.
    "--mantine-color-disabled": "var(--mantine-color-dark-4)",
    // The same colours as faint washes over the dark background, so light text stays readable.
    "--fathom-draft-tint":
      "color-mix(in srgb, var(--mantine-color-yellow-5) 8%, transparent)",
    "--fathom-draft-cell-tint": "transparent",
    "--fathom-rejected-tint":
      "color-mix(in srgb, var(--mantine-color-red-5) 6%, transparent)",
    "--fathom-rejected-cell-tint": "transparent",
    "--fathom-private": "var(--mantine-color-violet-4)",
    // A light line on a dark ground looks thinner than the same line dark on light, so the hollow
    // violet dot's is drawn thicker to weigh as much as the solid dots beside it.
    "--fathom-private-line": "2px",
    // Dark to light, so the last block still stands out most against the dark panel.
    "--fathom-size-1": "#3e5266",
    "--fathom-size-2": "#5d7792",
    "--fathom-size-3": "#86a0ba",
    "--fathom-size-4": "#b9cde0",
    "--fathom-scrollbar-thumb": "var(--mantine-color-dark-3)",
    "--fathom-row-line": "var(--mantine-color-dark-3)",
    "--fathom-sum-line": "var(--mantine-color-dark-4)",
    "--fathom-outside": "#28343e",
    "--fathom-cycle": "#34485a",
    "--fathom-cycle-alternate": "#2a3a48",
    "--fathom-cycle-edge": "#4a6178",
    // Lighter than the panel's own edges, with a deeper shadow, since a shadow shows less on dark.
    "--fathom-overlay-edge": "var(--mantine-color-dark-3)",
    "--fathom-overlay-shadow":
      "0 1px 3px rgb(0 0 0 / 50%), 0 10px 28px rgb(0 0 0 / 60%)",
  },
});
