// SPDX-License-Identifier: Apache-2.0

// The dialogs the Releases page opens, and their titles.

import type { Cycle, Release, ReleaseStream } from "@fathom/shared";
import type { ReleasePart } from "./release-dialogs.tsx";
import type { ScheduleChange } from "./schedule-panel.tsx";

export type ReleasesDialog =
  | { kind: "stream"; stream?: ReleaseStream }
  | { kind: "pattern"; stream: ReleaseStream; from?: string | undefined }
  | { kind: "ends"; stream: ReleaseStream }
  | { kind: "cycle-length"; stream: ReleaseStream; cycle: Cycle }
  | { kind: "new-release" }
  | {
      kind: "release";
      stream: ReleaseStream;
      release: Release;
      part: ReleasePart;
    };

const releaseDialogTitles: Record<ReleasePart, (name: string) => string> = {
  name: (name) => `Rename ${name}`,
  cycles: (name) => `Change the cycles of ${name}`,
  shipsOn: (name) => `Change when ${name} ships`,
  colour: (name) => `Change the colour of ${name}`,
};

export const dialogTitle = (dialog: ReleasesDialog): string => {
  if (dialog.kind === "stream") {
    return dialog.stream === undefined
      ? "New schedule"
      : `Rename ${dialog.stream.name}`;
  }
  if (dialog.kind === "ends") {
    return `Change when ${dialog.stream.name} ends`;
  }
  if (dialog.kind === "cycle-length") {
    return `Change the length of ${dialog.cycle.name}`;
  }
  if (dialog.kind === "new-release") return "New release";
  if (dialog.kind === "release") {
    return releaseDialogTitles[dialog.part](dialog.release.name);
  }
  return dialog.stream.patterns.length === 0
    ? `Set up cycles for ${dialog.stream.name}`
    : `Change the length or names of ${dialog.stream.name}'s cycles`;
};

// The dialog a change from a schedule's details opens.
export function dialogFor(
  stream: ReleaseStream,
  change: ScheduleChange,
): ReleasesDialog {
  switch (change.kind) {
    case "rename":
      return { kind: "stream", stream };
    case "ends":
      return { kind: "ends", stream };
    case "pattern":
      return { kind: "pattern", stream, from: change.from };
    case "cycle-length":
      return { kind: "cycle-length", stream, cycle: change.cycle };
  }
}
