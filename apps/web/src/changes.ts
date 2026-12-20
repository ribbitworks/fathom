// SPDX-License-Identifier: Apache-2.0

// The change history, through the server's API, a page of change sets at a time, and how each is
// put in words: a sentence for each record it changed, such as "changed the list Sites" or "drafted
// changes to Fictional Person", and what changed in it, such as "Name from Sites to Locations".

import {
  allOf,
  anyCycleField,
  builtInFieldNames,
  type ChangedField,
  classNames,
  type ChangedRecord,
  type ChangedRecordKind,
  linkedTablePolicies,
  type ChangeEntry,
  changeHistorySchema,
  type ChangeKind,
  type ChangeValue,
  linkedTableSchema,
  meaningName,
  meaningSchema,
  percentSettingFields,
  planColumnKinds,
  planColumnNames,
  planIdNames,
  planningSettingNames,
  projectSubjects,
  recordSearchText,
  tierSchema,
  type ViewScope,
  viewScopeSchema,
  type Weekday,
  weekdayNames,
  weekdaySchema,
  weekdayShortNames,
  featureTeamColumnNames,
  releaseColumnNames,
  scheduleColumnNames,
  changePartField,
} from "@fathom/shared";
import { infiniteQueryOptions, keepPreviousData } from "@tanstack/react-query";
import { getJson } from "./api.ts";
import { type Phrase, phraseText } from "./phrase.tsx";
import { effortColumnUnits } from "./effort.ts";
import { unitAmountWords } from "./table-view.ts";
import { wordsOf } from "./day-formats.ts";
import { count, decimal, percentage } from "./numbers.ts";
import { nameAs } from "./names.ts";
import { colourName } from "./releases.ts";

// The change history holding every word of a search, if any, a page at a time.
export const changesQuery = (search: string) =>
  infiniteQueryOptions({
    queryKey: ["changes", search],
    queryFn: async ({ pageParam }: { pageParam: string | null }) => {
      const query = new URLSearchParams({
        ...(pageParam === null ? {} : { before: pageParam }),
        ...(search.trim() === "" ? {} : { search }),
      }).toString();
      return getJson(
        query === "" ? "/api/changes" : `/api/changes?${query}`,
        changeHistorySchema,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
    // The entries already shown stay while a changed search is read.
    placeholderData: keepPreviousData,
  });

// Who saved a change set, with the role they acted as: a user, or Fathom itself, as for the seed
// data.
export function madeByName({ madeBy, madeAs }: ChangeEntry): string {
  return madeBy === null ? "Fathom" : nameAs(madeBy, madeAs);
}

const scopeNames: Record<ViewScope, string> = {
  personal: "Private",
  shared: "Shared",
};

const fieldNames = new Map([
  ["name", "Name"],
  ["label", "Name"],
  ["description", "Description"],
  ["visibility", "Class"],
  ["retired", "Retired"],
  ["listId", "List"],
  ["linkedTable", "Table"],
  ["multiple", "Several choices"],
  ["required", "Required"],
  ["order", "Place"],
  ["definition", "View settings"],
  ["scope", "Who sees it"],
  ["rejected", "Reason"],
  ["startsOn", "From"],
  ["length", "Length"],
  ["unit", "Unit"],
  ["calculation", "Calculation"],
  ["lookupVia", "Record column"],
  ["lookupShows", "Shows"],
  ["naming", "Names"],
  ["firstCycle", "First cycle"],
  ["lastCycle", "Last cycle"],
  ["colour", "Colour"],
  ["note", "Note"],
  ["meaning", "Meaning"],
  ["weight", "Weight"],
  // A planned hire's ID, start date, and the person who filled it.
  ["requisition", "ID"],
  ["temporaryNumber", "ID"],
  ["targetDate", "Start"],
  ["filledBy", "Filled by"],
  // A feature team's lead and members, and the day its lead changes.
  ["leadId", featureTeamColumnNames.leadId],
  ["members", "Members"],
  ["leadFrom", "Date the feature lead changes"],
  ["hireLeadFrom", "Date the feature lead changes"],
  ...Object.entries(planningSettingNames),
  ["removalReasons", "Reasons for removing features"],
  ["externalId", "ID"],
  ["startStreamId", "Start schedule"],
  ["targetStreamId", "Target schedule"],
  ["streamId", releaseColumnNames.schedule],
  ["shipsOn", releaseColumnNames.shipsOn],
  ["cyclesUntil", "Cycles until"],
  ["endsOn", scheduleColumnNames.endsOn],
  ["personId", "Person"],
  ["plannedHireId", "Planned hire"],
  ["featureId", "Feature"],
  ["activityId", "Activity"],
  ["months", "Months"],
]);

const planFieldNames: ReadonlyMap<string, string> = new Map(
  Object.entries(planColumnNames),
);

const planIdNameOf: ReadonlyMap<string, string> = new Map(
  Object.entries(planIdNames),
);

// The fields of each of the plan's kinds of record, named as its table's columns are.
const kindFieldNames = new Map(
  planColumnKinds.map((kind): [string, ReadonlyMap<string, string>] => {
    const idName = planIdNameOf.get(kind);
    return [
      kind,
      new Map([
        ...planFieldNames,
        ...(idName === undefined ? [] : [["externalId", idName] as const]),
      ]),
    ];
  }),
);

export function fieldName(
  { field, column }: ChangedField,
  kind?: string,
): string {
  const columnName = column ?? "A removed column";
  // A value in a column, or a line of a change split into several, such as a month an allocation's
  // change gives another percentage, is named by its column.
  if (field === "value" || field === changePartField) return columnName;
  if (field === "valueFrom") return `${columnName} since`;
  return (
    kindFieldNames.get(kind ?? "")?.get(field) ??
    builtInFieldNames.get(field) ??
    fieldNames.get(field) ??
    planFieldNames.get(field) ??
    field
  );
}

// A value in words, or null when there is none.
export function valueText(field: string, value: ChangeValue): string | null {
  if (
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((one) => valueWords.get(field)?.(one) ?? one).join(", ");
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return valueWords.get(field)?.(value) ?? value;
}

// The fields that hold a day or a month, as valueInWords words each, and those holding a cycle; anything else they
// hold is shown as recorded. Others, such as a name or an ID, show as typed even when they look like
// one, such as a release named 2027-02.
const dayFields = [
  "startDate",
  "endDate",
  "managerFrom",
  "positionFrom",
  "isManagerFrom",
  "valueFrom",
  "leadFrom",
  "hireLeadFrom",
  "targetDate",
  "startsOn",
  "endsOn",
  "shipsOn",
  "cyclesUntil",
  "date",
];
const monthFields = ["neededBy", "startMonth", "expected", "disbandedFrom"];

const weekdayWords =
  (names: Readonly<Record<Weekday, string>>) => (value: string) => {
    const day = weekdaySchema.safeParse(Number(value));
    return day.success ? names[day.data] : undefined;
  };

// How the fields whose values need words of their own put them, or nothing for a value they do not
// know, which shows as recorded.
const valueWords = new Map<string, (value: string) => string | undefined>([
  [
    "scope",
    (value) => {
      const scope = viewScopeSchema.safeParse(value);
      return scope.success ? scopeNames[scope.data] : undefined;
    },
  ],
  [
    "visibility",
    (value) => {
      const tier = tierSchema.safeParse(value);
      return tier.success ? classNames[tier.data] : undefined;
    },
  ],
  [
    "linkedTable",
    (value) => {
      const table = linkedTableSchema.safeParse(value);
      return table.success ? linkedTablePolicies[table.data].name : undefined;
    },
  ],
  [
    "meaning",
    (value) => {
      const meaning = meaningSchema.safeParse(value);
      return meaning.success ? meaningName(meaning.data) : undefined;
    },
  ],
  ["weight", (value) => decimal(Number(value))],
  ...dayFields.map((field) => [field, wordsOf("day")] as const),
  ...monthFields.map((field) => [field, wordsOf("month")] as const),
  // The server names a cycle where its schedule's patterns do, and sends the day it starts otherwise.
  ...[...anyCycleField].map((field) => [field, wordsOf("cycle")] as const),
  ["workingDays", weekdayWords(weekdayShortNames)],
  ["weekStartsOn", weekdayWords(weekdayNames)],
  [
    "estimateHours",
    (value) => unitAmountWords(value, Number(value), effortColumnUnits[0]),
  ],
  ...percentSettingFields.map(
    (field) => [field, (value: string) => percentage(Number(value))] as const,
  ),
]);

// The files a change added and removed, such as "Attachments added: Survey.pdf; Attachments removed:
// Flow.pdf", since listing them all before and after hides the one that changed.
function filesChangedPhrase(
  name: Phrase[number],
  files: ChangedField["files"],
): Phrase | undefined {
  const parts = (
    [
      ["added", files?.added ?? []],
      ["removed", files?.removed ?? []],
    ] as const
  ).filter(([, names]) => names.length > 0);
  if (parts.length === 0) return undefined;
  return parts.flatMap(([how, names], at) => [
    ...(at === 0 ? [] : ["; "]),
    name,
    ` ${how}: `,
    { value: names.join(", ") },
  ]);
}

// A planned hire's fill: the person filling it, named straight after Filled by, or the fill alone
// where the reader isn't told who, and a fill taken back with who it named.
function fillPhrase(before: string | null, after: string | null): Phrase {
  if (after !== null) {
    const was = before === null ? [] : [", was ", { value: before }];
    return [{ strong: "Filled by" }, " ", { value: after }, ...was];
  }
  return before === null
    ? [{ strong: "Filled" }]
    : [{ strong: "Fill" }, " taken back, was ", { value: before }];
}

// Whether a field is a release's colour, which is named as it is drawn, the default included.
const releaseColour = (field: string, kind: string | undefined) =>
  kind === "release" && field === "colour";

// What changed in one field of a record of the kind given, such as "Name from Sites to Locations"
// or "Description filled in: Offices", with the field and its values marked. A value emptied says
// what it was the same way, as in "Description emptied, was Offices".
export function describeField(change: ChangedField, kind?: string): Phrase {
  const name = { strong: fieldName(change, kind) };
  if (
    releaseColour(change.field, kind) &&
    (change.oldValue !== null || change.newValue !== null)
  ) {
    // A release always shows a colour, so going to or from the default is a change between two.
    return [
      name,
      " from ",
      { value: colourName(change.oldValue) },
      " to ",
      { value: colourName(change.newValue) },
    ];
  }
  const filesPhrase = filesChangedPhrase(name, change.files);
  if (filesPhrase !== undefined) return filesPhrase;
  const before = valueText(change.field, change.oldValue);
  const after = valueText(change.field, change.newValue);
  if (change.field === "filledBy") return fillPhrase(before, after);
  // A view's filters and sort are not shown, and nor is a value whose names are gone.
  if (before === null && after === null) return [name, " changed"];
  if (before === null) return [name, " filled in: ", { value: String(after) }];
  if (after === null) return [name, " emptied, was ", { value: before }];
  return [name, " from ", { value: before }, " to ", { value: after }];
}

const opposites = new Map([
  [" filled in: ", " emptied, was "],
  [" emptied, was ", " filled in: "],
  [" added: ", " removed: "],
  [" removed: ", " added: "],
]);

const isCredit = (part: Phrase[number]): boolean =>
  typeof part === "string" && part.startsWith(" (");

// A change as setting it back makes it, so "Name from Sites to Locations" is "Name from Locations to
// Sites", without who made the change set back.
export function setBackPhrase(phrase: Phrase): Phrase {
  const said = phrase.filter((part) => !isCredit(part));
  const lead = phraseText(said.slice(0, 1));
  if (lead === "Filled by")
    return [{ strong: "Fill" }, " taken back, was ", ...said.slice(2, 3)];
  if (lead === "Filled") return [{ strong: "Fill" }, " taken back"];
  if (said[1] === " from " && said[3] === " to ") {
    const [name, from, before, to, after, ...rest] = said;
    return [name, from, after, to, before, ...rest] as Phrase;
  }
  return said.map((part) =>
    typeof part === "string" ? (opposites.get(part) ?? part) : part,
  );
}

// A field's value in a record of the kind given being added or removed, such as "Members Avery,
// Blake", or nothing when it has none.
export function describeAdded(
  change: ChangedField,
  kind?: string,
): Phrase | undefined {
  const { field, newValue } = change;
  const text =
    releaseColour(field, kind) && newValue !== null
      ? colourName(newValue)
      : valueText(field, newValue);
  return text === null
    ? undefined
    : [{ strong: fieldName(change, kind) }, " ", { value: text }];
}

export const describeValue = (
  field: string,
  value: ChangeValue,
  kind?: string,
): Phrase | undefined =>
  describeAdded({ field, oldValue: null, newValue: value }, kind);

// The class of a list or column being added, such as "Class Personal", or nothing for General,
// which has no mark.
export function addedClass(visibility: ChangeValue | undefined): Phrase[] {
  if (visibility === undefined || visibility === "general") return [];
  const line = describeValue("visibility", visibility);
  return line === undefined ? [] : [line];
}

const classedKinds = new Set(["list", "field"]);

// Each kind of record, as a sentence names it, such as "the choice North in Sites": its name and
// the name of the record it belongs to, if any.
type Naming = (called: string, record: ChangedRecord) => string;

const namings: Record<ChangedRecordKind, Naming> = {
  person: (_called, { name }) => name ?? "a person",
  list: (called) => `the list ${called}`,
  "list-item": (called, { list }) =>
    list === null ? `the choice ${called}` : `the choice ${called} in ${list}`,
  field: (called) => `the column ${called}`,
  "choice-order": (called) => `the order of ${called}`,
  "saved-view": (called) => `the view ${called}`,
  "release-stream": (called) => `the schedule ${called}`,
  "cycle-pattern": (_called, { list }) =>
    list === null ? "a schedule's cycles" : `the cycles of ${list}`,
  release: (called, { list }) =>
    list === null
      ? `the release ${called}`
      : `the release ${called} in ${list}`,
  feature: (called) => projectSubjects.feature(called),
  "planned-hire": (_called, { name }) =>
    name === null ? "a planned hire" : `the planned hire ${name}`,
  "feature-team": (called) => `the feature team ${called}`,
  "planning-settings": () => "the planning settings",
  customer: (called) => projectSubjects.customer(called),
  project: (called) => projectSubjects.project(called),
  proposal: (called) => projectSubjects.proposal(called),
  milestone: (called, { list }) =>
    list === null
      ? `the milestone ${called}`
      : projectSubjects.milestone(called, list),
  activity: (called) => `the activity ${called}`,
  allocation: (_called, { name }) =>
    name === null ? "an allocation" : `the allocation of ${name}`,
  message: (called, { list }) =>
    list === null
      ? `a message on ${called}`
      : `a message on ${called}, in ${list}`,
  "private-page": (called) => `the private page ${called}`,
  "private-column": (called, { list }) =>
    list === null ? `the column ${called}` : `the column ${called} on ${list}`,
  "private-row": (_called, { list }) =>
    list === null ? "a row" : `a row on ${list}`,
};

const namingOf = new Map<string, Naming>(Object.entries(namings));

// The record, as a sentence names it, or generally for a kind this version doesn't know.
function thing(record: ChangedRecord): string {
  const naming = namingOf.get(record.kind);
  return naming === undefined
    ? "a record"
    : naming(record.name ?? "without a name", record);
}

// The choice that moved between two orders of a list's choices, and the one it now follows, if it
// is the only one that moved.
function movedChoice(
  before: ChangeValue,
  after: ChangeValue,
): { choice: string; follows: string | null } | null {
  if (!Array.isArray(before) || !Array.isArray(after)) return null;
  for (const choice of after) {
    const without = (order: string[]) =>
      order.filter((other) => other !== choice).join("\u0000");
    if (without(before) === without(after) && before.join() !== after.join()) {
      const at = after.indexOf(choice);
      return { choice, follows: at === 0 ? null : (after[at - 1] as string) };
    }
  }
  return null;
}

export interface RecordWords {
  // What was done, after the name of who did it, such as "changed the list Sites".
  sentence: string;
  // What changed in the record, if more than the sentence says, such as "Name from A to B".
  details: Phrase[];
  // For several records added or deleted together, their names, such as each person pasted.
  names?: string[];
  // What a search looks in for the line, beyond its words: the records' names and values as the
  // server searches them.
  searched: string;
  // A message's words, shown under the line, and which message they are, such as "a message on
  // Offline Sync".
  words?: { text: string; of: string };
}

// How several records of a kind are counted, such as "3 people".
const plurals = new Map<string, string>(
  Object.entries({
    person: "people",
    list: "lists",
    "list-item": "choices",
    field: "columns",
    "choice-order": "orders of choices",
    "saved-view": "views",
    "release-stream": "schedules",
    "cycle-pattern": "changes of cycles",
    release: "releases",
    feature: "features",
    "planned-hire": "planned hires",
    "feature-team": "feature teams",
    "planning-settings": "changes of the planning settings",
    customer: "customers",
    project: "projects",
    proposal: "proposals",
    milestone: "milestones",
    activity: "activities",
    allocation: "allocations",
    message: "messages",
    "private-page": "private pages",
    "private-column": "columns",
    "private-row": "rows",
  } satisfies Record<ChangedRecordKind, string>),
);

// The kinds of record told of in the line of the record they belong to, when added or removed with
// it, by that record's kind, such as a choice in its list's. Other kinds the server names by what
// they belong to, such as a release by its schedule, keep lines of their own.
const partOf = new Map([
  ["list-item", "list"],
  ["private-column", "private-page"],
  ["private-row", "private-page"],
]);

const counted = (kind: string, total: number) =>
  `${count(total)} ${plurals.get(kind) ?? "records"}`;

const addedOrDeleted = ({ action }: ChangedRecord) =>
  action === "created" || action === "deleted";

// The names of the records given, or none if none has a name.
const namesOf = (records: readonly ChangedRecord[]) =>
  records.every(({ name }) => name === null)
    ? {}
    : { names: records.map(({ name }) => name ?? "unnamed") };

// What was done to a record added or removed, by what the change set did: "added" or "removed" for
// saved changes, and, for drafts, "drafted adding", "approved removing", and so on.
function addedOrRemoved(record: ChangedRecord, kind: ChangeKind): string {
  const added = record.action === "created";
  if (kind === "approval")
    return added ? "approved adding" : "approved removing";
  if (kind === "discard") return "discarded the draft of";
  if (record.draft) return added ? "drafted adding" : "drafted removing";
  return added ? "added" : "removed";
}

// Records of one kind added or deleted together, put in one sentence that names them all, such as
// "added 3 choices to Sites: North, South, East".
function describeGroup(
  records: readonly ChangedRecord[],
  kind: ChangeKind,
): RecordWords {
  const [first] = records as [ChangedRecord];
  const verb = addedOrRemoved(first, kind);
  const lists = new Set(records.map(({ list }) => list));
  const [list] = lists;
  const where =
    partOf.has(first.kind) && lists.size === 1 && list !== null
      ? ` ${first.action === "created" ? "to" : "from"} ${list as string}`
      : "";
  return {
    sentence: `${verb} ${counted(first.kind, records.length)}${where}`,
    details: [],
    ...namesOf(records),
    searched: records.map(recordSearchText).join(" "),
  };
}

// The record added or removed in the same change set that the one given belongs to, if any, as a
// page added with its columns.
const wholeOf = (
  record: ChangedRecord,
  records: readonly ChangedRecord[],
): ChangedRecord | undefined =>
  addedOrDeleted(record) && record.list !== null
    ? records.find(
        (whole) =>
          whole.kind === partOf.get(record.kind) &&
          whole.action === record.action &&
          whole.draft === record.draft &&
          whole.name === record.list,
      )
    : undefined;

// The names a line shows before Show all, so a large paste stays out of the way.
export const shownNames = 10;

// A record added or removed with the records that belong to it, in one sentence, such as "added
// the private page Reading list, with 2 columns (Name, Pages) and a row". A kind counted is named
// after its count, unless none of its records has a name, as rows have none; past shownNames, the
// names go under the line instead, with Show all.
function describeWhole(
  whole: ChangedRecord,
  parts: readonly ChangedRecord[],
  kind: ChangeKind,
): RecordWords {
  const words = describeRecord(whole, kind);
  const kinds = new Map<string, ChangedRecord[]>();
  for (const part of parts) {
    kinds.set(part.kind, [...(kinds.get(part.kind) ?? []), part]);
  }
  const each = [...kinds].map(([partKind, ofKind]) =>
    ofKind.length === 1
      ? {
          thing: thing({ ...(ofKind[0] as ChangedRecord), list: null }),
          names: [],
        }
      : {
          thing: counted(partKind, ofKind.length),
          names: namesOf(ofKind).names ?? [],
        },
  );
  const names = each.flatMap((part) => part.names);
  const inline = names.length <= shownNames;
  const phrases = each.map(({ thing: phrase, names: its }) =>
    inline && its.length > 0 ? `${phrase} (${its.join(", ")})` : phrase,
  );
  return {
    ...words,
    sentence: `${words.sentence}, with ${allOf(phrases)}`,
    ...(inline ? {} : { names }),
    searched: [words.searched, ...parts.map(recordSearchText)].join(" "),
  };
}

// A change set's records in words, with records of one kind added or deleted together put in one
// sentence, where the first of them was.
export function describeEntry(entry: ChangeEntry): RecordWords[] {
  const parts = new Map<ChangedRecord, ChangedRecord[]>();
  const folded = new Set<ChangedRecord>();
  for (const record of entry.records) {
    const whole = wholeOf(record, entry.records);
    if (whole === undefined) continue;
    parts.set(whole, [...(parts.get(whole) ?? []), record]);
    folded.add(record);
  }
  const groups = new Map<string, ChangedRecord[]>();
  const words: (RecordWords | string)[] = [];
  for (const record of entry.records) {
    if (folded.has(record)) continue;
    const ofWhole = parts.get(record);
    if (ofWhole !== undefined) {
      words.push(describeWhole(record, ofWhole, entry.kind));
      continue;
    }
    if (!addedOrDeleted(record) || record.kind === "message") {
      words.push(describeRecord(record, entry.kind));
      continue;
    }
    const key = `${record.kind} ${record.action} ${String(record.draft)}`;
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [record]);
      words.push(key);
    } else {
      group.push(record);
    }
  }
  return words.map((word) => {
    if (typeof word !== "string") return word;
    // Every key pushed names a group made with it.
    const group = groups.get(word) as ChangedRecord[];
    return group.length === 1
      ? describeRecord(group[0] as ChangedRecord, entry.kind)
      : describeGroup(group, entry.kind);
  });
}

// One record's changes in words, and what a search looks in for it.
export function describeRecord(
  record: ChangedRecord,
  kind: ChangeKind = "edit",
): RecordWords {
  return { ...recordWords(record, kind), searched: recordSearchText(record) };
}

// A message posted, edited or deleted, with its words: an edit's new words, or a deletion's last.
function messageWords(record: ChangedRecord): Omit<RecordWords, "searched"> {
  const deleted = record.action === "deleted";
  const words = record.fields.map((body) =>
    deleted ? body.oldValue : body.newValue,
  );
  const verb =
    record.action === "created" ? "posted" : deleted ? "deleted" : "edited";
  return {
    sentence: `${verb} ${thing(record)}`,
    details: [],
    ...(typeof words[0] === "string"
      ? { words: { text: words[0], of: thing(record) } }
      : {}),
  };
}

function recordWords(
  record: ChangedRecord,
  kind: ChangeKind,
): Omit<RecordWords, "searched"> {
  if (record.kind === "message") return messageWords(record);
  const named = thing(record);
  if (record.action === "created" || record.action === "deleted") {
    return {
      sentence: `${addedOrRemoved(record, kind)} ${named}`,
      details:
        record.action === "created" && classedKinds.has(record.kind)
          ? addedClass(
              record.fields.find(({ field }) => field === "visibility")
                ?.newValue,
            )
          : [],
    };
  }
  if (kind === "rejection") {
    const [reason] = record.fields;
    return {
      sentence: `rejected the draft of ${named}`,
      details:
        typeof reason?.newValue === "string"
          ? [[{ strong: "Reason" }, ": ", { value: reason.newValue }]]
          : [],
    };
  }
  if (kind === "discard") {
    return { sentence: `discarded the draft of ${named}`, details: [] };
  }
  if (kind === "resubmission") {
    return {
      sentence: `sent the draft of ${named} for approval again`,
      details: [],
    };
  }
  // A list's choice order changes only as a draft, or when one is approved.
  if (record.kind === "choice-order") {
    const [order] = record.fields as [ChangedField];
    const done = kind === "approval" ? "approved" : "drafted";
    const list = record.name ?? "a list";
    const moved = movedChoice(order.oldValue, order.newValue);
    if (moved !== null && kind !== "approval") {
      return {
        sentence:
          moved.follows === null
            ? `drafted moving ${moved.choice} in ${list} to the top`
            : `drafted moving ${moved.choice} in ${list} after ${moved.follows}`,
        details: [],
      };
    }
    return { sentence: `${done} a new order for ${list}`, details: [] };
  }
  if (kind === "approval" || record.draft) {
    return {
      sentence: `${kind === "approval" ? "approved" : "drafted"} changes to ${named}`,
      details: record.fields.map((field) => describeField(field, record.kind)),
    };
  }
  const [only] = record.fields;
  if (record.fields.length === 1 && only !== undefined) {
    if (only.field === "retired") {
      return {
        sentence: `${only.newValue === true ? "retired" : "restored"} ${named}`,
        details: [],
      };
    }
    if (only.field === "order" && record.kind === "list-item") {
      return {
        sentence:
          only.newValue === null
            ? `moved ${named} to the top`
            : `moved ${named} after ${String(only.newValue)}`,
        details: [],
      };
    }
  }
  return {
    sentence: `changed ${named}`,
    details: record.fields.map((field) => describeField(field, record.kind)),
  };
}
