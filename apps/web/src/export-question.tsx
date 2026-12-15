// SPDX-License-Identifier: Apache-2.0

// The question asked before an export holding Personal or Confidential data, naming each class
// held in its own colour, with its columns, so nobody shares them by mistake. Exporting records it
// in the access history, then saves the file; a refusal is shown in the dialog and saves nothing.
// It can't be closed while the export is being recorded.

import { type ClassifiedTier, classNames } from "@fathom/shared";
import { Modal, Stack, Text } from "@mantine/core";
import { Fragment, useState } from "react";
import { DialogActions } from "./dialog-actions.tsx";
import { type ExportQuestionWords, failedExport } from "./exports.ts";
import questionClasses from "./export-question.module.css";

// The class is always one of the fixed classes, each a style of the module.
// eslint-disable-next-line security/detect-object-injection
const classColour = (dataClass: ClassifiedTier) => questionClasses[dataClass];

// The class is always one of the fixed classes, each a key of the names.
// eslint-disable-next-line security/detect-object-injection
const nameOfClass = (dataClass: ClassifiedTier) => classNames[dataClass];

// The classes held, each followed by its columns, such as This file holds Confidential data (Salary)
// and Personal data (Home address), or, holding the same columns, Confidential and Personal data
// (Reason).
function HeldData({ held }: { held: ExportQuestionWords["held"] }) {
  return (
    <Text>
      This file holds{" "}
      {held.map(({ dataClasses, columns }, place) => (
        <Fragment key={dataClasses.join()}>
          {place > 0 && " and "}
          {dataClasses.map((dataClass, at) => (
            <Fragment key={dataClass}>
              {at > 0 && " and "}
              <span className={classColour(dataClass)}>
                {nameOfClass(dataClass)}
              </span>
            </Fragment>
          ))}{" "}
          data (
          <Text component="span" inherit fw={600}>
            {columns.join(", ")}
          </Text>
          )
        </Fragment>
      ))}
      .
    </Text>
  );
}

export function ExportQuestion({
  question,
  opened,
  onExport,
  onClose,
  onClosed,
}: {
  question: ExportQuestionWords | undefined;
  opened: boolean;
  onExport: () => Promise<void>;
  onClose: () => void;
  // Once it has closed, so the file's text it holds is let go of.
  onClosed: () => void;
}) {
  // Kept here rather than in a query client's mutation, since tables are drawn without one.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  // A refusal shown last time is gone when it next opens.
  const close = () => {
    setError(null);
    onClose();
  };
  const exportNow = async () => {
    setBusy(true);
    setError(null);
    try {
      await onExport();
      close();
    } catch (failed) {
      // Recording and saving fail only with errors.
      setError(failed as Error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      opened={opened && question !== undefined}
      onClose={close}
      onExitTransitionEnd={onClosed}
      closeOnEscape={!busy}
      closeOnClickOutside={!busy}
      withCloseButton={!busy}
      title={question?.title}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void exportNow();
        }}
      >
        <Stack>
          <HeldData held={question?.held ?? []} />
          <DialogActions
            error={error}
            pending={busy}
            label="Export"
            onCancel={close}
            failure={failedExport}
          />
        </Stack>
      </form>
    </Modal>
  );
}
