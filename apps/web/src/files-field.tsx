// SPDX-License-Identifier: Apache-2.0

// A Files value in a record's details or a form, and in a table's cell.

import { type FileRecordKind, type FileRef, fileTypes } from "@fathom/shared";
import {
  Anchor,
  Button,
  FileButton,
  Group,
  Menu,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { describeProblem, getFile } from "./api.ts";
import { saveBlob } from "./downloads.ts";
import { addFiles, pastedFiles } from "./file-adding.ts";
import { fileNamesIn, filesIn, filesValue } from "./file-values.ts";
import { useCutTip } from "./cut-tip.ts";
import { focusSoon } from "./focus.ts";
import { notifyFailure } from "./notices.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { actionsFor } from "./row-controls.tsx";
import { tipAttribute } from "./table-tips.tsx";
import { today } from "./today.ts";
import type { CellValue } from "./table-view.ts";

// Where a record's files are kept: its kind as a download names it, its own ID, and whether a change
// to it is saved live at once, as a private page's is, rather than drafted.
export interface FilesHolder {
  kind: FileRecordKind;
  recordId: string;
  savesAtOnce: boolean;
}

// Where a panel's or form's record keeps its files, its ID being the record's own unless given, as
// a form changing a saved record has an ID of its own.
export type FilesPlace = Omit<FilesHolder, "recordId"> &
  Partial<Pick<FilesHolder, "recordId">>;

// The endings the browser's file chooser offers first.
const offeredEndings = Object.values(fileTypes)
  .flatMap(({ endings }) => endings.map((ending) => `.${ending}`))
  .join(",");

// A cell's files, by name on one line, cut short where they don't fit, so its tip names every one,
// one to a line.
export function FilesCell({ value }: { value: CellValue }) {
  const names = fileNamesIn(value);
  return (
    <span {...(names.length > 0 && { [tipAttribute]: names.join("\n") })}>
      {names.join(", ")}
    </span>
  );
}

// A file's name, cut short where it doesn't fit beside its ⋯, with all of it in a tip; a saved
// file's downloads it.
function FileName({
  id,
  name,
  onOpen,
}: {
  id: string | undefined;
  name: string;
  onOpen: (() => void) | undefined;
}) {
  const { words, shown, target } = useCutTip();
  const shared = {
    ref: words,
    id,
    inherit: true,
    truncate: "end",
    miw: 0,
    ...target,
  } as const;
  return (
    <Tooltip label={name} opened={shown}>
      {onOpen === undefined ? (
        <Text {...shared}>{name}</Text>
      ) : (
        <Anchor component="button" type="button" {...shared} onClick={onOpen}>
          {name}
        </Anchor>
      )}
    </Tooltip>
  );
}

const menuId = (fieldId: string, file: FileRef) => `${fieldId}-${file.id}-menu`;

type SaveFiles = (files: CellValue, how: "added" | "removed") => void;

export interface FilesFieldProps {
  // The field's own, which Add files takes, or else the first file, for focus to go to.
  id: string;
  column: { key: string; label: string };
  value: CellValue;
  // Where the record's files are kept, once it is saved; a file not yet saved can't be opened, and
  // is taken out of a New form without asking, as nothing is lost.
  holder: FilesHolder | undefined;
  // Saves the files the value now holds, unless the value may only be read; a removal offers no
  // Undo.
  onFiles: SaveFiles | undefined;
  onRefused: (reason: string) => void;
}

export function FilesField({
  id,
  column,
  value,
  holder,
  onFiles,
  onRefused,
}: FilesFieldProps) {
  const files = filesIn(value);
  // The files as last drawn, which those sent are added to, since others may come while they are.
  const latest = useRef(files);
  useLayoutEffect(() => {
    latest.current = files;
  });
  const [adding, setAdding] = useState(false);
  const clearChooser = useRef<() => void>(null);
  const removal = useRemovalQuestion();

  const add = async (save: SaveFiles, given: File[]) => {
    // Choosing the same file again chooses it again.
    clearChooser.current?.();
    const added = await addFiles(column, files, given, () => {
      setAdding(true);
    });
    setAdding(false);
    if ("refusal" in added) onRefused(added.refusal);
    else save(filesValue([...added.added, ...latest.current]), "added");
  };

  const download = async (saved: FilesHolder, file: FileRef) => {
    try {
      saveBlob(
        file.name,
        await getFile({
          kind: saved.kind,
          recordId: saved.recordId,
          columnId: column.key,
          fileId: file.id,
        }),
      );
    } catch (error) {
      notifyFailure(
        describeProblem(error, `${file.name} couldn't be opened. Try again.`),
      );
    }
  };

  const remove = (save: SaveFiles, file: FileRef) => {
    const go = () => {
      save(filesValue(files.filter((held) => held.id !== file.id)), "removed");
      // Its menu has gone with it.
      focusSoon(id);
    };
    if (holder === undefined) {
      go();
      return;
    }
    removal.ask(
      {
        title: `Remove ${file.name}?`,
        // A shared table's removal is a draft, which can be discarded until it is approved.
        detail: holder.savesAtOnce
          ? "It can't be brought back."
          : "It can't be brought back once approved.",
        action: "Remove",
      },
      go,
      () => {
        focusSoon(menuId(id, file));
      },
    );
  };

  return (
    <Stack
      gap={4}
      align="flex-start"
      miw={0}
      onPaste={(event) => {
        const pasted = pastedFiles(event.clipboardData, today());
        if (onFiles === undefined || pasted.length === 0) return;
        event.preventDefault();
        // An upload under way saves the files as they were, so another waits for it.
        if (!adding) void add(onFiles, pasted);
      }}
    >
      {files.length === 0 && <Text c="dimmed">None</Text>}
      {files.map((file, index) => (
        <Group key={file.id} gap={4} wrap="nowrap" maw="100%">
          <FileName
            // With no Add files, the first file is where focus goes to the field.
            id={onFiles === undefined && index === 0 ? id : undefined}
            name={file.name}
            onOpen={
              holder === undefined
                ? undefined
                : () => {
                    void download(holder, file);
                  }
            }
          />
          {/* A New form, the only place a file isn't saved yet, always lets it be removed. */}
          <PanelMoreMenu label={actionsFor(file.name)} id={menuId(id, file)}>
            {holder !== undefined && (
              <Menu.Item
                onClick={() => {
                  void download(holder, file);
                }}
              >
                Download
              </Menu.Item>
            )}
            {onFiles !== undefined && (
              <Menu.Item
                color="red"
                // An upload under way saves the files as they were, so a removal waits for it.
                disabled={adding}
                onClick={() => {
                  remove(onFiles, file);
                }}
              >
                {holder === undefined ? "Remove file" : "Remove file…"}
              </Menu.Item>
            )}
          </PanelMoreMenu>
        </Group>
      ))}
      {onFiles !== undefined && (
        <FileButton
          multiple
          accept={offeredEndings}
          resetRef={clearChooser}
          inputProps={{ "aria-label": `Add files to ${column.label}` }}
          onChange={(chosen) => {
            void add(onFiles, chosen);
          }}
        >
          {(chooser) => (
            <Button {...chooser} id={id} variant="default" loading={adding}>
              Add files
            </Button>
          )}
        </FileButton>
      )}
      {removal.dialog}
    </Stack>
  );
}
