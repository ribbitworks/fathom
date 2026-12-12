// SPDX-License-Identifier: Apache-2.0

// What the plan's tables and details panels do to their records: add, change, remove, discard and
// resubmit them, and ask to decide their drafts.

import type {
  Asking,
  DecidedKind,
  Milestone,
  MilestoneAdding,
  PlanAnswer,
  Proposal,
  ProjectPlan,
  ReleaseStream,
} from "@fathom/shared";
import { allOf, withRemovalReason } from "@fathom/shared";
import type { CellChange } from "./cell-kinds.tsx";
import {
  type AskDiscard,
  discardedWords,
  draftSubject,
} from "./discard-draft.tsx";
import { discardRemoves } from "./grid-drafts.ts";
import { notifySuccess } from "./notices.tsx";
import { type Decision, decisionFor } from "./draft-decisions.ts";
import { draftSentAgain, type DraftSelection, noDrafts } from "./drafts.ts";
import type { MilestoneMenu } from "./plan-record-details.tsx";
import {
  adding,
  discarded,
  removing,
  withAdded,
  withRecord,
  withRecordChange,
} from "./plan-record-changes.ts";
import type { PlanChange } from "./plan-table.tsx";
import { noColumnActions } from "./project-grids.tsx";
import {
  allPlanColumns,
  changeRemovalReason,
  namesOf,
  planNodes,
  type PlanRecord,
  type PlanRecordKind,
} from "./projects.ts";
import { operationsOf } from "./plan-record-operations.ts";
import type { RecordActions } from "./record-table.ts";
import { discardRecordDraft, resubmitRecordDraft } from "./releases.ts";
import { type RecordSaving, type Saved, undoOffered } from "./saving.ts";

// A save's answer, with the plan as it now is, which the page shows without reading it again.
const planSaved = ({
  plan,
  changeSetId,
}: PlanAnswer): Saved<never, ProjectPlan> => ({ changeSetId, data: plan });

export function planRecordActions({
  changes: { save, undoable },
  askDiscard,
  plan,
  streams,
  approves,
  onDecision,
}: {
  changes: RecordSaving<ProjectPlan>;
  askDiscard: AskDiscard;
  // The plan as last read, which each action reads only once the page has it.
  plan: ProjectPlan | undefined;
  // The release streams, which name the release an activity is of.
  streams: readonly ReleaseStream[];
  // The kinds of draft the user's role approves and rejects.
  approves: readonly DecidedKind[];
  onDecision: (decision: Decision) => void;
}) {
  const decide = (asking: Asking, chosen: DraftSelection, all?: boolean) => {
    const shownPlan = plan as ProjectPlan;
    const { fields, lists } = allPlanColumns(shownPlan);
    onDecision(
      decisionFor(
        asking,
        chosen,
        approves,
        lists,
        { fields, records: planNodes(shownPlan, streams) },
        all,
      ),
    );
  };

  // The plan's discards can't be undone, so none is offered.
  const discard = (type: PlanRecordKind, record: PlanRecord) => {
    const subject = draftSubject(record.name, discardRemoves(record.draft));
    askDiscard(record.draft, { subject, undoable: false }, () => {
      save({
        next: (plan) => withRecord(plan, type, record.id, discarded),
        save: async () =>
          planSaved(await discardRecordDraft({ type, id: record.id })),
        failure: `Fathom could not discard the draft of ${record.name}.`,
        onSaved: (changeSetId, before) => {
          undoable(null, before);
          if (changeSetId !== null) notifySuccess(discardedWords(subject));
        },
      });
    });
  };

  const changeReason = (
    featureId: string,
    proposal: Proposal,
    removalReason: string | null,
  ) => {
    const features = namesOf((plan as ProjectPlan).features, [featureId]);
    save({
      next: (plan) =>
        withRecord(plan, "proposal", proposal.id, (shown) => ({
          ...shown,
          removalReasons: withRemovalReason(
            proposal.removalReasons,
            featureId,
            removalReason,
          ),
        })),
      save: async () =>
        planSaved(
          await changeRemovalReason(featureId, proposal.id, { removalReason }),
        ),
      failure: `Fathom could not change the reason for removing ${allOf(features)} from ${proposal.name}. Try again in a moment.`,
      onSaved: undoable,
    });
  };

  const resubmit = (type: PlanRecordKind, record: PlanRecord) => {
    save({
      next: (plan) => withRecord(plan, type, record.id, draftSentAgain),
      save: async () =>
        planSaved(await resubmitRecordDraft({ type, id: record.id })),
      failure: `Fathom could not send the draft of ${record.name} for approval again.`,
      onSaved: undoable,
    });
  };

  function actionsFor<Rec extends PlanRecord, Request>(
    type: PlanRecordKind,
  ): RecordActions<Rec, PlanChange, Request> {
    return {
      add: (added, onAdded, onFailed, onRefused) => {
        save({
          next: (plan) =>
            withAdded(
              plan,
              type,
              added.map(({ id, request }) =>
                adding(type, id, request as CellChange),
              ),
            ),
          save: async () => {
            const answer = await operationsOf(type).add(
              added.map(({ request }) => request),
            );
            onAdded(answer.ids);
            return planSaved(answer);
          },
          failure: `Fathom could not add ${allOf(
            added.map(({ request }) => (request as { name: string }).name),
          )}. Try again in a moment.`,
          onFailed,
          onRefused,
          onSaved: undoable,
        });
      },
      update: (record, change, saving) => {
        save({
          next: (plan) => withRecordChange(plan, type, record.id, change),
          save: async () =>
            planSaved(await operationsOf(type).change(record, change)),
          failure: `Fathom could not change ${record.name}.`,
          onSaved: undoOffered(undoable, saving),
        });
      },
      decide,
      remove: (record) => {
        save({
          next: (plan) => withRecord(plan, type, record.id, removing),
          save: async () => planSaved(await operationsOf(type).remove(record)),
          failure: `Fathom could not remove ${record.name}.`,
          onSaved: undoable,
        });
      },
      discard: (record) => {
        discard(type, record);
      },
      resubmit: (record) => {
        resubmit(type, record);
      },
      ...noColumnActions,
    };
  }

  const milestoneMenu = (edit: MilestoneMenu["edit"]): MilestoneMenu => ({
    decide: (asking, ref) => {
      decide(asking, { ...noDrafts(), records: [ref] });
    },
    discard: (milestone) => {
      discard("milestone", milestone);
    },
    resubmit: (milestone) => {
      resubmit("milestone", milestone);
    },
    remove: actionsFor<Milestone, MilestoneAdding>("milestone").remove,
    edit,
  });

  return { decide, discard, changeReason, resubmit, actionsFor, milestoneMenu };
}
