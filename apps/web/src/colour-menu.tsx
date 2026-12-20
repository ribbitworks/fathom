// SPDX-License-Identifier: Apache-2.0

// The menu that changes a record's colour, and the row that shows it in the record's details.

import { type PaletteColour, paletteColours } from "@fathom/shared";
import { ActionIcon, Menu, Text, UnstyledButton } from "@mantine/core";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describeProblem } from "./api.ts";
import { AppMenu, MenuGroup } from "./app-menu.tsx";
import { Swatch, teamSwatchSize } from "./colour-swatch.tsx";
import { colourWords } from "./colours.ts";
import { Icon } from "./icons.tsx";
import { changeButton, Row } from "./record-detail-row.tsx";
import {
  changeMade,
  isLatestChange,
  notifyFailure,
  notifySuccess,
  notifyUndoable,
} from "./notices.tsx";
import classes from "./org-chart.module.css";
import { offerUndo } from "./saving.ts";

type ColourMenuLook = "dot" | "square" | "change";

const title = "Change the team's colour";

export function ColourMenu({
  current,
  inherited,
  name,
  look = "dot",
  save,
  refreshes,
}: {
  current: PaletteColour | null;
  // The colour of the team whose colour a record with none of its own takes, such as a feature's;
  // undefined for a record that then has none.
  inherited?: PaletteColour | null | undefined;
  name: string;
  // What opens the menu: the bare dot, as on a card; the dot in a button's square, where a bare dot
  // would be missed; or a details panel's change button, beside the colour shown in words.
  look?: ColourMenuLook;
  save: (colour: PaletteColour | null) => Promise<void>;
  // The data the colour is drawn from, reloaded once it is saved.
  refreshes: QueryKey;
}) {
  const queryClient = useQueryClient();
  const takesTeams = inherited !== undefined;
  // The colour a record with none of its own shows: its team's, if it takes one.
  const inheritedShown = inherited ?? null;
  const change = useMutation({
    mutationFn: ({
      colour,
    }: {
      colour: PaletteColour | null;
      // None when this is the undoing.
      undoing?: { previous: PaletteColour | null; made: number };
    }) => save(colour),
    onError: (error) => {
      notifyFailure(
        describeProblem(
          error,
          `Fathom could not change the colour of ${name}.`,
        ),
      );
    },
    onSuccess: (_, { colour, undoing }) => {
      if (undoing === undefined) return;
      const shown = colour ?? inheritedShown;
      const done =
        shown !== null
          ? `${name} now has the colour ${colourWords(shown)}.`
          : `${name} no longer has a colour.`;
      const run = () => {
        changeMade();
        change.mutate({ colour: undoing.previous });
      };
      // A change made since has its own Undo, so this one only says what was done.
      if (!isLatestChange(undoing.made)) {
        notifySuccess(done);
        return;
      }
      offerUndo({ run, change: undoing.made });
      notifyUndoable(done, run);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: refreshes }),
  });
  const choose = (colour: PaletteColour | null) => {
    if (colour === current) return;
    change.mutate({
      colour,
      undoing: { previous: current, made: changeMade() },
    });
  };
  const ticked = (colour: PaletteColour | null) =>
    colour === current ? <Icon name="check" /> : null;
  const label = `Colour of ${name}: ${current === null ? "no colour" : colourWords(current)}`;
  const dot =
    current === null ? (
      <span className={classes.noColour} />
    ) : (
      <Swatch colour={current} size={teamSwatchSize} alone />
    );
  const targets: Record<ColourMenuLook, ReactNode> = {
    dot: (
      <UnstyledButton
        className={[classes.colourButton, "nodrag", "nopan"].join(" ")}
        aria-label={label}
        title={title}
      >
        {dot}
      </UnstyledButton>
    ),
    square: (
      <ActionIcon variant="default" size="md" aria-label={label} title={title}>
        {dot}
      </ActionIcon>
    ),
    change: <ActionIcon {...changeButton("Colour")} />,
  };
  return (
    <AppMenu position="bottom-start">
      <AppMenu.Target>
        {
          // The look is one of the fixed looks.
          // eslint-disable-next-line security/detect-object-injection
          targets[look]
        }
      </AppMenu.Target>
      <AppMenu.Dropdown>
        <Menu.Label>Colour of {name}</Menu.Label>
        {paletteColours.map((colour) => (
          <Menu.Item
            key={colour}
            leftSection={<Swatch colour={colour} size={14} alone />}
            rightSection={ticked(colour)}
            onClick={() => {
              choose(colour);
            }}
          >
            {colourWords(colour)}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <MenuGroup label={takesTeams ? "Feature team" : undefined}>
          <Menu.Item
            leftSection={
              inheritedShown === null ? undefined : (
                <Swatch colour={inheritedShown} size={14} alone />
              )
            }
            rightSection={ticked(null)}
            onClick={() => {
              choose(null);
            }}
          >
            {inheritedShown === null
              ? "No colour"
              : colourWords(inheritedShown)}
          </Menu.Item>
        </MenuGroup>
      </AppMenu.Dropdown>
    </AppMenu>
  );
}

const colourColumn = {
  key: "colour",
  label: "Colour",
  kind: "text",
  multiple: false,
  choices: [],
  required: false,
} as const satisfies Parameters<typeof Row>[0]["column"];

// A record's colour, or else its team's, named by the colour however it is set.
export function ColourRow({
  colour,
  inherited,
  menu,
}: {
  colour: PaletteColour | null;
  inherited?: PaletteColour | null | undefined;
  menu: ReactNode;
}) {
  const shown = colour ?? inherited ?? null;
  return (
    <Row
      column={colourColumn}
      value={colour ?? ""}
      colour={shown}
      action={menu}
    >
      {shown === null ? undefined : <Text>{colourWords(shown)}</Text>}
    </Row>
  );
}
