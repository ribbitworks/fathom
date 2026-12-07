// SPDX-License-Identifier: Apache-2.0

// A file's preview, in a side panel of its own beside its record's details, opened as a note is: an
// image, drawn by the browser from the file's download address, or a PDF's pages, read from it, with
// Download at its foot.

import { type FileRef, previewTypes } from "@fathom/shared";
import { Button, Text } from "@mantine/core";
import { type CSSProperties, useState } from "react";
import { fileAddress } from "./api.ts";
import { filesIn } from "./file-values.ts";
import classes from "./file-preview.module.css";
import {
  fileNameId,
  type FilesHolder,
  placeOf,
  useFileDownload,
} from "./files-field.tsx";
import { LoadProblem } from "./load-problem.tsx";
import { fileOpenFor } from "./note-address.ts";
import { type PdfProblem, PdfPages } from "./pdf-pages.tsx";
import { SidePanelFrame, useNarrow } from "./side-panel.tsx";
import type { CellValue } from "./table-view.ts";
import { usePageSettled } from "./saves-settled.ts";

// A file opened for its preview beside the details of the record shown: where it is kept, and its
// name in the details, which focus goes back to as the preview closes.
export interface FileOpening {
  recordId: string;
  holder: FilesHolder;
  columnKey: string;
  file: FileRef;
  nameId: string;
}

// The preview open beside the details: its file, by its record and column.
export type OpenPreview = Pick<FileOpening, "recordId" | "columnKey"> & {
  fileId: string;
};

// Opening a saved record's images and PDFs from their names in its details, each in a preview
// beside them; the one the address asks to show, if the record holds it; and closing the preview of
// a file the record no longer holds, however it went, such as by Undo or another editor's removal.
// Whether files may be added decides the names' IDs, as the field's own does.
export function filePreviews(
  {
    recordId,
    holder,
    columnKey,
    fieldId,
    value,
    addable,
  }: Omit<FileOpening, "file" | "nameId"> & {
    fieldId: string;
    value: CellValue;
    addable: boolean;
  },
  notes: {
    preview: (opening: FileOpening) => void;
    previewing: OpenPreview | undefined;
    discard: () => void;
    asking: string | undefined;
  },
) {
  const files = filesIn(value);
  const opening = (file: FileRef): FileOpening => ({
    recordId,
    holder,
    columnKey,
    file,
    nameId: fileNameId(fieldId, files, file, addable),
  });
  const askedId = fileOpenFor(notes.asking, recordId);
  const asked = files.find(
    (file) => file.id === askedId && previewTypes.has(file.type),
  );
  const { previewing } = notes;
  const here =
    previewing?.recordId === recordId && previewing.columnKey === columnKey;
  const gone = here && !files.some(({ id }) => id === previewing.fileId);
  return {
    open: (file: FileRef) => {
      notes.preview(opening(file));
    },
    ...(here && { shown: previewing.fileId }),
    ...(gone && { gone: notes.discard }),
    ...(asked !== undefined && {
      askedBy: notes.asking,
      onAsked: () => {
        notes.preview(opening(asked));
      },
    }),
  };
}

// One preview is open at a time, beside the details it was opened from.
export const previewId = "file-preview";
export const previewTitleId = `${previewId}-title`;

export function FilePreview({
  holder,
  columnKey,
  file,
  onClose,
}: Pick<FileOpening, "holder" | "columnKey" | "file"> & {
  onClose: () => void;
}) {
  const narrow = useNarrow();
  const downloads = useFileDownload();
  const settled = usePageSettled();
  const [failed, setFailed] = useState<PdfProblem>();
  // Its width over its height, once loaded, so the whole picture fits the panel's height too.
  const [ratio, setRatio] = useState<number>();
  // Each try reads the file afresh, so the browser asks for it again.
  const [tries, setTries] = useState(0);
  return (
    <SidePanelFrame
      id={previewId}
      titleId={previewTitleId}
      title={file.name}
      narrow={narrow}
      close={{ label: "Close preview", onClose }}
      foot={
        <Button
          variant="default"
          loading={downloads.busy(file)}
          onClick={() => {
            void downloads.download(holder, columnKey, file);
          }}
        >
          Download
        </Button>
      }
    >
      {failed === "unreadable" ? (
        <Text c="dimmed" role="status">
          Can't be shown here.
        </Text>
      ) : failed === "not-read" ? (
        <LoadProblem
          what={file.name}
          onRetry={() => {
            setFailed(undefined);
            setTries((tried) => tried + 1);
          }}
        />
      ) : file.type === "pdf" ? (
        <PdfPages
          key={tries}
          place={placeOf(holder, columnKey, file)}
          onFailed={setFailed}
        />
      ) : (
        <div className={classes.fit}>
          <img
            key={tries}
            className={classes.picture}
            style={
              ratio === undefined
                ? undefined
                : ({ "--picture-ratio": ratio } as CSSProperties)
            }
            src={
              settled
                ? fileAddress(placeOf(holder, columnKey, file))
                : undefined
            }
            alt={file.name}
            onLoad={({ currentTarget }) => {
              setRatio(
                currentTarget.naturalWidth / currentTarget.naturalHeight,
              );
            }}
            onError={() => {
              setFailed("not-read");
            }}
          />
        </div>
      )}
    </SidePanelFrame>
  );
}
