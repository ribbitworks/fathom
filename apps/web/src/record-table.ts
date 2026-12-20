// SPDX-License-Identifier: Apache-2.0

// What a page gives the shared table: its records and their drafts, its columns, what it does
// with them, and the props the table takes.

import type { Refusal } from "./api.ts";
import type { Adding } from "./choice-picker.tsx";
import type {
  Asking,
  ChangedField,
  Choice,
  DecidedKind,
  DraftState,
  ExportRequest,
  Field,
  List,
  RecordKeyOf,
  Show,
  LinkedTable,
  Tier,
  FixedClassTable,
  Permission,
} from "@fathom/shared";
import { fixedClassesOf } from "@fathom/shared";
import type { ReactNode } from "react";
import {
  type CellSource,
  chosenColour,
  type EditorProps,
} from "./cell-kinds.tsx";
import type { Credited, DraftField } from "./draft-details.tsx";
import type { DecidedBy, DraftSelection } from "./drafts.ts";
import type { HeldDetail } from "./exports.ts";
import type { RowTicks } from "./row-ticks.tsx";
import type { Saving } from "./saving.ts";
import type { SidePanel } from "./side-panel.tsx";
import type { DraftedPart } from "./status-mark.tsx";
import type { DraftLike } from "./draft-marks.ts";
import type { Renaming } from "./grid-drafts.ts";
import type { Identified } from "./identified.ts";
import type { PageFilter } from "./filter-pills.tsx";
import type { ChangeView } from "./table-view-changes.ts";
import type { PageParts, SavedViews, ViewChoice } from "./views-menu.tsx";
import type {
  BarFilter,
  CellValue,
  ColumnUnit,
  TableColumn,
  View,
} from "./table-view.ts";
import type { GroupingChoice, RowGroups } from "./row-groups.ts";
import type { TableTimeline } from "./table-timeline.ts";

// A record's draft, as the table shows it: what it does, the columns it changes, by key, and who
// made it.
export interface GridDraft extends DraftLike, Credited {
  action: "created" | "changed" | "deleted";
  changed: string[];
  // Holds a change this account submitted, whose role does not let it approve its own.
  needsOtherApprover?: boolean | undefined;
  // This account may discard it, as the server says.
  discardable?: boolean | undefined;
  // For the account's own private change over a published draft, that draft as everyone else sees
  // it: what it does, its state and reason, the fields the change changes as it holds them, shaped
  // as the live ones, with their keys, who made it, and whether only others did.
  shared?:
    | {
        action: "created" | "changed" | "deleted";
        state: DraftState;
        fields: object;
        changed: string[];
        changedBy?: Record<string, string | null> | undefined;
        reason?: string | undefined;
        madeBy?: Credited["madeBy"] | undefined;
        madeAs?: Credited["madeAs"];
        madeAt?: string | null | undefined;
        editors?: Credited["editors"];
        othersOnly?: true | undefined;
      }
    | undefined;
}

// A record the table shows: as its draft, if any, makes it, with the draft beside.
export interface GridRecord {
  id: string;
  draft?: GridDraft | undefined;
  // The drafts other than the row's own that change a value the row shows, such as another
  // record's or the record's parts', by its column's key, each marking its own cell in place of the
  // row's draft.
  cellDrafts?: ReadonlyMap<string, NonNullable<this["draft"]>> | undefined;
}

export type DraftOf<Rec extends GridRecord> = NonNullable<Rec["draft"]>;

// Asks to approve or reject the drafts chosen, of records or columns. Approving all those waiting
// skips the drafts another approver must approve. Focus goes back where focusBack says once the
// question closes, such as to the row whose menu asked.
export type Decide = (
  asking: Asking,
  selection: DraftSelection,
  all?: boolean,
  focusBack?: () => void,
) => void;

// What a table's records and columns do. The table keeps each one the same while calling the latest
// given, so each may be called only from an event.
export interface RecordActions<Rec extends GridRecord, Change, Request> {
  // Adds records, all saved together, showing each at once under the identifier given until saved,
  // then gives their own identifiers; if they cannot be saved, gives back what was entered, and the
  // server's refusal of a value to name under its field, where it can, in place of a notification.
  add: (
    records: { id: string; request: Request }[],
    onAdded: (ids: string[]) => void,
    onFailed: () => void,
    onRefused?: (refusal: Refusal) => boolean,
  ) => void;
  update: (record: Rec, change: Change, saving?: Saving) => void;
  decide: Decide;
  remove: (record: Rec) => void;
  // Asks before a record is removed, where that would lose something being written, then goes on.
  beforeRemoving?: ((record: Rec, go: () => void) => void) | undefined;
  discard: (record: Rec, draft: DraftOf<Rec>) => void;
  // Sends a rejected draft for approval again, unchanged.
  resubmit: (record: Rec, draft: DraftOf<Rec>) => void;
  // A record's own draft, as publishing names it, where the table's drafts name only those that can
  // be decided, so never the user's own unpublished one.
  publishes?:
    ((record: Rec, draft: DraftOf<Rec>) => DraftSelection) | undefined;
  // Absent where a table's added columns can't be edited.
  editColumn?: ((field: Field) => void) | undefined;
  // Removes an added column, for a role that may: as a draft, or, on a table without drafts, once
  // asked; it calls removed once the column is gone from view, or kept once it's kept.
  removeColumn?:
    | ((field: Field, after: { removed: () => void; kept: () => void }) => void)
    | undefined;
  // Whether removing a column asks first, as it does on a table without drafts.
  removeColumnAsks?: boolean | undefined;
  // Moves an approved column to another class, for a role with Classify data on a table whose
  // columns may be in any class.
  moveColumnClass?: ((field: Field, from: Tier) => void) | undefined;
  // Discards a draft of a column, or sends a rejected one again.
  discardColumn: (field: Pick<Field, "id" | "name" | "draft">) => void;
  resubmitColumn: (id: string) => void;
}

type PartDraft =
  | (Omit<DraftLike, "action"> & {
      action: NonNullable<DraftLike["action"]>;
    })
  | undefined;

// A record in a list a row shows, as drafted or as live, with what a draft does to it there, if
// anything: another record naming the row's, by that record's own draft, or one the row's own
// field lists, by the row's draft.
export interface NamingPart {
  record: Identified;
  part: DraftedPart | undefined;
  live: boolean;
  // The draft that adds the record to the list or takes it away.
  draft: PartDraft;
}

// Where the records a record lists show, filtered to it, such as its activities on Activities.
export interface ShowOn {
  page: string;
  onShow: () => void;
}

// A record's built-in detail, keyed by its name, or an added column, keyed by its identifier, with
// how it reads a value from a draft's live values, and the change that saves a value in it.
export interface Column<
  Rec extends GridRecord,
  Change = unknown,
> extends TableColumn<Rec> {
  required: boolean;
  // For added columns: the column, and, for one drawing on a list, its list's choices.
  field?: Field;
  choices: Choice[];
  // Whether a choice may be put in a cell, apart from being offered in its list.
  pickable?: (choice: Choice) => boolean;
  // Why a choice offered can't be picked now, such as a planned hire not yet expected on the day
  // shown, said in place of its description; undefined when it can.
  choiceTurnedOff?: (choice: Choice) => string | undefined;
  // Whether a choice's name, by its ID, is one Fathom fills in, such as a planned hire's made from
  // its position and ID, drawn in grey italics.
  choiceFilledIn?: (id: string) => boolean;
  // Whether a choice may be put in a row's cell, for a column whose choices depend on the row: its
  // record, or none for a new row, its kind, and a new row's values so far. It takes the place of
  // pickable for that row.
  pickableOn?: (
    choice: Choice,
    record: Rec | undefined,
    kind: string,
    values?: Readonly<Record<string, CellValue>>,
  ) => boolean;
  // For text columns: the most characters a value may hold.
  maxLength?: number | undefined;
  // For number columns: the least and most a value may be.
  least?: number;
  most?: number;
  // Set for a column whose values follow from another's, which is edited instead, or from saving, as
  // a key's do. Its change is never asked for: a new record asks nothing of it, and its cells and
  // details are never edited.
  readOnly?: boolean;
  // The keys of the columns whose drafts change this one's values, when others' do.
  changesWith?: readonly string[];
  // Whether a record's own draft leaves the value shown as it is live, the record as its draft has
  // it, so the draft doesn't mark it.
  keepsLive?: (record: Rec) => boolean;
  // Set to depart from the kind's rule, such as false for a column with a choice for each record, or
  // "unless required" for an added text column, which the built-in ones of its kind don't share.
  breaksDown?: boolean | "unless required";
  // What a record's cell shows in place of its value in words, such as labels in a team's colours,
  // after its colour's square where it has one, in its Live row too, given the record as it is live.
  content?: (record: Rec) => ReactNode;
  // The draft of another record that changes a record's value, such as a release moved onto a
  // feature's target cycle, which marks it as a renamed choice's does.
  changedElsewhere?: (record: Rec) => Renaming | undefined;
  // For a Record column: the table its records are in, so a link opens them there.
  linksTo?: LinkedTable;
  // The records a choice column offers, so a link to one names it in full, such as a project by its
  // Project ID and name.
  named?: readonly NamingPart["record"][];
  // What a record's details show for it, empty or not, in place of its value, such as a list with
  // actions on it.
  details?: (record: Rec) => ReactNode;
  // For a details row listing records, the page showing them all, filtered to the record, which the
  // row's name opens and the record's menu offers, where the record has any.
  showOn?: (record: Rec) => ShowOn | undefined;
  // For a column listing records, each of them, as drafted and as live, given the row's record, so a
  // details panel marks them as the cell does.
  parts?: (record: Rec) => readonly NamingPart[];
  // What a Live row's cell shows, given the record as it is live, where it differs from content's,
  // such as parts other records' drafts change, drawn as they are live.
  liveContent?: (record: Rec) => ReactNode;
  // The colour of a record's value, such as its team's, drawn as the colour's square between a
  // draft's dot and the value's words, in its Live row too, given the record as it is live.
  colour?: (record: Rec) => string | null;
  // Set where most records have a colour, so a record with none keeps its square's place, and the
  // column's words line up.
  keepsColourPlace?: boolean;
  // For a new record's form: the colour an empty value stands for, and its name, given the form's
  // values so far, such as the team's colour a record takes until it has its own.
  emptyChoice?: (values: Readonly<Record<string, CellValue>>) => {
    colour: string | null;
    label: string;
  };
  // Set for a column whose content marks each part a draft adds or removes, such as a month's teams,
  // so its cells get no mark, words for an empty value, or Live mark of their own.
  marksParts?: boolean;
  // Set for such a column whose content also sets each part a draft changes in semibold, so a cell a
  // draft changes is tinted without being semibold as a whole.
  semiboldParts?: boolean;
  // Whether a cell doesn't apply to its record, such as a month outside someone's employment.
  shaded?: (record: Rec) => boolean;
  // A cell's tip, whether or not it can be changed, such as why it's shaded; undefined for none. A
  // cell that can't be changed says why in its place, where readOnlyIn does.
  tip?: (record: Rec) => string | undefined;
  // Whether the column is the period holding today, such as the current month, its heading
  // underlined in today's red, as a strip's current period is.
  current?: boolean;
  // How many characters the column's cells fit, in place of what its kind works out.
  cellChars?: number;
  // Set while the words the cells show are still being read, such as a lookup's before its linked
  // table loads, so the column is measured once they are rather than at its heading's width.
  wordsUnread?: boolean;
  // Whether the heading alone is centred, over cells that place their own content, such as a month's;
  // a kind that centres its cells, such as a checkbox, centres its heading with them.
  headingCentred?: boolean;
  // The value as it is live, from the record's draft, given the record too for a value worked out
  // from others, as the draft holds only the values it changes.
  live: (draft: DraftOf<Rec>, record?: Rec) => CellValue;
  changeMark?: (
    record: Rec,
    draft: DraftOf<Rec>,
  ) => Pick<ChangedField, "files">;
  change: (value: CellValue) => Change;
  // Shown after a record's value, such as a button that opens it.
  mark?: (record: Rec) => ReactNode;
  // The class of a record, such as a list's, marked before its value and read aloud after it.
  recordClass?: (record: Rec) => Tier;
  // Facts about a record, such as Built in, in boxes after its value and before its draft's box.
  facts?: (record: Rec) => ReactNode;
  // For a column with a stand-in: what an empty cell shows in grey in its place where its value's
  // words aren't enough, such as an amount with its unit.
  standInContent?: (record: Rec) => ReactNode;
  // For a column whose stand-in comes from other values: what it comes from, such as Features for a
  // proposal's Effort, and a tip naming the stand-in's parts, where it has several.
  standInFrom?: { label: string; tip?: (record: Rec) => string };
  // Facts shown only in a record's details, after its value, never in a table's cells, such as a
  // value planned for a later day, which a glance at the table shouldn't show.
  detailFacts?: (record: Rec) => ReactNode;
  // How many characters a record's mark and facts take, which a column measured from its values
  // starts wide enough for, as `factBoxes` in `status-mark.tsx` counts boxes.
  trailingChars?: (record: Rec) => number;
  // For a column naming other records, for a role that may add one: the kind it adds, such as
  // customer, whether its new row's picker offers it too, filling the row, and what opens its form,
  // named by what was typed, with what puts focus back where the picker was once the form closes.
  adds?: {
    one: string;
    fillsNewRow?: boolean;
    onNew: (to: AddedTo, typed: string, back: () => void) => void;
  };
  // For a column listing records: in a record's details, the words of the button under the list
  // that opens its picker, in place of the row's pencil, beside New where the column offers it.
  chooseWords?: string;
  // A warning about a record's value, its dot before the value and its words after it.
  status?: (record: Rec) => { words: string; spoken?: string } | undefined;
  // The value before a record's draft, in words, for a draft's tip, where the draft changes what
  // the column shows besides its value, such as a person's coming manager.
  liveWords?: (record: Rec) => string | undefined;
  // A record's drafted change in words, for its draft's tip, where the column's value doesn't say
  // what the draft does, such as the day a draft moves a person's next change to.
  draftedChange?: (record: Rec) => string | undefined;
  // The item in a row's menu that follows the column's value, where the column's kind has none of its
  // own, such as Next change's day; null for none.
  menuItem?: (record: Rec) => ReactNode;
  // For a table with several kinds of record: whether a kind has the column, which is otherwise
  // empty and read only on its rows, and whether it needs a value there. Every kind has it, and
  // needs a value when the column is required, unless told otherwise.
  offeredOn?: (kind: string) => boolean;
  requiredOn?: (kind: string) => boolean;
  // For a table with several kinds of record: whether a kind's rows show the column's value without
  // letting it be changed, such as a state that follows from being that kind.
  readOnlyOn?: (kind: string) => boolean;
  // Why one record's cell can't be changed though its others can, such as a month already past,
  // shown as the cell's tip; undefined when it can.
  readOnlyIn?: (record: Rec) => string | undefined;
  // For a cell that opens a form beside the table in place of an editor, such as a Files cell
  // opening its record's details, from Enter, F2 or two clicks: whether a record's cell offers it,
  // and opening it.
  opens?: {
    offered: (record: Rec) => boolean;
    open: (record: Rec) => void;
  };
  // For a cell one click on shows what it holds beside the table, leaving focus in the cell, such as
  // a Files cell showing its record's details at its files.
  shows?: (record: Rec) => void;
  // For a cell with an editor of its own in place of its kind's, such as a month's lines on
  // Capacity: whether a record's cell opens it, from Enter, F2, typing or two clicks, even where the
  // cell is otherwise read only, and the editor, given the record.
  edits?: {
    offered: (record: Rec) => boolean;
    editor: (record: Rec, props: EditorProps) => ReactNode;
  };
  // What a new row of a kind shows before anything is put in it, such as its kind.
  newRowValue?: (kind: string) => CellValue;
  // For a column the reader may show in one of several units: the units offered, the first of which
  // it starts in, the decimal places offered and those it starts with, and the column as shown in
  // each unit.
  units?: ColumnUnits & {
    shownIn: (unit: ColumnUnit, places: number) => Column<Rec, Change>;
  };
}

// The units a column offers, the first of which it starts in, and the decimal places it offers, with
// those it starts with.
export interface ColumnUnits {
  offered: readonly [ColumnUnit, ...ColumnUnit[]];
  places: { offered: readonly number[]; starting: number };
}

// The colour a record's value is drawn in: the column's own for the record, or that of the one
// choice the value holds.
export const colourOf = <Rec extends GridRecord, Change>(
  column: Column<Rec, Change>,
  record: Rec,
): string | null =>
  column.colour?.(record) ?? chosenColour(column, column.value(record));

// A column only a new record's form asks for, after the column it names.
export interface FormColumn<Rec extends GridRecord, Change> {
  after: string;
  column: Column<Rec, Change>;
}

// A new record's form's columns: the table's, with each of the form's own after the one it names.
export const withFormColumns = <Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  formColumns: readonly FormColumn<Rec, Change>[] = [],
): Column<Rec, Change>[] =>
  columns.flatMap((column) => [
    column,
    ...formColumns
      .filter(({ after }) => after === column.key)
      .map(({ column: added }) => added),
  ]);

// What is particular to a kind of record: what its table and rows are called, its columns, how its
// records are as they are live, what adding one asks for, what is wrong with one taken whole, and
// which drafts name it.
export interface RecordTable<Rec extends GridRecord, Change, Request> {
  // The table's name, for assistive technology, such as "People".
  label: string;
  // For a page whose records change with something outside the view, such as People's day: what
  // they are as of, so changing it filters, sorts and groups them afresh, as changing the view does.
  rowsAsOf?: string;
  one: string;
  noun: string;
  // What the table says while it has no records, where not "No" and its noun with "yet", such as
  // "No drafts" for drafts, which come and go.
  none?: string;
  // Whether the empty row alone shows while the table has no records, with no line saying so, as
  // on a private page, typed in like a spreadsheet. A search finding nothing still says so. Only for
  // a table whose viewers can always add to it, since it has no empty row otherwise.
  emptyRowAlone?: boolean;
  // For a table of several kinds of record, how many of each some records are, which Metrics counts.
  countKinds?: (records: readonly Rec[]) => string;
  // And how a group's heading counts them, such as "2 people, 1 planned hire".
  countInGroup?: (records: readonly Rec[]) => string;
  // The kinds of record the table holds, the first of which a new row adds unless asked for
  // another, and each record's kind; a table of one kind leaves them out.
  kinds?: readonly string[];
  kindOf?: (record: Rec) => string;
  // For a table of several kinds of record: the kind a new row's values make it, such as a state
  // only one kind has, or none when they leave it as it is; and what a record of a kind is called,
  // such as planned hire, for the row to say what its change of kind cleared.
  newRowKinds?: {
    of: (values: Record<string, CellValue>) => string | undefined;
    noun: (kind: string) => string;
  };
  // The drafts renaming records the table's values name, such as a feature's release, by the
  // identifier a value holds, which mark those values as a renamed choice's does.
  renamings?: ReadonlyMap<string, Renaming> | undefined;
  // The most records the table holds, and the refusal of new rows past it, naming how many more fit,
  // for a table with a cap, such as a private page's rows.
  recordsAtMost?: { most: number; refusal: (fit: number) => string };
  // What assistive technology calls a new row of a kind, such as "New person".
  newRowLabel: (kind: string) => string;
  // What removing a record is called in its menu, such as "Remove person".
  removeLabel: (record: Rec) => string;
  // Why a record can't be removed now, such as another record naming it, said in a line under its
  // menu's Remove, which is turned off; none while it can be.
  removeTurnedOff?: (record: Rec) => string | undefined;
  // Whether a record can ever be removed, such as a list Fathom builds in, which can't; every
  // record can, where the table doesn't say.
  removable?: (record: Rec) => boolean;
  nameOf: (record: Rec) => string;
  // The key of the column naming each record, which is never hidden.
  nameColumn: string;
  // Shows a record's details beside the table, from its Name cell and its menu, for a table whose
  // records have them.
  showDetails?: (record: Rec) => void;
  // What showing a record is called, for a table whose row opens something other than its details,
  // such as Mentions', opening the message; Show details where the table doesn't say.
  showsAs?: string;
  // Values only a new record's form asks for, each after the column it names, such as a feature's
  // colour, which is no draft once the record is added.
  formColumns?: readonly FormColumn<Rec, Change>[];
  // Whether a record cannot be changed by this user, though others of the table can.
  readOnlyRecord?: (record: Rec) => boolean;
  // The table's columns, from its added columns and their lists, and the records, live or as
  // drafted, for columns whose choices are records. A table may start them in its own order rather
  // than the one given by their keys, so the grid places them in the view's order itself.
  columnsFor: (
    fields: readonly Field[],
    lists: readonly List[],
    order: readonly string[],
    records: readonly Rec[],
    // Whether the columns are for records as they are live, where other records' drafts change their
    // values too, such as a feature's release.
    asLive?: boolean,
  ) => Column<Rec, Change>[];
  // The records as they are live, without drafts.
  liveRecords: (records: readonly Rec[]) => Rec[];
  // The records with their own drafts taken back, keeping what other records' drafts change, where
  // that differs from their live form, as a project's dates come from its milestones.
  takenBackRecords?: (records: readonly Rec[]) => Rec[];
  // Those of the records the user changed privately over a published draft, as that draft makes
  // them, for a table whose live records can't be worked out from a draft's live values, such as
  // the month grids', whose rows hold their live versions.
  sharedRecords?: (records: readonly Rec[]) => Rec[];
  // What a record's draft changes, field by field, as the change history words it.
  draftFields: (
    record: Rec,
    draft: DraftOf<Rec>,
    fields: readonly Field[],
    lists: readonly List[],
  ) => DraftField[];
  // What is wrong with a record's values taken together, if anything, beside the other records'
  // values, and the column whose value is wrong, when one is; the column changed, when only one is,
  // with the record's values before it changed.
  recordProblem: (
    values: Record<string, CellValue>,
    others: () => Record<string, CellValue>[],
    changed?: string,
    before?: Record<string, CellValue>,
  ) => RowProblem | undefined;
  // The request that adds a record of a kind, from the changes that save each of the values of the
  // columns it has.
  request: (changes: Change[], kind: string) => Request;
  // The drafts of the records named, to approve or reject.
  drafts: (ids: string[]) => DraftSelection;
  // For a row whose draft is another record's, such as a change of the cycles a cycle's row shows:
  // what that draft is, which its menu says before what it changes.
  draftSubject?: (record: Rec) => string;
  // For a table whose rows' menus decide another record's draft too, such as a row standing for its
  // parts' drafts that decides them all. Approve sends those of the drafts the menu decides that
  // need no other approver. Each item names whose draft it decides where the record's own is not
  // among them.
  menuDecides?: (record: Rec) => {
    approved: DraftSelection;
    approvedOf?: string | undefined;
    rejectedOf?: string | undefined;
  };
  // What else a record's menu offers, after its columns' own items, such as showing its details,
  // given where focus goes once an item has acted (back to the row, or to the panel's ⋯), or none
  // where the menu's items are only counted.
  menuItems?: (record: Rec, focusBack: (() => void) | undefined) => ReactNode;
  // Each record's key, for a table whose records have keys, or none for a row with no key: its
  // menu offers Copy link, and typing the key in the search finds the record.
  keyOf?: (record: Rec) => RecordKeyOf | undefined;
  // For a record with no key, the address that shows it, such as an allocation's on Capacity, which
  // its menu's Copy link copies.
  addressOf?: (record: Rec) => string | undefined;
  // For a row that stands for its parts' drafts as well as its record's own: the record's own draft,
  // which its menu discards or resubmits; the row's otherwise.
  ownDraft?: (record: Rec) => DraftOf<Rec> | undefined;
  // For a table that makes a record of each of someone's rows under several groups: what each row
  // is of, so the count above the table and the metrics count it once. Otherwise the record's id.
  countedAs?: (record: Rec) => string;
  // For a table whose records' ids change as drafts change them, such as a cycle's with its first
  // day: what tells a record across those changes, so its row keeps its place. Otherwise its id.
  steadyIdOf?: (record: Rec) => string;
  // The ways the rows can be grouped under headings, for a table that groups them.
  groupings?: readonly RowGrouping<Rec>[];
  // For a table whose records are made for its grouping, such as one row under each manager in
  // the months shown: its rows group one level deep, with no second grouping under the first.
  oneLevel?: true;
  // For a table that can be exported: the table the server records an export holding Personal or
  // Confidential data as, and the classified details its rows hold apart from their columns, such
  // as the hiring plan, which planned hires' rows are. A table without it offers no export.
  exported?: {
    recordedAs?: ExportRequest["table"];
    held?: (rows: readonly Rec[], show: Show) => readonly HeldDetail[];
    // For a table whose columns' classes are fixed rather than set on Data classes, such as
    // Accounts', or hold whatever its records' words name, such as Drafts': the classes each column
    // holds in the file, by key. Not the column's own class, which would mark its heading, though
    // every reader of the table sees the column.
    classesOf?: (key: string) => readonly Tier[] | undefined;
    // For a page with a date control: the day shown, as YYYY-MM-DD, which every row of the file
    // starts with, so a file says when its data was true.
    asOn?: string;
  };
  // For a table whose row stands for several records' drafts: whether the row has any that can be
  // decided now, in place of its own draft's state.
  decidable?: (record: Rec) => boolean;
  // For a table whose every row is a draft, such as Drafts: the dot in a row's slot is its draft's
  // only mark, with no tint, semibold or strike-through, which would mark every row alike.
  slotMarksOnly?: true;
  // For a table whose rows are drafts, such as Drafts: discarding a row's draft takes the row away,
  // not only a draft that added its record.
  discardTakesRow?: true;
  // For a table that sums its rows: a total row ending each group, headed with the label, and one
  // for all the rows shown, kept in view at the foot, headed with the overall label; each column's
  // total is drawn from the rows it sums.
  totals?: RowTotals<Rec>;
  // Filters across the whole table, each offered from a button of its own in the bar above it.
  barFilters?: readonly BarFilter<Rec>[];
}

// A headed group of a record's columns, by key, as its details show them.
export interface ColumnGroup {
  title: string;
  keys: readonly string[];
}

// Columns in the order their details' groups name them, so a table starts its columns as its
// details list them.
export function inGroupOrder<Col extends { key: string }>(
  columns: readonly Col[],
  groups: readonly ColumnGroup[],
): Col[] {
  const order = groups.flatMap(({ keys }) => keys);
  return [...columns].sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
  );
}

export interface RowTotals<Rec> {
  label: string;
  overall: string;
  cell: (records: readonly Rec[], columnKey: string) => ReactNode;
}

export interface RowGrouping<Rec> extends GroupingChoice {
  // The groups a record is in: one, or several for a column holding several values, never none,
  // since a record with no value is in the grouping's group for none.
  of: (record: Rec) => RowGroups;
}

// What is wrong with a row, and the column whose value is wrong, when one is.
export interface RowProblem {
  message: string;
  column?: string | undefined;
}

// A record whose values in added columns, and whose draft's live values, the kinds of cell read.
export interface CellRecord extends GridRecord, CellSource {
  draft?: (GridDraft & { live: CellSource }) | undefined;
}

export type AnyColumn = Column<never>;

// The props a table of one kind of record takes, which its own component passes on.
// A column a link names, and what the page does once the table has opened it.
export interface LinkedColumn {
  key: string;
  onOpened: () => void;
}

export interface RecordGridProps<Rec extends GridRecord, Change, Request> {
  // Every record the user may see; the view decides which are shown, and in what order.
  records: Rec[];
  // Side panels the page opens beside the table, stacked above the table's own.
  panels?: readonly SidePanel[] | undefined;
  table: RecordTable<Rec, Change, Request>;
  fields: Field[];
  // The keys of the columns, in the table's own order.
  order: readonly string[];
  lists: List[];
  canEdit: boolean;
  // Whether new records can be added, for those who may edit; true unless told otherwise.
  canAdd?: boolean;
  // Whether those who may edit records may also discard, resubmit and remove them from each row's
  // menu; true unless told otherwise. False where a row's draft is seen to elsewhere.
  rowActions?: boolean;
  // For a table whose records are changed outside it, such as in their panel: whether the user may
  // still discard and resubmit each record's own draft from its row's menu, or, where rows carry
  // drafts of different kinds, each row's.
  canEditDrafts?: boolean | ((record: Rec) => boolean);
  // The kinds of draft the user's role approves and rejects.
  approves?: readonly DecidedKind[];
  // What says who decides the drafts of columns, lists and choices, where the table's own columns
  // and lists don't, as on Lists, whose rows are lists.
  decidedBy?: DecidedBy | undefined;
  // Whether a change is still saving, which approving all shown waits for, so it never sends a
  // draft not saved yet.
  saving?: boolean;
  canEditColumns: boolean;
  actions: RecordActions<Rec, Change, Request>;
  view: View;
  onView: ChangeView;
  // The table's saved views; absent where they are not offered.
  saved?: SavedViews | undefined;
  // The key of the column the table opens scrolled to, just after any frozen columns.
  opensAtColumn?: string | undefined;
  // A column a link names, which the table opens scrolled to, with its menu open.
  linkedColumn?: LinkedColumn | undefined;
  // False for a table whose records never have drafts, which offers no Draft menu.
  withDrafts?: boolean;
  // Lines between columns, for a grid read across as well as down, such as one of months.
  columnBorders?: boolean;
  // Choices of which records the table shows, beyond its filters, such as Show retired, last in
  // the Views menu.
  viewChoices?: readonly ViewChoice[] | undefined;
  // The count above the table, of its records counted once, where the page names when it counts
  // them, such as People's day or a month grid's month, which may change with what is in view
  // without redrawing the table.
  count?: ((records: readonly Rec[]) => ReactNode) | undefined;
  // The same count while something narrows the rows, given the records shown too, for a page that
  // words it its own way rather than as how many of all are shown.
  countNarrowed?:
    ((records: readonly Rec[], shown: readonly Rec[]) => ReactNode) | undefined;
  // How many rows the role can't see, as the server counts them, which the count above the table,
  // Metrics and the Export menu say. A page giving its own count shows them in it with HiddenCount.
  hiddenRows?: number | undefined;
  // How Save view names the page's own choices kept outside the Views menu, such as Features' Board.
  pageParts?: PageParts | undefined;
  // A filter of the page's own, kept among its choices, while it is in use.
  pageFilter?: PageFilter<Rec> | undefined;
  // What the page shows under the bar across its full width, above any side panel, never
  // moved by one.
  underBar?: ReactNode;
  // What the page shows right above the table, beside any side panel, as tall as it needs, such as
  // a timeline or a strip lined up with the table's columns, given the records the table shows.
  above?: ((shown: readonly Rec[]) => ReactNode) | undefined;
  // What the table shows under its line saying it has no records, such as a link to where the first
  // is made.
  noneBelow?: ReactNode;
  // Draws the rows the view shows in place of the table, such as a board, under the same bar.
  body?: ((shown: ShownRows<Rec>) => ReactNode) | undefined;
  // The table's timeline of dates, for a page that can show it in place of the table.
  timeline?: TableTimeline | undefined;
  // Ticks for choosing rows to act on together, with the bar above the table that acts on them.
  ticks?: RowTicks<Rec> | undefined;
  // The record whose details are open beside the table, whose row is marked as selected, and how
  // the page closes them, as the panel's own close does, from Esc on the table.
  selected?: string | undefined;
  closeSelected?: ((id: string) => void) | undefined;
}

// The rows a view shows, for a page that draws them its own way: in the view's order, each with its
// group, its draft whatever the view, which its marks are worked out from, and as it is live; and
// whether a side panel is open beside them.
export interface ShownRows<Rec extends GridRecord> {
  records: readonly Rec[];
  panelOpen: boolean;
  groupOf: ((record: Rec) => RowGroups) | undefined;
  groupsReversed: boolean;
  draftOf: (record: Rec) => DraftOf<Rec> | undefined;
  liveOf: (record: Rec) => Rec | undefined;
}

const nothing = () => undefined;

// For a table that changes none of its records itself, whose actions are never called, apart from
// deciding on drafts, which it may still offer.
export const noRecordActions = <Rec extends GridRecord, Change, Request>(
  decide: RecordActions<Rec, Change, Request>["decide"] = nothing,
): RecordActions<Rec, Change, Request> => ({
  add: nothing,
  update: nothing,
  decide,
  remove: nothing,
  discard: nothing,
  resubmit: nothing,
  discardColumn: nothing,
  resubmitColumn: nothing,
});

// What a table that adds, removes and drafts none of its records itself is never asked: what a new
// row and removing are called, what a draft changes, what is wrong with a new record's values, and
// the request that adds one.
export const readOnlyTableParts = {
  newRowLabel: () => "",
  removeLabel: () => "",
  draftFields: () => [],
  recordProblem: nothing,
  request: (): never => {
    throw new Error("A read-only table adds no records");
  },
};

// For records with no rule that takes their values together.
export const noRecordProblem = nothing;

// For records checked on their own, not beside each other.
export const noOthers = () => [];

// The export of a table whose data is all General: saved at once, asking and recording nothing.
export const generalExport = {};

// The export of a table whose columns' classes are fixed, read with these permissions.
export const fixedClassExport = (
  table: FixedClassTable,
  permissions: readonly Permission[],
) => ({
  recordedAs: table,
  classesOf: (key: string) => fixedClassesOf(table, key, permissions),
});

// What a record added from a picker goes to: the saved record the picker was for, by its identifier,
// or the new row it fills.
export type AddedTo =
  { id: string } | { fill: (ids: readonly string[]) => void };

// A picker's New option, for a column that offers one, with what puts focus back where the picker
// was.
export const addingFor = (
  adds: Column<never>["adds"],
  to: AddedTo,
  back: () => void,
): Adding | undefined =>
  adds === undefined
    ? undefined
    : {
        one: adds.one,
        onNew: (typed) => {
          adds.onNew(to, typed, back);
        },
      };
