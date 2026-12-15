// SPDX-License-Identifier: Apache-2.0

// The dialog for naming a saved view, when saving a view or renaming one.

import {
  type KeptTime,
  type ListedView,
  sameName,
  viewLengths,
  type ViewScope,
} from "@fathom/shared";
import { Button, Checkbox, Group, Stack, Text } from "@mantine/core";
import type { ViewPart } from "./views-menu.tsx";
import { changeWordClasses } from "./page-styles.ts";
import { useMutation } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { describeProblem, isConflict } from "./api.ts";
import { NamedWords } from "./named-words.tsx";
import { focusRefusedSoon } from "./focus.ts";
import { CountedInput } from "./counted-input.tsx";
import { takenNameProblem } from "./lists.ts";

const includesId = "view-dialog-includes";

export interface SavedViewResult {
  view: ListedView;
  changeSetId: string | null;
}

// A saved view as a name is checked against it.
export interface NamedView {
  id: string;
  name: string;
  scope: ViewScope;
}

export function ViewDialog({
  view,
  views,
  save,
  onSaved,
  onCancel,
  onBusy,
  saves,
  canSaveShared = false,
  keeps,
}: {
  // The saved view being renamed; absent when saving a new one.
  view?: NamedView | undefined;
  // What saving keeps, listed under the name; absent when renaming.
  saves?: readonly ViewPart[];
  canSaveShared?: boolean;
  // The time shown that a new view may keep, for a page that shows other times, as Includes names it.
  keeps?: { time: KeptTime; part: ViewPart } | undefined;
  views: readonly NamedView[];
  save: (
    name: string,
    scope: ViewScope,
    keepsTime: boolean,
  ) => Promise<SavedViewResult>;
  onSaved: (saved: SavedViewResult) => void;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [name, setName] = useState(view?.name ?? "");
  const [tried, setTried] = useState(false);
  const [scope, setScope] = useState<ViewScope>(view?.scope ?? "personal");
  // A view setting nothing else is saved for its day, so it starts ticked.
  const [keepsTime, setKeepsTime] = useState(
    keeps !== undefined && saves?.length === 0,
  );
  const included = [
    ...(saves ?? []),
    ...(keeps !== undefined && keepsTime ? [keeps.part] : []),
  ];
  // What was last sent, so a refusal of its name as taken no longer applies once either changes.
  const [sent, setSent] = useState({ name: "", scope });
  const saving = useMutation({
    mutationFn: (sending: string) => save(sending, scope, keepsTime),
    onMutate: () => {
      onBusy(true);
    },
    onSettled: () => {
      onBusy(false);
    },
    onSuccess: onSaved,
  });
  const taken = views.some(
    (other) =>
      other.id !== view?.id &&
      other.scope === scope &&
      sameName(other.name, name),
  );
  const refusedAsTaken =
    isConflict(saving.error) &&
    sent.scope === scope &&
    sameName(sent.name, name);
  const problem = takenNameProblem(
    "view",
    name,
    viewLengths.name,
    taken || refusedAsTaken,
  );

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        const form = event.currentTarget;
        if (problem !== undefined) {
          focusRefusedSoon(form);
          return;
        }
        setSent({ name, scope });
        saving.mutate(name.trim(), {
          onError: () => {
            focusRefusedSoon(form);
          },
        });
      }}
    >
      <Stack gap="md">
        <CountedInput
          label="Name"
          data-autofocus
          value={name}
          maximum={viewLengths.name}
          error={tried || name !== "" ? problem : undefined}
          onValue={setName}
        />
        {canSaveShared && (
          <Checkbox
            label="Share with everyone who sees this page"
            checked={scope === "shared"}
            onChange={(event) => {
              setScope(event.currentTarget.checked ? "shared" : "personal");
            }}
          />
        )}
        {keeps !== undefined && (
          <Checkbox
            label={keeps.time === "day" ? "Keep this day" : "Keep this month"}
            checked={keepsTime}
            onChange={(event) => {
              setKeepsTime(event.currentTarget.checked);
            }}
          />
        )}
        {included.length > 0 && (
          <div>
            <Text id={includesId} fz="sm" fw={500} mb={4}>
              Includes
            </Text>
            <dl
              className={changeWordClasses.viewParts}
              aria-labelledby={includesId}
            >
              {included.map((part, at) => (
                <Fragment key={at}>
                  <dt>{part.name}</dt>
                  <dd>{part.value}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
        )}
        {saving.error && !isConflict(saving.error) && (
          <Text fz="sm" c="red" role="alert">
            <NamedWords
              words={describeProblem(
                saving.error,
                "Fathom could not save the view. Try again in a moment.",
              )}
            />
          </Text>
        )}
        <Group gap="xs" justify="flex-end" mt="xs">
          <Button
            variant="default"
            disabled={saving.isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="submit" loading={saving.isPending}>
            {view ? "Rename" : "Save view"}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
