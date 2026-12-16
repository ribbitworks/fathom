// SPDX-License-Identifier: Apache-2.0

// What a draft changes, field by field, and who changed each field, in words, for the menus and
// details of records with drafts.

import {
  builtInColumnNames,
  builtInFieldNames,
  type ChangedField,
  type ChangeValue,
  type DraftsAsked,
  columnOfComing,
  columnValueMaps,
  comingDayField,
  comingValueField,
  type Field,
  type HeldColumnValues,
  type List,
  type Person,
  type PersonDraft,
} from "@fathom/shared";
import { Menu, type MenuItemProps, Text } from "@mantine/core";
import type { ReactNode } from "react";
import {
  effortInDetail,
  kindOf,
  type LinkableRecords,
} from "./added-columns.ts";
import { cellKinds } from "./cell-kinds.tsx";
import { describeField, setBackPhrase, valueText } from "./changes.ts";
import { makerUnknown, nameAs } from "./names.ts";
import { changeWordClasses } from "./page-styles.ts";
import { type Phrase, PhraseText, phraseText } from "./phrase.tsx";
import { DraftDot } from "./status-mark.tsx";
import { useTurnedOff } from "./turned-off.tsx";
import {
  type DraftLike,
  draftHeading,
  setsBack,
  submitWords,
} from "./draft-marks.ts";
import { useHeldReason } from "./held-context.tsx";
import { type DetailKey } from "./people-rows.ts";
import { linkablePeople } from "./linkable-records.ts";
import { newPersonId, teamsTakenOn } from "./hire-fill.ts";
import { today } from "./today.ts";
import { formatDay } from "./day-formats.ts";

export interface DraftField {
  // The field's key, as the draft names it: a detail's name or a column's identifier.
  key: string;
  field: ChangedField;
  // Its own words, for a line that isn't a field's change, such as what a fill's person leads.
  phrase?: Phrase;
  // Its own words for setting it back, beside its own words.
  setBack?: Phrase;
}

// A draft's field in words, its own where it has them, as the Drafts page shows it.
export const fieldPhrase = ({ field, phrase }: DraftField): Phrase =>
  phrase ?? describeField(field);

// A draft's field in words as a private change sets it back to live.
export const fieldSetBack = (changed: DraftField): Phrase =>
  changed.setBack ?? setBackPhrase(fieldPhrase(changed));

// A person's reporting fields as a draft words them, live and drafted: managers by name, found
// among the people given, so a manager not among them is said to be someone not shown, never none,
// or left unnamed when no people are given.
export const notShown = "Someone not shown in People";

function reportingValues(
  key: string,
  person: Person,
  live: PersonDraft["live"],
  people: readonly Person[] | undefined,
): [ChangeValue, ChangeValue] | undefined {
  switch (key) {
    case "managerId":
      return [
        live.managerId == null || people === undefined
          ? null
          : (people.find(({ id }) => id === live.managerId)?.preferredName ??
            notShown),
        person.manager?.preferredName ?? null,
      ];
    case "managerFrom":
      return [live.managerFrom ?? null, person.managerFrom ?? null];
    case "teamName":
      return [live.teamName ?? null, person.teamName ?? null];
    default:
      return undefined;
  }
}

// A coming value's words and its day, if it has one.
type ComingValue = readonly [words: string, from: string | null | undefined];

// Both days, where a coming value has one on each side and they differ.
const movedDays = (
  [, from]: ComingValue,
  [, to]: ComingValue,
): [from: string, to: string] | undefined =>
  typeof from === "string" && typeof to === "string" && from !== to
    ? [from, to]
    : undefined;

// A replaced plan names its own day, since until then today's value holds.
function comingPhrase(
  name: string,
  from: ComingValue,
  to: ComingValue,
  stays: boolean,
): Phrase {
  const [before, beforeFrom] = from;
  const [after, afterFrom] = to;
  const moved = movedDays(from, to);
  if (stays && moved !== undefined) {
    return [
      { strong: name },
      " ",
      { value: after },
      ` moved from ${moved.map(formatDay).join(" to ")}`,
    ];
  }
  // One side always has a day, since the draft changes when a value comes.
  const day = (afterFrom ?? beforeFrom) as string;
  return [
    { strong: name },
    " from ",
    { value: before },
    `${moved === undefined ? "" : ` on ${formatDay(moved[0])}`} to `,
    { value: after },
    ` on ${formatDay(day)}`,
  ];
}

// Whether the value stays is judged by the values, since two the reader can't see share their words.
function comingChange(
  key: string,
  name: string,
  [before, after]: readonly [string, string],
  stays: boolean,
  liveFrom: string | null | undefined,
  draftedFrom: string | null | undefined,
): DraftField {
  const live = [before, liveFrom] as const;
  const drafted = [after, draftedFrom] as const;
  const [oldValue, newValue] = (stays && movedDays(live, drafted)) || [
    before,
    after,
  ];
  return {
    key,
    field: { field: key, oldValue, newValue },
    phrase: comingPhrase(name, live, drafted, stays),
    setBack: comingPhrase(name, drafted, live, stays),
  };
}

// A change to a person's coming manager in words, as other changes read, with its day after, such as
// Reports to from Lena Fischer to Ana Ruiz on Mar 1, 2027: each side the manager coming then, or
// today's manager when none is.
function comingField(
  person: Person,
  live: PersonDraft["live"],
  people: readonly Person[] | undefined,
): DraftField {
  const nameOf = (id: string | null | undefined) =>
    id == null
      ? "No manager"
      : (people?.find((one) => one.id === id)?.preferredName ?? notShown);
  const current = person.manager?.id;
  const before =
    (typeof live.comingFrom === "string" ? live.comingManagerId : current) ??
    null;
  const after =
    (person.comingFrom === undefined ? current : person.comingManager?.id) ??
    null;
  return comingChange(
    "comingManagerId",
    "Reports to",
    [nameOf(before), nameOf(after)],
    before === after,
    live.comingFrom,
    person.comingFrom,
  );
}

// The coming value each coming day is for, worded alone when a draft moves only the day.
const comingValueOfDay = new Map<
  string,
  "comingManagerId" | "comingPositionId" | "comingIsManager"
>([
  ["comingFrom", "comingManagerId"],
  ["comingPositionFrom", "comingPositionId"],
  ["comingIsManagerFrom", "comingIsManager"],
]);

const datedDayKeys = new Set([
  "positionFrom",
  "isManagerFrom",
  "comingPositionFrom",
  "comingIsManagerFrom",
]);

// A change to a person's coming Position or Has reports in words, as other changes read, with its
// day after, such as Position from Engineer to Senior Engineer on Mar 1, 2027: each side the value
// coming then, or today's when none is.
function comingDetailField(
  key: "comingPositionId" | "comingIsManager",
  person: Person,
  live: PersonDraft["live"],
  lists: readonly List[],
): DraftField {
  const position = key === "comingPositionId";
  const words = (value: unknown) =>
    position
      ? (lists.flatMap(({ choices }) => choices).find(({ id }) => id === value)
          ?.label ?? notShown)
      : value === true
        ? "Yes"
        : "No";
  const now = position ? person.positionId : person.isManager === true;
  const liveFrom = position
    ? live.comingPositionFrom
    : live.comingIsManagerFrom;
  const draftedFrom = position
    ? person.comingPositionFrom
    : person.comingIsManagerFrom;
  // Has reports' none is No.
  const held = (value: unknown) => (position ? value : value === true);
  const before = held(
    typeof liveFrom === "string"
      ? position
        ? live.comingPositionId
        : live.comingIsManager
      : now,
  );
  const after = held(
    draftedFrom === undefined
      ? now
      : position
        ? person.comingPositionId
        : person.comingIsManager,
  );
  // Every built-in column is named.
  const name = builtInColumnNames.get(
    position ? "positionId" : "isManager",
  ) as string;
  return comingChange(
    key,
    name,
    [words(before), words(after)],
    before === after,
    liveFrom,
    draftedFrom,
  );
}

// Values held apart from a record, such as those coming, with every map a record always has.
export const heldValues = (held: HeldColumnValues | undefined) => ({
  ...held,
  values: held?.values ?? {},
  links: held?.links ?? {},
});

// A change to the value coming in a column that changes over time, as a coming Position's reads,
// such as Desk from North 4-12 to North 2 on Mar 1, 2027: each side the value coming then, or
// today's when none is, and None for an empty one. A draft moving only the day says the days, such as
// Desk North 2 moved from Feb 1, 2027 to Mar 1, 2027.
function comingColumnField(
  { id, name }: Field,
  inDetail: (from: PersonDraft["live"]) => ChangeValue,
  person: Person,
  live: PersonDraft["live"],
): DraftField {
  const words = (from: PersonDraft["live"]) =>
    valueText("value", inDetail(from)) ?? "None";
  const dayIn = (days: Record<string, string> | undefined) =>
    new Map(Object.entries(days ?? {})).get(id);
  const liveFrom = dayIn(live.comingValuesFrom);
  const draftedFrom = dayIn(person.comingValuesFrom);
  // The column's value as held in each map, whatever its words.
  const held = (from: HeldColumnValues) =>
    JSON.stringify(
      (["values", ...columnValueMaps] as const).map((map) =>
        new Map<string, unknown>(
          // The map is one of the held values' own.
          // eslint-disable-next-line security/detect-object-injection
          Object.entries(from[map] ?? {}),
        ).get(id),
      ),
    );
  const before =
    liveFrom === undefined ? person : heldValues(live.comingValues);
  const after =
    draftedFrom === undefined ? person : heldValues(person.comingValues);
  return comingChange(
    comingValueField(id),
    name,
    [words(before), words(after)],
    held(before) === held(after),
    liveFrom,
    draftedFrom,
  );
}

// The feature teams a fill has its person lead once approved, by name, judged from the person
// filling it where the people given hold them, as the fill form shows them, and credited as the fill
// is.
function takenOnFields(
  hire: Person,
  people: readonly Person[] | undefined,
): DraftField[] {
  const filler = people?.find(({ id }) => id === hire.filler);
  const leads = teamsTakenOn(
    hire,
    { id: filler?.id ?? newPersonId, startDate: filler?.startDate ?? null },
    today(),
  );
  if (leads.length === 0) return [];
  // The filler's name is marked as a value, as the fill's own line marks it.
  const who: Phrase[number] =
    filler === undefined ? "Person" : { value: filler.preferredName };
  const names = leads.map(({ team }) => team.name);
  return [
    {
      key: "filledBy",
      field: { field: "leads", oldValue: null, newValue: names },
      phrase: [who, " leads ", { value: names.join(", ") }],
      setBack: [who, " no longer leads ", { value: names.join(", ") }],
    },
  ];
}

// What a person's draft changes, field by field, as the change history words it: each built-in
// detail and column, from its live value to the draft's. A draft adding someone does not repeat
// their name.
export function personDraftFields(
  person: Person,
  draft: PersonDraft,
  fields: readonly Field[],
  lists: readonly List[],
  // Absent where the people are not to hand, when an old manager goes unnamed.
  people?: readonly Person[],
  // The records of the other tables a Record column may link to, for a role that sees them.
  linked: LinkableRecords = {},
): DraftField[] {
  // The records a Record column offers, by the table it links to. A change to a column linking to
  // a table whose records weren't read is left out, since they can't be named here.
  const linkedChoices: LinkableRecords = {
    ...linked,
    people: linkablePeople(people ?? [], lists, today()),
  };
  // A column's value in words, read from a person or what a draft holds live; none for a column
  // linking to a table whose records weren't read, since they can't be named here.
  const columnWords = (
    key: string,
  ): ((from: PersonDraft["live"]) => ChangeValue) | undefined => {
    const field = fields.find(({ id }) => id === key);
    // A choice may come from any list, as the column's may have changed.
    const choices =
      field?.linkedTable == null
        ? lists.flatMap((list) => list.choices)
        : linkedChoices[field.linkedTable];
    if (choices === undefined) return undefined;
    const column = { choices };
    const kind = cellKinds[kindOf(field?.type ?? "choice")];
    // An effort is held in hours, in its own map, and shown in them.
    return (from) =>
      field?.type === "effort"
        ? effortInDetail(field, from)
        : kind.inDetail(column, kind.read(from, key));
  };
  return draft.changed.flatMap((key): DraftField[] => {
    // Only a planned hire's draft fills it, naming the person only to those who see them, then the
    // feature teams the person leads, to those who see feature teams.
    if (key === "filledBy") {
      return [
        {
          key,
          field: {
            field: key,
            oldValue: null,
            newValue:
              people?.find(({ id }) => id === person.filler)?.preferredName ??
              null,
          },
        },
        ...takenOnFields(person, people),
      ];
    }
    // A change to the coming manager is one line, named by its day, as is a coming Position's or Has
    // reports'; a dated detail's own day is said with its change.
    const valueKey = comingValueOfDay.get(key);
    if (valueKey !== undefined && !draft.changed.includes(valueKey)) {
      return [
        valueKey === "comingManagerId"
          ? comingField(person, draft.live, people)
          : comingDetailField(valueKey, person, draft.live, lists),
      ];
    }
    if (datedDayKeys.has(key) || comingValueOfDay.has(key)) return [];
    if (key === "comingPositionId" || key === "comingIsManager") {
      return [comingDetailField(key, person, draft.live, lists)];
    }
    // Next change follows from the days the draft changes, which name it.
    if (key === "nextChange") return [];
    if (key === "comingManagerId") {
      return [comingField(person, draft.live, people)];
    }
    const reporting = reportingValues(key, person, draft.live, people);
    if (reporting !== undefined) {
      const [oldValue, newValue] = reporting;
      return [
        {
          key,
          field: {
            field: key,
            oldValue: draft.action === "created" ? null : oldValue,
            newValue,
          },
        },
      ];
    }
    if (key === "positionId" || key === "stateId") {
      const labelOf = (id: string | undefined) =>
        lists
          .flatMap(({ choices }) => choices)
          .find((choice) => choice.id === id)?.label ?? null;
      return [
        {
          key,
          field: {
            field: key,
            oldValue:
              draft.action === "created"
                ? null
                : labelOf(
                    key === "positionId"
                      ? draft.live.positionId
                      : draft.live.stateId,
                  ),
            newValue: labelOf(
              key === "positionId" ? person.positionId : person.stateId,
            ),
          },
        },
      ];
    }
    if (builtInFieldNames.has(key)) {
      if (draft.action === "created" && key === "preferredName") return [];
      const detail = key as DetailKey;
      return [
        {
          key,
          field: {
            field: key,
            // The detail is one of the fixed built-in ones.
            /* eslint-disable security/detect-object-injection */
            oldValue:
              draft.action === "created" ? null : (draft.live[detail] ?? null),
            newValue: person[detail] ?? null,
            /* eslint-enable security/detect-object-injection */
          },
        },
      ];
    }
    // A column's coming value and its day are one line, as a coming Position's are, even for a draft
    // moving only the day.
    const id = columnOfComing(key);
    if (id !== null) {
      if (
        key === comingDayField(id) &&
        draft.changed.includes(comingValueField(id))
      ) {
        return [];
      }
      const field = fields.find((one) => one.id === id);
      const words = columnWords(id);
      return field === undefined || words === undefined
        ? []
        : [comingColumnField(field, words, person, draft.live)];
    }
    const field = fields.find(({ id }) => id === key);
    const words = columnWords(key);
    if (words === undefined) return [];
    const kind = cellKinds[kindOf(field?.type ?? "choice")];
    return [
      {
        key,
        field: {
          field: "value",
          ...(field === undefined ? {} : { column: field.name }),
          oldValue: words(draft.live),
          newValue: words(person),
          ...kind.changeMark?.(draft.live, person, key),
        },
      },
    ];
  });
}

// What a list's or choice's draft changing it changes, field by field, from its live value.
export function configDraftFields(
  draft: { action: string; changed: string[]; live: object },
  now: object,
): DraftField[] {
  if (draft.action !== "changed") return [];
  const live = new Map(Object.entries(draft.live));
  const current = new Map(Object.entries(now));
  return draft.changed.map((key) => ({
    key,
    field: {
      field: key,
      oldValue: (live.get(key) ?? null) as ChangeValue,
      newValue: (current.get(key) ?? null) as ChangeValue,
    },
  }));
}

export interface Credited {
  action?: "created" | "changed" | "deleted";
  madeBy: string | null;
  madeAs?: string | null | undefined;
  editors?: (string | null)[] | undefined;
  changedBy?: Record<string, string | null> | undefined;
  // Set until the server has the draft, before which it has no maker to name.
  saving?: boolean | undefined;
  takesBack?: boolean | undefined;
  setsBack?: boolean | undefined;
  shared?: { action?: string | undefined } | undefined;
}

const nameOf = (name: string | null | undefined) => name ?? "Fathom";

// Who last changed a draft, with the role they acted as.
const makerOf = (draft: Credited) => nameAs(nameOf(draft.madeBy), draft.madeAs);

// Who changed a field of a draft, or, without a record of it, who last changed the draft.
export function changerOf(draft: Credited, key: string): string {
  const by = new Map(Object.entries(draft.changedBy ?? {}));
  return by.has(key) ? nameOf(by.get(key)) : makerOf(draft);
}

// A draft in lines: what it does, or each field it changes, each with who did it.
export function draftLines(
  draft: Credited,
  changed: readonly DraftField[],
): Phrase[] {
  const by = (who: () => string, before = "") =>
    makerUnknown(draft) ? [] : [`${before} by ${who()}`];
  const makers = by(() => makerOf(draft));
  if (draft.action === "created") return [[{ strong: "Added" }, ...makers]];
  if (draft.action === "deleted") return [[{ strong: "Removed" }, ...makers]];
  if (changed.length === 0) {
    return [[{ strong: setsBack(draft) ? "Set back" : "Changed" }, ...makers]];
  }
  return changed.map(({ key, field, phrase }) => [
    ...(phrase ?? (describers.get(key) ?? describeField)(field)),
    ...by(() => changerOf(draft, key), ","),
  ]);
}

function describeFill(field: ChangedField): Phrase {
  return field.newValue === null
    ? [{ strong: "Filled" }]
    : [{ strong: "Filled" }, " with ", { value: String(field.newValue) }];
}

// Fields a draft words in a way of their own, rather than as a change from one value to another.
const describers = new Map<string, (field: ChangedField) => Phrase>([
  ["filledBy", describeFill],
]);

// A line in a menu, such as why the item above it is turned off, which describes that item when
// given its identifier, as ReasonedItem gives it.
export function MenuNote({
  id,
  under = false,
  children,
}: {
  id?: string | undefined;
  // Whether it is the line of the item just above it, so it sits close under that item's words.
  under?: boolean;
  children: ReactNode;
}) {
  return (
    <Text
      id={id}
      fz="xs"
      px="sm"
      pb={4}
      mt={under ? -6 : 0}
      className={changeWordClasses.draftLine}
    >
      {children}
    </Text>
  );
}

// Why a draft can't be decided by this account, or yet, as its menu and its details say it.
export const otherApproverWords = "Needs another approver";
export const waitingWords = "Waits on a rejected draft";
export const waitingSentence = (drafts: number) =>
  drafts === 1
    ? "This draft can't be decided until the rejected draft it waits on is resubmitted."
    : "These drafts can't be decided until the rejected drafts they wait on are resubmitted.";
export const unpublishedWords =
  "Nobody else sees these changes until they're submitted.";

const ItemNote = (props: { id: string; children: ReactNode }) => (
  <MenuNote {...props} under />
);

// A menu's item, turned off while it has a reason, with the reason in a line under it that describes
// it, or while a line elsewhere in the menu, with the identifier given, says why. It is marked turned
// off rather than disabled, since the menu's arrow keys skip disabled items, and a screen reader
// would never reach it to hear why.
export function ReasonedItem({
  reason,
  describedBy,
  onClick,
  className,
  children,
  ...item
}: {
  reason?: string | undefined;
  describedBy?: string | undefined;
  onClick?: () => void;
  children: ReactNode;
} & Omit<MenuItemProps, "children">) {
  const { line, control } = useTurnedOff(reason, ItemNote);
  const reasonId = control["aria-describedby"] ?? describedBy;
  return (
    <>
      <Menu.Item
        {...item}
        {...(reasonId === undefined
          ? { onClick, className }
          : {
              "aria-disabled": true,
              "aria-describedby": reasonId,
              closeMenuOnClick: false,
              className: [changeWordClasses.turnedOffItem, className]
                .filter(Boolean)
                .join(" "),
            })}
      >
        {children}
      </Menu.Item>
      {line}
    </>
  );
}

// Why Approve is turned off: the draft waits on a rejected one, or this account submitted a change to it
// and its role does not let it approve its own.
export const approveTurnedOff = ({
  waits = false,
  othersApprove = false,
}: {
  waits?: boolean;
  othersApprove?: boolean;
}): string | undefined =>
  waits ? waitingWords : othersApprove ? otherApproverWords : undefined;

// Submit for approval… for the user's own draft asked for, turned off, saying why, while another
// account's waiting draft holds it.
export function SubmitItem({
  asked,
  onClick,
}: {
  asked: DraftsAsked;
  onClick: () => void;
}) {
  return (
    <ReasonedItem reason={useHeldReason()?.(asked)} onClick={onClick}>
      {submitWords}
    </ReasonedItem>
  );
}

// In the menu of a record whose draft holds the user's own unpublished changes, which nobody can
// approve until they publish them.
export function UnpublishedNote() {
  return <MenuNote>{unpublishedWords}</MenuNote>;
}

// The name at the top of a record's menu, set apart from what follows it.
export function MenuTitle({ children }: { children: ReactNode }) {
  return (
    <>
      <Menu.Label className={changeWordClasses.menuTitle}>
        {children}
      </Menu.Label>
      <Menu.Divider />
    </>
  );
}

// A draft's section at the top of a record's menu: its mark, red once rejected, then why it was
// rejected, then its lines, such as what it changes and who changed it.
export function MenuDraftLines({
  draft,
  lines,
  divider = true,
}: {
  draft: DraftLike;
  lines: readonly Phrase[];
  // Set apart from the items after them, when there are any.
  divider?: boolean;
}) {
  return (
    <>
      <Menu.Label className={changeWordClasses.draftHeading}>
        <DraftDot draft={{ ...draft, reason: undefined }} />
        {draftHeading({ ...draft, reason: undefined })}
      </Menu.Label>
      {draft.state === "rejected" && draft.reason !== undefined && (
        <Text
          fz="xs"
          px="sm"
          pb={4}
          className={changeWordClasses.rejectedReason}
        >
          Reason: {draft.reason}
        </Text>
      )}
      {lines.map((line) => (
        <Text
          key={phraseText(line)}
          fz="xs"
          px="sm"
          pb={4}
          className={changeWordClasses.draftLine}
        >
          <PhraseText phrase={line} />
        </Text>
      ))}
      {divider && <Menu.Divider />}
    </>
  );
}
