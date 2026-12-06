// SPDX-License-Identifier: Apache-2.0

// A Files value in a record's details or a form, and in a table's cell.

import {
  checkedUpload,
  type FileRecordKind,
  type FileRef,
  fileLimits,
  fileTypes,
  tooManyFiles,
} from "@fathom/shared";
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
import { useRef, useState } from "react";
import { describeProblem, getFile, sendFile } from "./api.ts";
import { saveBlob } from "./downloads.ts";
import { fileNamesIn, filesIn, filesValue } from "./file-values.ts";
import { useCutTip } from "./cut-tip.ts";
import { focusSoon } from "./focus.ts";
import { notifyFailure } from "./notices.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { actionsFor } from "./row-controls.tsx";
import { tipAttribute } from "./table-tips.tsx";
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

// The first refusal of the files chosen, beside those already held, before any is sent.
export function choiceRefusal(
  called: string,
  held: readonly FileRef[],
  chosen: readonly Pick<File, "name" | "size">[],
): string | undefined {
  if (held.length + chosen.length > fileLimits.perCell) {
    return tooManyFiles(called);
  }
  for (const file of chosen) {
    const checked = checkedUpload(called, file.name, file.size);
    if ("refusal" in checked) return checked.refusal;
  }
  return undefined;
}

// A cell's files, by name on one line, cut short where they don't fit, so its tip names every one,
// one to a line.
export function FilesCell({ value }: { value: CellValue }) {
  const names = fileNamesIn(value);
  return (
    <span {...{ [tipAttribute]: names.join("\n") }}>{names.join(", ")}</span>
  );
}

// A file's name, cut short where it doesn't fit beside its ⋯, with all of it in a tip; a saved
// file's downloads it.
function FileName({
  name,
  onOpen,
}: {
  name: string;
  onOpen: (() => void) | undefined;
}) {
  const { words, shown, target } = useCutTip();
  const shared = {
    ref: words,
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
  // The field's own, which Add files takes, for focus to go to.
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
  const [adding, setAdding] = useState(false);
  const clearChooser = useRef<() => void>(null);
  const removal = useRemovalQuestion();

  const add = async (save: SaveFiles, chosen: File[]) => {
    // Choosing the same file again chooses it again.
    clearChooser.current?.();
    const refused = choiceRefusal(column.label, files, chosen);
    if (refused !== undefined) {
      onRefused(refused);
      return;
    }
    setAdding(true);
    const added: FileRef[] = [];
    let sending = "";
    try {
      for (const file of chosen) {
        sending = file.name;
        // One at a time, so the last chosen is uploaded last, and comes first, as the newest.
        added.unshift(await sendFile(column.key, file));
      }
      save(filesValue([...added, ...files]), "added");
    } catch (error) {
      // None is saved unless all are sent.
      const fallback =
        chosen.length === 1
          ? `${sending} couldn't be added. Try again.`
          : `${sending} couldn't be sent, so no file was added. Try again.`;
      const reason = describeProblem(error, fallback);
      onRefused(
        chosen.length === 1 || reason === fallback
          ? reason
          : `${reason}, so no file was added`,
      );
    } finally {
      setAdding(false);
    }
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
    <Stack gap={4} align="flex-start" miw={0}>
      {files.length === 0 && <Text c="dimmed">None</Text>}
      {files.map((file) => (
        <Group key={file.id} gap={4} wrap="nowrap" maw="100%">
          <FileName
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
