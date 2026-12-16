// SPDX-License-Identifier: Apache-2.0

// Naming, renaming, or removing the name of a manager's team from their card on the org chart, for
// those who can change people. A team's name is a person's detail, so the change is a draft, as on
// People, and the chart shows it as a draft until it is approved.

import { personLengths } from "@fathom/shared";
import {
  Button,
  Group,
  Popover,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { describeProblem } from "./api.ts";
import { ClearableInput } from "./clearable-input.tsx";
import { focusFoundSoon } from "./focus.ts";
import { changeMade, notifyFailure, notifySuccess } from "./notices.tsx";
import classes from "./org-chart.module.css";
import { orgChartQuery } from "./org-chart.ts";
import { peopleQuery, updatePerson } from "./people.ts";
import { unpublishedQuery } from "./unpublished-read.ts";

export function TeamNameEditor({
  managerId,
  managerName,
  name,
  size = "xs",
}: {
  managerId: string;
  managerName: string;
  name: string | null;
  size?: "xs" | "sm";
}) {
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(false);
  const [typed, setTyped] = useState(name ?? "");
  const button = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // Closes it with focus back on the team's name, unless the person has gone elsewhere meanwhile.
  const close = () => {
    if (!opened) return;
    const focused = document.activeElement;
    setOpened(false);
    if (focused === document.body || form.current?.contains(focused) === true)
      focusFoundSoon(() => button.current ?? undefined);
  };
  const team = name ?? `the team of ${managerName}`;
  const change = useMutation({
    mutationFn: (teamName: string) => updatePerson(managerId, { teamName }),
    onSuccess: (_, teamName) => {
      close();
      notifySuccess(
        `Draft saved. The team's name ${teamName === "" ? "is removed" : `becomes ${teamName}`} once approved.`,
      );
    },
    onError: (error) => {
      notifyFailure(
        describeProblem(error, `Fathom could not change the name of ${team}.`),
      );
    },
    // The chart and a person's details show the name as drafted, as does the count of changes.
    onSettled: () =>
      Promise.all(
        [unpublishedQuery, orgChartQuery, peopleQuery].map(({ queryKey }) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const save = () => {
    const wanted = typed.trim();
    if (wanted === (name ?? "")) close();
    else {
      changeMade();
      change.mutate(wanted);
    }
  };
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      trapFocus
      withArrow
    >
      <Popover.Target>
        <UnstyledButton
          ref={button}
          className={[classes.teamName, "nodrag", "nopan"].join(" ")}
          aria-label={
            name === null
              ? `Add a name to ${managerName}'s team`
              : `Rename ${name}`
          }
          onClick={() => {
            setTyped(name ?? "");
            setOpened((open) => !open);
          }}
        >
          <Text size={size} c={name === null ? "blue" : "dimmed"} truncate>
            {name ?? "Add a name"}
          </Text>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <form
          ref={form}
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Stack gap="xs" w={240}>
            <ClearableInput
              placeholder="Team name"
              aria-label="Team name"
              value={typed}
              clearLabel="Clear the name"
              onClear={() => {
                setTyped("");
              }}
              maxLength={personLengths.teamName}
              data-autofocus
              onChange={(event) => {
                setTyped(event.currentTarget.value);
              }}
            />
            <Group justify="flex-end" gap="xs">
              <Button variant="default" size="xs" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" size="xs" loading={change.isPending}>
                Save
              </Button>
            </Group>
          </Stack>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
