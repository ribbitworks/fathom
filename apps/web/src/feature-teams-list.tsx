// SPDX-License-Identifier: Apache-2.0

// The list of feature teams beside the org chart, where a team is opened in its panel, and where
// those who edit feature teams add one.

import type { FeatureTeam, Show } from "@fathom/shared";
import { Group, Menu, Text } from "@mantine/core";
import { AppMenu, DropButton } from "./app-menu.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import { teamAsShown } from "./feature-teams.ts";
import { DraftedItem } from "./status-mark.tsx";
import { today } from "./today.ts";

// The menu's button.
export const featureTeamsMenuId = "feature-teams-menu";

export function FeatureTeamsList({
  teams: all,
  show,
  day,
  canAdd,
  onOpen,
  onNew,
}: {
  teams: readonly FeatureTeam[];
  show: Show;
  day: string;
  canAdd: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const teams = all.flatMap((team) => {
    const asShown = teamAsShown(team, show, day, today());
    return asShown === undefined
      ? []
      : [{ ...asShown.team, draft: asShown.draft }];
  });
  return (
    <AppMenu id={featureTeamsMenuId} position="bottom-end">
      <AppMenu.Target>
        <DropButton>Feature teams</DropButton>
      </AppMenu.Target>
      <AppMenu.Dropdown>
        {teams.length === 0 && <Menu.Label>No feature teams yet</Menu.Label>}
        {teams.map((team) => (
          <Menu.Item
            key={team.id}
            onClick={() => {
              onOpen(team.id);
            }}
          >
            <Group gap="xs" wrap="nowrap">
              <Text size="sm">
                <DraftedItem draft={team.draft} slot>
                  <ColouredName colour={team.colour} keepsPlace>
                    {team.name}
                  </ColouredName>
                </DraftedItem>
              </Text>
            </Group>
          </Menu.Item>
        ))}
        {canAdd && (
          <>
            <Menu.Divider />
            <Menu.Item onClick={onNew}>New feature team</Menu.Item>
          </>
        )}
      </AppMenu.Dropdown>
    </AppMenu>
  );
}
