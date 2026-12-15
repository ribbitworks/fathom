// SPDX-License-Identifier: Apache-2.0

// The dialog that gives one cycle of a release stream a new length, moving what is on later cycles.

import {
  type Cycle,
  type CyclePattern,
  type LaterCycles,
  type ReleaseStream,
  allOf,
  longestCycleIn,
} from "@fathom/shared";
import { NumberInput, Radio, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { DialogActions } from "./dialog-actions.tsx";
import { focusRefusedSoon } from "./focus.ts";
import { projectPlanQuery } from "./projects.ts";
import { CyclesPreview, type Saving, useSave } from "./release-dialogs.tsx";
import { changeCycleLength, lengthChangeOf } from "./releases.ts";
import { cycleLengthProblem, cycleUnitWords, patternOn } from "./schedules.ts";
import { sessionQuery } from "./session.ts";
import { formatDay, formatDayRange } from "./day-formats.ts";

function MovedList({
  title,
  names,
}: {
  title: string;
  names: readonly string[];
}) {
  if (names.length === 0) return null;
  return (
    <Stack gap={2}>
      <Text fz="sm" fw={500}>
        {title}
      </Text>
      <Text fz="sm">{allOf(names)}</Text>
    </Stack>
  );
}

export function CycleLengthDialog({
  stream,
  cycle,
  ...saving
}: {
  stream: ReleaseStream;
  cycle: Cycle;
} & Saving) {
  // Every cycle is made by the last pattern to start on or before it.
  const maker = patternOn(stream, cycle.startsOn) as CyclePattern;
  const { unit } = maker;
  const longest = longestCycleIn(unit);
  const [length, setLength] = useState<number | string>(maker.length);
  const [later, setLater] = useState<LaterCycles>("move");
  const [tried, setTried] = useState(false);
  // Those who see only configuration do not see the plan's features, and name none.
  const plan = useQuery(projectPlanQuery);
  const session = useQuery(sessionQuery);
  const save = useSave(
    () =>
      changeCycleLength(stream.id, cycle.startsOn, {
        length: Number(length),
        later,
      }),
    saving,
    // The features on cycles that move are drafted to move with them.
    [projectPlanQuery.queryKey],
  );
  const lengthOk =
    Number.isInteger(Number(length)) &&
    Number(length) >= 1 &&
    Number(length) <= longest;
  // A length that is not a whole number of the unit shows the cycles as they are now.
  const { cycles, moved, ships, problem } = lengthChangeOf(
    stream,
    cycle.startsOn,
    {
      length: lengthOk ? Number(length) : maker.length,
      later,
    },
    session.data?.permissions ?? [],
    plan.data?.features,
  );
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (lengthOk && problem === undefined) save.mutate(undefined);
        else focusRefusedSoon(event.currentTarget);
      }}
    >
      <Stack gap="md">
        <NumberInput
          label="Length"
          description={formatDayRange(cycle.startsOn, cycle.endsOn)}
          data-autofocus
          min={1}
          max={longest}
          w={220}
          value={length}
          rightSection={
            <Text fz="sm" c="dimmed" pr="xs">
              {cycleUnitWords(Number(length), unit)}
            </Text>
          }
          rightSectionWidth={72}
          error={
            tried && !lengthOk
              ? cycleLengthProblem(length, unit, longest)
              : undefined
          }
          onChange={setLength}
        />
        <Radio.Group label="Later cycles" value={later} onChange={setLater}>
          <Stack gap="xs" mt={4}>
            <Radio value="move" label="Move with it" />
            <Radio
              value="keep"
              label="Keep their dates"
              description="The next cycle stretches or shrinks to fit"
            />
          </Stack>
        </Radio.Group>
        <CyclesPreview
          id="changed-cycles"
          title="New dates"
          cycles={cycles.slice(0, 3)}
        />
        <MovedList title="Releases that move" names={moved.releases} />
        <MovedList title="Features that move" names={moved.features} />
        {ships.map(({ name, on }) => (
          <Text key={name} fz="sm">
            {name} ships {formatDay(on)}.
          </Text>
        ))}
        {lengthOk &&
          (tried || Number(length) !== maker.length) &&
          problem !== undefined && (
            <Text fz="sm" c="red" role="alert">
              {problem}
            </Text>
          )}
        <DialogActions
          error={save.error}
          pending={save.isPending}
          label="Change length"
          onCancel={saving.onCancel}
        />
      </Stack>
    </form>
  );
}
