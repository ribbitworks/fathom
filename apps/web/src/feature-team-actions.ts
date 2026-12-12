// SPDX-License-Identifier: Apache-2.0

// Saving the changes made to feature teams: adding one, renaming it, choosing its lead, adding and
// removing members, removing it, discarding or resending its draft, and its colour. Each change
// saves as a draft, which can be undone.

import { discardedWords, draftSubject } from "./draft-marks.ts";
import type { FeatureTeam, FeatureTeams } from "@fathom/shared";
import type { FeatureTeamActions, RefusedIn } from "./feature-team-panel.tsx";
import {
  createFeatureTeam,
  deleteFeatureTeam,
  discardFeatureTeamDraft,
  featureTeamsQuery,
  resubmitFeatureTeamDraft,
  setFeatureTeamColour,
  updateFeatureTeam,
  withSavedTeams,
} from "./feature-teams.ts";
import { type Saved, useSaving } from "./saving.ts";
import { useAskDiscard } from "./discard-draft.tsx";
import { discardRemoves } from "./grid-drafts.ts";

export function useFeatureTeamActions(
  // Shows the team just added.
  openTeam: (id: string) => void,
  // While another of the page's dialogs is open, which Cmd+Z leaves alone.
  blocked: boolean,
): FeatureTeamActions {
  const askDiscard = useAskDiscard();
  const {
    save: saving,
    undoable,
    done,
  } = useSaving<FeatureTeams, FeatureTeam>({
    queryKey: featureTeamsQuery.queryKey,
    merge: withSavedTeams,
    removed:
      "Someone else has removed this feature team. The teams have been refreshed.",
    blocked,
  });
  const saveTeam = (
    save: () => Promise<string | null | Saved<FeatureTeam>>,
    failure: string,
    refused?: RefusedIn,
  ) => {
    saving({
      next: (data) => data,
      save,
      failure,
      onRefused: refused?.onRefused,
      onSaved: undoable,
      ...(refused?.about === undefined ? {} : { about: refused.about }),
    });
  };
  return {
    create: (request, refused) => {
      saveTeam(
        async () => {
          const saved = await createFeatureTeam(request);
          openTeam(saved.id);
          return saved;
        },
        `Fathom could not add ${request.name}.`,
        { onRefused: refused },
      );
    },
    rename: (team, name) => {
      saveTeam(
        () => updateFeatureTeam(team.id, { name }),
        `Fathom could not rename ${team.name}.`,
      );
    },
    lead: (team, leadId, from, refused) => {
      saveTeam(
        () =>
          updateFeatureTeam(team.id, {
            leadId,
            ...(from === undefined ? {} : { from }),
          }),
        `Fathom could not change the lead of ${team.name}.`,
        refused,
      );
    },
    members: (team, { add, remove }, from, refused) => {
      saveTeam(
        () =>
          updateFeatureTeam(team.id, {
            add,
            remove,
            ...(from === undefined ? {} : { from }),
          }),
        `Fathom could not change the members of ${team.name}.`,
        refused,
      );
    },
    removeTeam: (team) => {
      saveTeam(
        () => deleteFeatureTeam(team.id),
        `Fathom could not remove ${team.name}.`,
      );
    },
    discard: (team) => {
      const subject = draftSubject(team.name, discardRemoves(team.draft));
      askDiscard(team.draft, { subject, undoable: true }, () => {
        saving({
          next: (data) => data,
          save: () => discardFeatureTeamDraft(team.id),
          failure: `Fathom could not discard the draft of ${team.name}.`,
          onSaved: (changeSetId, before) => {
            done(discardedWords(subject), changeSetId, before);
          },
        });
      });
    },
    resubmit: (team) => {
      saveTeam(
        () => resubmitFeatureTeamDraft(team.id),
        `Fathom could not send the draft of ${team.name} for approval again.`,
      );
    },
    colour: (team) => (colour) => setFeatureTeamColour(team.id, colour),
  };
}
