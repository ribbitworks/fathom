// SPDX-License-Identifier: Apache-2.0

// Drafts on the Lists page: the tint of a row with a draft, a draft shown before the server has
// saved it, and the menu of a list's drafts, its own and that of its choices' order.

import { allOf } from "@fathom/shared";
import type { Choice, List } from "@fathom/shared";
import { Menu } from "@mantine/core";
import {
  MenuDraftLines,
  MenuTitle,
  UnpublishedNote,
} from "./draft-details.tsx";
import { decidable, type DraftSelection, noDrafts } from "./drafts.ts";
import { canPublish, draftOffer, offersDraft } from "./menu-offer.ts";
import { makerNames } from "./names.ts";
import type { GridDraft } from "./record-table.ts";
import { withRetiring } from "./lists.ts";
import { recordTableClasses } from "./page-styles.ts";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { DecideItems } from "./row-menus.tsx";
import {
  discardWords,
  type DraftLike,
  partsMark,
  submitWords,
  tintsBeside,
} from "./draft-marks.ts";

// What can be done with drafts on the Lists page; each names the draft it acts on.
export interface ListDraftActions {
  discard: (what: DraftOn) => void;
  resubmit: (what: DraftOn) => void;
  // Submits the user's own private draft, with what goes with it, where it can be.
  publish?: ((what: DraftOn) => void) | undefined;
  // Asks before approving or rejecting, naming any other drafts included.
  decide: (asking: "approve" | "reject", what: DraftOn) => void;
}

// A draft on the Lists page: a list's own, one of its choices', or that of its choices' order.
export type DraftOn =
  | { kind: "list"; list: List }
  | { kind: "choice"; list: List; choice: Choice }
  | { kind: "order"; list: List };

// The drafts a draft on the Lists page names, to approve or reject.
export function selectionOf(what: DraftOn): DraftSelection {
  return {
    ...noDrafts(),
    lists: what.kind === "list" ? [what.list.id] : [],
    choices: what.kind === "choice" ? [what.choice.id] : [],
    orders: what.kind === "order" ? [what.list.id] : [],
  };
}

// The name of a draft on the Lists page, as notifications say it.
export function draftName(what: DraftOn): string {
  if (what.kind === "choice") return what.choice.label;
  return what.kind === "order"
    ? `the order of ${what.list.name}`
    : what.list.name;
}

// The classes of a row with a draft: tinted as its dot is, while drafts are shown beside live and the
// draft isn't private, and struck through once a draft removes it. Shown alone, drafts or live rows
// are left untinted, so the view stays clean while its dots still show the changes.
export function draftRowClass(
  draft:
    | (Partial<Pick<DraftLike, "state" | "unpublished">> & { action: string })
    | undefined,
  besideLive = true,
): string {
  if (draft === undefined) return "";
  const tinted = besideLive && tintsBeside(draft);
  return [
    tinted ? recordTableClasses.draftRow : "",
    tinted && draft.state === "rejected" ? recordTableClasses.rejectedRow : "",
    draft.action === "deleted" ? recordTableClasses.removedRow : "",
  ].join(" ");
}

// A list or choice as a change makes it before the server has saved it: its draft waits for
// approval, and changes the fields given, beside those it changed already, or removes it.
export function drafting<Record extends Choice | List>(
  record: Record,
  changed: readonly string[],
  action?: "deleted",
): Record {
  const draft = record.draft;
  return {
    ...record,
    draft: {
      action: action ?? draft?.action ?? "changed",
      changed:
        action === undefined
          ? [...new Set([...(draft?.changed ?? []), ...changed])]
          : [],
      live: draft?.live ?? {},
      state: "waiting",
      madeBy: draft?.madeBy ?? null,
      madeAt: draft?.madeAt ?? null,
    },
  };
}

// The choices a draft of a list's order moves, each with its place in the live order, counted from
// one: those outside the longest run of choices still in their live order, so moving one choice
// marks only that choice.
export function movedChoices(list: List): Map<string, number> {
  if (list.orderDraft === undefined) return new Map();
  return movedKeys(
    list.orderDraft.live,
    list.choices.map(({ id }) => id),
  );
}

// The records an order moves, by key, each with its place in the live order, counted from one:
// those outside the longest run still in their live order, so moving one marks only that one.
function movedKeys(
  live: readonly string[],
  now: readonly string[],
): Map<string, number> {
  const moved = new Map<string, number>();
  const shown = now.filter((key) => live.includes(key));
  const places = shown.map((key) => live.indexOf(key));
  // For each, the longest run in live order that ends with it, and the one before it in that run;
  // orders are short, so each is compared with every one before it.
  const runs: { length: number; before: number }[] = [];
  places.forEach((place, at) => {
    let best = { length: 1, before: -1 };
    places.slice(0, at).forEach((earlier, from) => {
      const run = (runs.at(from) as { length: number }).length;
      if (earlier < place && run + 1 > best.length) {
        best = { length: run + 1, before: from };
      }
    });
    runs.push(best);
  });
  const kept = new Set<number>();
  let at = -1;
  let longest = 0;
  runs.forEach((run, index) => {
    if (run.length > longest) {
      longest = run.length;
      at = index;
    }
  });
  while (at !== -1) {
    kept.add(at);
    at = (runs.at(at) as { before: number }).before;
  }
  shown.forEach((key, index) => {
    if (!kept.has(index)) moved.set(key, live.indexOf(key) + 1);
  });
  return moved;
}

// A place in words, such as "3rd".
export function ordinal(place: number): string {
  const tens = place % 100;
  const units = place % 10;
  let suffix = "th";
  if (tens < 11 || tens > 13) {
    if (units === 1) suffix = "st";
    else if (units === 2) suffix = "nd";
    else if (units === 3) suffix = "rd";
  }
  return `${String(place)}${suffix}`;
}

// The mark beside a list on the Lists page. A list drafted to be added or removed shows that
// draft's mark. Otherwise the mark says whether anything in it, the list itself, its choices, or
// their order, still waits for approval, as "Draft: reordered" when only the order does; it is red
// only once everything drafted in it was rejected. Drafts applied leaves rejected drafts out, as it
// shows them taken back.
export function listMark(
  list: List,
  leaveOutRejected = false,
): DraftLike | undefined {
  const counted = (draft: DraftLike | undefined): draft is DraftLike =>
    draft !== undefined && !(leaveOutRejected && draft.state === "rejected");
  const own = counted(list.draft) ? list.draft : undefined;
  if (own?.action === "created" || own?.action === "deleted") return own;
  if (own?.state === "waiting") {
    const retiring = withRetiring({ ...list, draft: own });
    if (retiring.retiring !== undefined) return retiring;
  }
  const found: (DraftLike | undefined)[] = [
    own,
    ...list.choices.map(({ draft }) => draft),
    list.orderDraft,
  ];
  const drafts = found.filter(counted);
  const waiting = drafts.filter(({ state }) => state === "waiting");
  // A new order alone, waiting or rejected, is marked as one, so its words say reordered.
  const orderAlone =
    waiting.length > 0
      ? waiting.length === 1 && waiting[0] === list.orderDraft
      : drafts.length === 1 && drafts[0] === list.orderDraft;
  return orderAlone && list.orderDraft !== undefined
    ? { state: list.orderDraft.state }
    : partsMark(found, leaveOutRejected);
}

// The mark of a list's choices and their order where a rejection gave the user's own changes to them
// back: theirs alone to act on, it stands over others' waiting drafts. Undefined where none came back.
export function marksOwnRejected(list: List): DraftLike | undefined {
  const own = <Draft extends DraftLike>(draft: Draft | undefined) =>
    draft?.unpublished === true ? draft : undefined;
  const mark = listMark({
    ...list,
    draft: undefined,
    choices: list.choices.map((choice) => ({
      ...choice,
      draft: own(choice.draft),
    })),
    orderDraft: own(list.orderDraft),
  });
  return mark?.state === "rejected" ? mark : undefined;
}

// How a menu submits the user's own private draft on the Lists page, or undefined where it can't.
export function publishing(
  actions: Pick<ListDraftActions, "publish">,
  draft: Pick<GridDraft, "unpublished" | "saving">,
  what: DraftOn,
): (() => void) | undefined {
  const { publish } = actions;
  return publish !== undefined && canPublish(draft)
    ? () => {
        publish(what);
      }
    : undefined;
}

// The menu of a list's drafts, beside its name in the panel, laid out as a record's menu on the
// People page: a short section for the list's own draft and one for a new order of its choices,
// each with its mark, who made it, any reason it was rejected, and what the user may do with it.
export function ListDraftMenu({
  list,
  orderWaits,
  canEdit,
  canApprove,
  canApproveOrder,
  actions,
}: {
  list: List;
  // Whether the new order waits for a rejected draft it depends on, so cannot be approved yet.
  orderWaits: boolean;
  canEdit: boolean;
  // Whether the user may decide the list's own draft, and the new order of its choices.
  canApprove: boolean;
  canApproveOrder: boolean;
  actions: ListDraftActions;
}) {
  const { draft, orderDraft } = list;
  const on = { kind: "list" as const, list };
  const order = { kind: "order" as const, list };
  return (
    <PanelMoreMenu label={`Drafts of ${list.name}`}>
      <MenuTitle>{list.name}</MenuTitle>
      {draft && (
        <>
          <MenuDraftLines
            draft={withRetiring({ ...list, draft })}
            lines={[[madeWords(draft)]]}
            divider={false}
          />
          {draft.unpublished === true && <UnpublishedNote />}
          <DraftItems
            canEdit={canEdit}
            canApprove={canApprove && decidable(list)}
            othersApprove={draft.needsOtherApprover === true}
            rejected={draft.state === "rejected"}
            discardable={draft.discardable === true}
            unpublished={draft.unpublished === true}
            discard={discardWords(draft)}
            onApprove={() => {
              actions.decide("approve", on);
            }}
            onReject={() => {
              actions.decide("reject", on);
            }}
            onPublish={publishing(actions, draft, on)}
            onResubmit={() => {
              actions.resubmit(on);
            }}
            onDiscard={() => {
              actions.discard(on);
            }}
          />
        </>
      )}
      {orderDraft && (
        <>
          {draft && <Menu.Divider />}
          <MenuDraftLines
            draft={orderDraft}
            lines={[[`Reordered by ${makers(orderDraft)}`]]}
            divider={false}
          />
          {orderDraft.unpublished === true && <UnpublishedNote />}
          <DraftItems
            canEdit={canEdit}
            canApprove={canApproveOrder && decidable({ draft: orderDraft })}
            othersApprove={orderDraft.needsOtherApprover === true}
            rejected={orderDraft.state === "rejected"}
            discardable={orderDraft.discardable === true}
            unpublished={orderDraft.unpublished === true}
            waits={orderWaits}
            discard="Discard new order"
            onApprove={() => {
              actions.decide("approve", order);
            }}
            onReject={() => {
              actions.decide("reject", order);
            }}
            onPublish={publishing(actions, orderDraft, order)}
            onResubmit={() => {
              actions.resubmit(order);
            }}
            onDiscard={() => {
              actions.discard(order);
            }}
          />
        </>
      )}
    </PanelMoreMenu>
  );
}

export const madeVerb = (action: "created" | "changed" | "deleted") => {
  if (action === "created") return "Added";
  return action === "deleted" ? "Removed" : "Changed";
};

// Everyone who changed a draft, since several people's changes to one record make one draft.
export const makers = (draft: Parameters<typeof makerNames>[0]) =>
  allOf(makerNames(draft));

// What a draft does and who made it, such as Added by someone, or Added alone until the server has
// it.
export const madeWords = (
  draft: Parameters<typeof makers>[0] & {
    action: "created" | "changed" | "deleted";
  },
) => {
  const by = makers(draft);
  const verb = madeVerb(draft.action);
  return by === "" ? verb : `${verb} by ${by}`;
};

// What a list's draft menu offers, by the shared rule: a rejected draft is back with its makers,
// until they resubmit it, so it is not decided.
export const draftItemsOffer = ({
  canEdit,
  canApprove,
  rejected,
  discardable,
  unpublished,
  publishable,
}: {
  canEdit: boolean;
  canApprove: boolean;
  rejected: boolean;
  discardable: boolean;
  // Whether it is the user's own unpublished draft.
  unpublished: boolean;
  // Whether it can be published from the menu now.
  publishable: boolean;
}) =>
  draftOffer({
    hasDraft: true,
    rejected,
    unpublished,
    editsDraft: canEdit,
    discardable,
    decides: canApprove && !rejected,
    publishes: publishable,
  });

// What may be done with one draft, in a menu: deciding it, for Approvers, unless it waits for a
// rejected draft it depends on, and resubmitting it once rejected, or discarding it, for those who
// may edit lists.
export function DraftItems({
  canEdit,
  canApprove,
  rejected,
  discardable,
  unpublished,
  waits = false,
  othersApprove = false,
  discard,
  onApprove,
  onReject,
  onPublish,
  onResubmit,
  onDiscard,
}: {
  canEdit: boolean;
  canApprove: boolean;
  rejected: boolean;
  discardable: boolean;
  unpublished: boolean;
  waits?: boolean;
  // Changed by this account, whose role does not let it approve its own drafts.
  othersApprove?: boolean;
  discard: string;
  onApprove: () => void;
  onReject: () => void;
  // Where the user's own private draft can be submitted from the menu.
  onPublish?: (() => void) | undefined;
  onResubmit: () => void;
  onDiscard: () => void;
}) {
  const offer = draftItemsOffer({
    canEdit,
    canApprove,
    rejected,
    discardable,
    unpublished,
    publishable: onPublish !== undefined,
  });
  return (
    <>
      {offersDraft(offer) && <Menu.Divider />}
      {offer.decide && (
        <DecideItems
          approve="Approve…"
          reject="Reject…"
          othersApprove={othersApprove}
          waits={waits}
          onDecide={(asking) => {
            (asking === "approve" ? onApprove : onReject)();
          }}
        />
      )}
      {offer.publish && (
        <Menu.Item onClick={onPublish}>{submitWords}</Menu.Item>
      )}
      {offer.resubmit && <Menu.Item onClick={onResubmit}>Resubmit</Menu.Item>}
      {offer.discard && <Menu.Item onClick={onDiscard}>{discard}</Menu.Item>}
    </>
  );
}
