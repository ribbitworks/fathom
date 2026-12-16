// SPDX-License-Identifier: Apache-2.0

// A Files value in a record's details or a form, and in a table's cell.

import {
  type FileRecordKind,
  type FileRef,
  fileTypes,
  previewTypes,
} from "@fathom/shared";
import {
  Anchor,
  Button,
  FileButton,
  Group,
  Loader,
  Menu,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  MutationObserver,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { describeProblem, type FilePlace, getFile } from "./api.ts";
import { saveBlob } from "./downloads.ts";
import { addFiles, pastedFiles } from "./file-adding.ts";
import { fileNamesIn, filesIn, filesValue } from "./file-values.ts";
import { useCutTip } from "./cut-tip.ts";
import { focusSoon, wholeInView } from "./focus.ts";
import { notifyFailure } from "./notices.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { actionsFor } from "./row-controls.tsx";
import { usePageSaves } from "./saves-settled.ts";
import { panelFrame } from "./panel-frame.ts";
import { tipAttribute } from "./table-tips.tsx";
import type { CellValue } from "./table-view.ts";
import { removingColour } from "./theme.ts";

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

export const placeOf = (
  { kind, recordId }: FilesHolder,
  columnKey: string,
  file: FileRef,
): FilePlace => ({ kind, recordId, columnId: columnKey, fileId: file.id });

// Downloads are kept with the page's data, so the field and the preview share them: a file whose
// download waits shows busy in both, and asking again in either adds no second download.
const fileDownloads = ["file-download"] as const;
const downloadOf = (file: FileRef) => [...fileDownloads, file.id];

// Saves a file through the browser's download, or says why it couldn't be read. It is read once the
// page's changes have saved, so a record Undo has just shown again is back on the server first.
export function useFileDownload() {
  const client = useQueryClient();
  const { settled } = usePageSaves();
  const busy = useMutationState({
    filters: { mutationKey: fileDownloads, status: "pending" },
    select: ({ options }) => options.mutationKey?.at(-1),
  });
  const download = async (
    holder: FilesHolder,
    columnKey: string,
    file: FileRef,
  ): Promise<void> => {
    if (client.isMutating({ mutationKey: downloadOf(file) }) > 0) return;
    await new MutationObserver(client, {
      mutationKey: downloadOf(file),
      mutationFn: async () => {
        await settled();
        saveBlob(file.name, await getFile(placeOf(holder, columnKey, file)));
      },
      onError: (error) => {
        notifyFailure(
          describeProblem(error, `${file.name} couldn't be opened. Try again.`),
        );
      },
    })
      .mutate()
      .catch(() => undefined);
  };
  return { download, busy: (file: FileRef) => busy.includes(file.id) };
}

// A file's name's own ID, but the first's with no Add files, which focus goes to for the field.
export const fileNameId = (
  fieldId: string,
  files: readonly FileRef[],
  file: FileRef,
  addable: boolean,
) => (!addable && files[0]?.id === file.id ? fieldId : `${fieldId}-${file.id}`);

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
// file's opens it. The name of a file whose preview is open is kept in view as the panel holding it
// changes size, as when the preview takes its place under the details.
function FileName({
  id,
  name,
  onOpen,
  busy,
  keptInView,
}: {
  id: string;
  name: string;
  onOpen: (() => void) | undefined;
  // Whether its download waits to start.
  busy: boolean;
  keptInView: boolean;
}) {
  const { words, shown, target } = useCutTip();
  const [element, setElement] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!keptInView || element === null) return;
    const panel = element.closest(panelFrame);
    if (panel === null) return;
    const observer = new ResizeObserver(() => {
      wholeInView(element);
    });
    observer.observe(panel);
    return () => {
      observer.disconnect();
    };
  }, [keptInView, element]);
  const named = useCallback(
    (shownName: HTMLElement | null) => {
      words(shownName);
      setElement(shownName);
    },
    [words],
  );
  const shared = {
    ref: named,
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
        <Anchor
          component="button"
          type="button"
          {...shared}
          aria-busy={busy || undefined}
          onClick={onOpen}
        >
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
  // Opens an image's or a PDF's preview, where the record's details have room for one; any other
  // file, or one of those anywhere else, downloads; keeps the name of the file shown in view; and
  // closes the preview of a file no longer held, once drawn.
  previews?:
    | {
        open: (file: FileRef) => void;
        shown?: string | undefined;
        gone?: (() => void) | undefined;
      }
    | undefined;
}

export function FilesField({
  id,
  column,
  value,
  holder,
  onFiles,
  onRefused,
  previews,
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
  const closeGone = useEffectEvent(() => {
    previews?.gone?.();
  });
  // Only once the page's changes have saved, as an Undo shown at once may yet be refused.
  const { saving } = usePageSaves();
  const gone = previews?.gone !== undefined && !saving;
  useEffect(() => {
    if (gone) closeGone();
  }, [gone]);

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

  const downloads = useFileDownload();
  const download = (saved: FilesHolder, file: FileRef) => {
    void downloads.download(saved, column.key, file);
  };
  const opener = (saved: FilesHolder, file: FileRef) =>
    previews !== undefined && previewTypes.has(file.type)
      ? () => {
          previews.open(file);
        }
      : () => {
          download(saved, file);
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
          ? "The file can't be restored."
          : "Once approved, the file can't be restored.",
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
        const pasted = pastedFiles(event.clipboardData);
        if (onFiles === undefined || pasted.length === 0) return;
        event.preventDefault();
        // An upload under way saves the files as they were, so another waits for it.
        if (!adding) void add(onFiles, pasted);
      }}
    >
      {files.length === 0 && <Text c="dimmed">None</Text>}
      {files.map((file) => (
        <Group key={file.id} gap={4} wrap="nowrap" maw="100%">
          <FileName
            id={fileNameId(id, files, file, onFiles !== undefined)}
            name={file.name}
            onOpen={holder === undefined ? undefined : opener(holder, file)}
            busy={downloads.busy(file)}
            keptInView={previews?.shown === file.id}
          />
          {downloads.busy(file) && (
            <Loader size="xs" role="status" aria-label="Downloading" />
          )}
          {/* A New form, the only place a file isn't saved yet, always lets it be removed. */}
          <PanelMoreMenu label={actionsFor(file.name)} id={menuId(id, file)}>
            {holder !== undefined && (
              <Menu.Item
                onClick={() => {
                  download(holder, file);
                }}
              >
                Download
              </Menu.Item>
            )}
            {onFiles !== undefined && (
              <Menu.Item
                color={removingColour}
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
