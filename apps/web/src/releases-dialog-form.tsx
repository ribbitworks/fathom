// SPDX-License-Identifier: Apache-2.0

// The form of the dialog the Releases page has open, for a schedule, its cycles or a release.

import type { PlanColumns, ReleaseStream } from "@fathom/shared";
import { CycleLengthDialog } from "./cycle-length-dialog.tsx";
import {
  PatternDialog,
  ReleaseDialog,
  StreamDialog,
} from "./release-dialogs.tsx";
import type { ReleasesDialog } from "./releases-dialogs.ts";
import type { SavedStream } from "./releases.ts";
import { EndsDialog } from "./schedule-end-dialog.tsx";

// Given what to say once a change is saved, and what it added to open, if anything.
export type SavedAs = (
  message: string,
  added?: (stream: ReleaseStream) => { id: string }[],
) => (saved: SavedStream) => void;

export function ReleasesDialogForm({
  dialog,
  streams,
  takers,
  scheduleColumns,
  releaseColumns,
  saved,
  onCancel,
  onBusy,
}: {
  dialog: ReleasesDialog;
  streams: readonly ReleaseStream[];
  // The schedules a new release can be added to.
  takers: readonly ReleaseStream[];
  scheduleColumns: PlanColumns;
  releaseColumns: PlanColumns;
  saved: SavedAs;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const savingProps = { onCancel, onBusy };
  // The releases a saved schedule holds that were not there before.
  const known = new Set(
    streams.flatMap(({ releases }) => releases.map(({ id }) => id)),
  );
  const newReleases = (stream: ReleaseStream) =>
    stream.releases.filter(({ id }) => !known.has(id));
  switch (dialog.kind) {
    case "stream":
      return (
        <StreamDialog
          {...(dialog.stream === undefined ? { added: scheduleColumns } : {})}
          stream={dialog.stream}
          streams={streams}
          onSaved={
            dialog.stream === undefined
              ? saved("Drafted the new schedule.", (stream) => [stream])
              : saved("Drafted the new name.")
          }
          {...savingProps}
        />
      );
    case "pattern":
      return (
        <PatternDialog
          stream={dialog.stream}
          from={dialog.from}
          onSaved={saved(
            dialog.stream.patterns.length === 0
              ? "Drafted the cycles."
              : "Drafted the change to the cycles.",
          )}
          {...savingProps}
        />
      );
    case "ends":
      return (
        <EndsDialog
          stream={dialog.stream}
          onSaved={saved("Drafted the change to the cycles.")}
          {...savingProps}
        />
      );
    case "cycle-length":
      return (
        <CycleLengthDialog
          stream={dialog.stream}
          cycle={dialog.cycle}
          onSaved={saved("Drafted the new length.")}
          {...savingProps}
        />
      );
    case "new-release":
      return (
        <ReleaseDialog
          added={releaseColumns}
          streams={takers}
          onSaved={saved("Drafted the new release.", newReleases)}
          {...savingProps}
        />
      );
    case "release":
      return (
        <ReleaseDialog
          stream={dialog.stream}
          release={dialog.release}
          part={dialog.part}
          onSaved={saved("Drafted the change to the release.")}
          {...savingProps}
        />
      );
  }
}
