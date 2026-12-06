// SPDX-License-Identifier: Apache-2.0

// The dialog that adds a milestone to a project, or changes one, in the project's details.

import type { Milestone, MilestoneRequest } from "@fathom/shared";
import { Modal } from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAddedFields } from "./added-fields.tsx";
import { cellKinds } from "./cell-kinds.tsx";
import { DialogActions } from "./dialog-actions.tsx";
import { DialogForm, dialogFormModal } from "./dialog-form.tsx";
import {
  changesQuestion,
  newRecordQuestion,
  useDiscardQuestion,
  useEscapeLeaves,
} from "./discard-question.tsx";
import { focusSoon } from "./focus.ts";
import { newRecordProblems } from "./grid-saving.ts";
import { isMilestoneField, MilestoneField } from "./milestone-field.tsx";
import { checkTyped, useAfterUpdate } from "./new-form-enter.ts";
import type { FormValues } from "./new-record-panel.tsx";
import { onlyKind } from "./column-details.tsx";
import { milestoneRequest } from "./plan-record-operations.ts";
import { type PlanChange, wordsOf } from "./plan-table.tsx";
import { type MilestoneChoices, milestoneColumns } from "./project-grids.tsx";
import { addRecords, changeMilestone } from "./projects.ts";
import { type Column, noOthers, noRecordProblem } from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

const { one } = wordsOf("milestones");

interface MilestoneEditing {
  projectId: string;
  milestone?: Milestone;
  // The element focus goes to once the dialog has opened, such as a Files column's Add files, in
  // place of its first field.
  at?: string;
}

export function MilestoneDialog({
  opened,
  editing,
  choices,
  onClose,
  onSaved,
}: {
  opened: boolean;
  editing: MilestoneEditing | undefined;
  choices: MilestoneChoices;
  onClose: () => void;
  onSaved: (changeSetId: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const changed = useRef(false);
  const noteChanged = useCallback((holds: boolean) => {
    changed.current = holds;
  }, []);
  const question = useDiscardQuestion();
  const adding = editing?.milestone === undefined;
  const leaveWith = (holds: boolean) => {
    const asked = adding ? newRecordQuestion(one) : changesQuestion(one);
    question.ask(holds ? asked : undefined, onClose);
  };
  // Once the value being left is taken, as a tap on the × can come before it is.
  const leaveAfter = useAfterUpdate(() => {
    leaveWith(changed.current);
  });
  const leave = () => {
    leaveAfter(undefined);
  };
  const onEscape = useEscapeLeaves({
    leave,
    busy,
    opened: opened && !question.asking,
  });
  return (
    <>
      <Modal
        opened={opened}
        onClose={leave}
        closeOnEscape={false}
        onKeyDown={onEscape}
        closeOnClickOutside={!busy}
        onEnterTransitionEnd={() => {
          if (editing?.at !== undefined) focusSoon(editing.at);
        }}
        withCloseButton={!busy}
        title={adding ? "New milestone" : "Edit milestone"}
        classNames={dialogFormModal}
      >
        {editing && (
          <MilestoneForm
            {...editing}
            choices={choices}
            onChanged={noteChanged}
            onBusy={setBusy}
            onCancel={leaveWith}
            onSaved={onSaved}
          />
        )}
      </Modal>
      {question.dialog}
    </>
  );
}

const milestoneValues = (
  fields: readonly Column<Milestone, PlanChange>[],
  milestone: Milestone | undefined,
): FormValues =>
  Object.fromEntries(
    fields.map((column) => [
      column.key,
      milestone === undefined
        ? cellKinds[column.kind].empty
        : column.value(milestone),
    ]),
  );

function MilestoneForm({
  projectId,
  milestone,
  choices,
  onChanged,
  onBusy,
  onCancel,
  onSaved,
}: MilestoneEditing & {
  choices: MilestoneChoices;
  // Told whether anything differs from how the dialog opened, so leaving it may ask first.
  onChanged: (changed: boolean) => void;
  onBusy: (busy: boolean) => void;
  // Given the same, as it is once the last value typed is taken.
  onCancel: (changed: boolean) => void;
  onSaved: (changeSetId: string | null) => void;
}) {
  const ownFields = milestoneColumns(choices)
    .filter(({ field }) => field === undefined)
    .filter(isMilestoneField);
  const [opening] = useState(() => milestoneValues(ownFields, milestone));
  const [values, setValues] = useState(opening);
  const [submitted, setSubmitted] = useState(false);
  const added = useAddedFields({
    added: {
      ...choices.milestoneColumns,
      conversions: choices.effortConversions,
    },
    record: milestone,
    notesOn: "the Milestones tab",
    files:
      milestone === undefined
        ? undefined
        : { kind: "milestone", recordId: milestone.id, savesAtOnce: false },
  });
  const changed =
    added.changed || JSON.stringify(values) !== JSON.stringify(opening);
  useEffect(() => {
    onChanged(changed);
  }, [onChanged, changed]);
  const mutation = useMutation({
    mutationFn: async (request: MilestoneRequest) =>
      (milestone === undefined
        ? await addRecords("milestone", [{ ...request, projectId }])
        : await changeMilestone(milestone, request)
      ).changeSetId,
    onMutate: () => {
      onBusy(true);
    },
    onSettled: () => {
      onBusy(false);
    },
    onSuccess: (changeSetId) => {
      // A removed file can't be brought back.
      onSaved(added.removesFiles ? null : changeSetId);
    },
  });
  const problems = newRecordProblems(
    ownFields,
    onlyKind,
    values,
    noRecordProblem,
    noOthers,
  );
  const cancel = useAfterUpdate(() => {
    onCancel(changed);
  });
  return (
    <DialogForm
      added={added}
      saving={mutation.isPending || mutation.isSuccess}
      refused={problems.length > 0}
      onTried={() => {
        setSubmitted(true);
      }}
      onSave={() => {
        mutation.mutate(
          milestoneRequest(
            {
              name: values.name as string,
              date: values.date as string,
              customerDelivery:
                (values.customerDelivery as string[]).length > 0,
            },
            added.change(),
          ),
        );
      }}
      actions={
        <DialogActions
          error={mutation.error}
          pending={mutation.isPending}
          label={milestone === undefined ? "Add milestone" : "Save"}
          turnedOff={added.turnedOff}
          onCancel={() => {
            checkTyped();
            cancel(undefined);
          }}
        />
      }
    >
      {ownFields.map((column) => (
        <MilestoneField
          key={column.key}
          column={column}
          value={values[column.key] as CellValue}
          problem={
            submitted
              ? problems.find((one) => one.column === column.key)?.message
              : undefined
          }
          onChange={(value) => {
            setValues((current) => ({ ...current, [column.key]: value }));
          }}
        />
      ))}
    </DialogForm>
  );
}
