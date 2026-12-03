// SPDX-License-Identifier: Apache-2.0

// Changing the values of a record in a details panel, or of one being added there, as its table's
// cells do.

import { capitalized, type Typing } from "@fathom/shared";
import { Checkbox, Group, Text } from "@mantine/core";
import {
  type ComponentProps,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { cellKinds, type EditorProps, startingText } from "./cell-kinds.tsx";
import type { Finish } from "./choice-picker.tsx";
import { ClearableInput } from "./clearable-input.tsx";
import { composingWord } from "./composing.ts";
import {
  chooseLengthUnit,
  lengthText,
  lengthUnit,
  splitLength,
  type TypedLength,
  typeLength,
  unitsOffered,
} from "./duration-cells.ts";
import { focusSoon, selectSoon } from "./focus.ts";
import { NewFormEnter } from "./new-form-enter.ts";
import { inViewUnits, readOnlyFor } from "./grid-columns.tsx";
import { valueChange } from "./grid-saving.ts";
import { UnitField } from "./unit-field.tsx";
import { noteOpenFor } from "./note-address.ts";
import {
  addingFor,
  type Column,
  type GridRecord,
  type RecordTable,
} from "./record-table.ts";
import flagClasses from "./flag-field.module.css";
import classes from "./record-details.module.css";
import {
  asText,
  type CellValue,
  type ColumnUnit,
  emptyView,
  fieldLabel,
  type View,
  withUnit,
} from "./table-view.ts";
import { typeIn } from "./type-in.ts";

type Keyed = Pick<Column<never>, "key">;

// Whose values an element belongs to: a record's details, or a form adding one, kept apart, since a
// form can stack under a record's details.
export type ValueScope = "record" | "new-record";

export const scopeOf = (context: {
  adding?: boolean | undefined;
}): ValueScope => (context.adding === true ? "new-record" : "record");

const idOf = (column: Keyed, part: string, scope: ValueScope) =>
  `${scope}-value-${column.key}-${part}`;
export const labelId = (column: Keyed, scope: ValueScope = "record") =>
  idOf(column, "label", scope);
export const changeId = (column: Keyed, scope: ValueScope = "record") =>
  idOf(column, "change", scope);
export const problemId = (column: Keyed, scope: ValueScope = "record") =>
  idOf(column, "problem", scope);
export const editorId = (column: Keyed, scope: ValueScope = "record") =>
  idOf(column, "editor", scope);
const wordsId = (column: Keyed, scope: ValueScope) =>
  idOf(column, "words", scope);

// Puts focus on a value being entered: one typed into is a field always open, and any other value,
// such as a flag's checkbox or a choice's button, is reached by its change control.
export const focusValue = (
  column: Keyed & Pick<Column<never>, "kind">,
  scope: ValueScope,
) => {
  focusSoon(
    typedInto(column) ? editorId(column, scope) : changeId(column, scope),
  );
};

// Puts focus on a form's field as the form opens, or opens as another, since the form's title can't
// be changed.
export function useFocusOnOpen(
  column: (Keyed & Pick<Column<never>, "kind">) | undefined,
  opening?: unknown,
) {
  const focusIt = useEffectEvent(() => {
    if (column !== undefined) focusValue(column, "new-record");
  });
  useEffect(() => {
    focusIt();
  }, [opening]);
}

// Saves a change to the record, with the column and value it puts there.
export type SaveChange<Rec extends GridRecord, Change> = (
  change: Change,
  column: Column<Rec, Change>,
  value: CellValue,
) => void;

// A panel's field for a value typed in place, which Enter or leaving it saves and Esc leaves as it
// was, with an × to empty it. It names its own problem, which Mantine ties to the field.
export function ValueField({
  id,
  label,
  clearLabel,
  hint,
  problem,
  text,
  maxLength,
  asTyped,
  onText,
  onEnter,
  onCancel,
  onLeave,
}: {
  id: string;
  label: string;
  clearLabel: string;
  hint?: string | undefined;
  problem?: string | undefined;
  text: string;
  maxLength?: number | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  onText: (text: string) => void;
  onEnter: () => void;
  // What Esc does; with nothing, Esc is left to the panel, which closes.
  onCancel?: (() => void) | undefined;
  onLeave?: (() => void) | undefined;
}) {
  return (
    <ClearableInput
      id={id}
      size="sm"
      aria-label={label}
      clearLabel={clearLabel}
      placeholder={hint}
      maxLength={maxLength}
      onClear={() => {
        onText("");
      }}
      error={problem}
      value={text}
      autoComplete="off"
      onChange={(event) => {
        const box = event.currentTarget;
        onText(asTyped === undefined ? box.value : typeIn(box, asTyped));
      }}
      onKeyDown={(event) => {
        if (composingWord(event)) return;
        if (event.key === "Escape" && onCancel !== undefined) {
          event.preventDefault();
          onCancel();
        } else if (event.key === "Enter") {
          event.preventDefault();
          onEnter();
        }
      }}
      onBlur={onLeave}
    />
  );
}

// Editing text or a date in its row's field. A column that offers units has their menu beside it.
function TextEditor({
  id,
  column,
  value,
  problem,
  hint,
  asTyped,
  units,
  onUnit,
  onDone,
  onCancel,
  alwaysOpen = false,
  refusedValue,
}: EditorProps & {
  // A New form's field, open from the start, with no earlier value for Esc to put back, so Esc
  // closes the form instead, and Enter, once the value is saved, does the form's own action.
  alwaysOpen?: boolean;
  refusedValue?: CellValue | undefined;
  hint?: string | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  // In a form or panel, for a column that offers units: the units, and how to enter it in one.
  units?: readonly ColumnUnit[] | undefined;
  onUnit?: ((unit: string) => void) | undefined;
}) {
  // Text and dates are held as text. A number shown to fewer places than it holds opens as shown,
  // and, left so, keeps the value.
  const opened = startingText(column, value as string);
  // Until something is typed, the field follows the value, so choosing another unit shows the same
  // value in it rather than reading the number shown in the new unit.
  const [typed, setTyped] = useState<string>();
  const text = typed ?? opened;
  const given = (entered: string) => (entered === opened ? value : entered);
  const choosesUnit =
    units !== undefined && units.length > 1 && onUnit !== undefined;
  const { unit } = column;
  return (
    <TypedField
      id={id}
      column={column}
      problem={problem}
      hint={hint}
      asTyped={asTyped}
      text={text}
      value={given(text)}
      changed={text !== opened}
      menu={
        unit === undefined || !choosesUnit
          ? undefined
          : {
              unit: unit.key,
              // Their labels are the column menu's, too long to leave the number room.
              units: units.map(({ key, name }) => ({
                value: key,
                label: capitalized(name),
              })),
              onUnit,
            }
      }
      onText={setTyped}
      onDone={onDone}
      onCancel={onCancel}
      alwaysOpen={alwaysOpen}
      refusedValue={refusedValue}
    />
  );
}

// Editing a length in its row's field: its amount, with its unit in a menu beside it.
function LengthEditor({
  column,
  value,
  ...props
}: Omit<TypedFieldProps, "text" | "value" | "changed" | "menu" | "onText"> &
  Pick<EditorProps, "value">) {
  const [typed, setTyped] = useState<TypedLength>();
  const length = typed ?? splitLength(asText(value), lengthUnit(column));
  const given = lengthText(length);
  return (
    <TypedField
      {...props}
      // Named without the unit the table shows, as the menu may hold another.
      column={{ ...column, unit: undefined }}
      text={length.text}
      value={given}
      changed={given !== value}
      menu={{
        unit: length.unit,
        units: unitsOffered,
        onUnit: (unit) => {
          setTyped(chooseLengthUnit(length, unit));
        },
      }}
      onText={(text) => {
        setTyped(typeLength(text, length.unit));
      }}
    />
  );
}

type TypedFieldProps = Pick<
  EditorProps,
  "id" | "column" | "problem" | "onDone" | "onCancel"
> & {
  hint?: string | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  alwaysOpen?: boolean;
  // The value last refused, where Esc may leave the form with it.
  refusedValue?: CellValue | undefined;
  text: string;
  // The value what is typed gives, and whether that differs from the one the field opened with.
  value: CellValue;
  changed: boolean;
  menu:
    | Pick<ComponentProps<typeof UnitField>, "unit" | "units" | "onUnit">
    | undefined;
  onText: (text: string) => void;
};

// A value's field in its row, with any menu of units beside it.
function TypedField({
  id,
  column,
  problem,
  hint,
  asTyped,
  text,
  value,
  changed,
  menu,
  onText,
  onDone,
  onCancel,
  alwaysOpen = false,
  refusedValue,
}: TypedFieldProps) {
  const formAction = useContext(NewFormEnter);
  const leave = () => {
    onDone(value, "leave");
  };
  // In a New form, with nothing typed to keep, Esc goes to the form, which closes; with something
  // typed, Esc first keeps it in the form, so closing it asks before discarding it.
  const keeps = changed && value !== refusedValue;
  const cancel = alwaysOpen ? (keeps ? leave : undefined) : onCancel;
  const field = (
    <ValueField
      id={id}
      label={fieldLabel(column)}
      clearLabel={`Clear ${column.label}`}
      hint={hint}
      problem={problem}
      text={text}
      asTyped={asTyped}
      onText={onText}
      onEnter={() => {
        onDone(value, "enter");
        if (alwaysOpen) formAction?.();
      }}
      onCancel={cancel}
      // With a menu of units beside it, the field is left only once neither has focus.
      onLeave={menu === undefined ? leave : undefined}
    />
  );
  if (menu === undefined) return field;
  return (
    <UnitField
      {...menu}
      field={field}
      label={column.label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leave();
      }}
      onKeyDown={(event) => {
        // The field handles its own keys; Esc in the menu of units cancels as it does.
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !composingWord(event) &&
          cancel !== undefined
        ) {
          event.preventDefault();
          cancel();
        }
      }}
    />
  );
}

// The units a details panel edits columns in: those its table shows, until one is chosen there,
// which holds until the table shows another, and never changes the table.
export function useChosenUnits(
  tableUnits: Readonly<Record<string, string>> | undefined,
): UnitEntry {
  const [chosen, setChosen] = useState<{
    from: string;
    units: Record<string, string> | undefined;
  }>();
  const from = JSON.stringify(tableUnits ?? {});
  const units = chosen?.from === from ? chosen.units : tableUnits;
  return unitEntry(units, (next) => {
    setChosen({ from, units: next });
  });
}

// The units a form takes its numbers in: its table's as the form opened, and any chosen in it since.
// The page keeps them beside the values, so the table's changing can't change what was typed.
export type FormUnits = View["units"];

interface UnitEntry {
  inUnits: <Rec extends GridRecord, Change>(
    column: Column<Rec, Change>,
  ) => Column<Rec, Change>;
  onUnit: (column: Keyed, unit: string) => void;
}

// Columns as entered in the units given, and choosing another unit for one.
export const unitEntry = (
  units: FormUnits,
  onUnits: (units: FormUnits) => void,
): UnitEntry => ({
  inUnits: (column) => inViewUnits(column, { units }),
  onUnit: ({ key }, unit) => {
    onUnits(withUnit({ ...emptyView, units }, key, unit).units);
  },
});

// How a row's value may be changed: by its editor, started from the button beside the value and
// shown in its place while open, or, with nothing to start, by a checkbox shown as the value, which
// changes it in one step; and what is wrong with the value last given. A note the address asks for
// is named by that address, and opened once its row is drawn.
export interface Editing {
  // Whose values the row's elements are named for.
  scope: ValueScope;
  open: boolean;
  editor: ReactNode;
  onStart?: (() => void) | undefined;
  problem: string | undefined;
  askedBy?: string | undefined;
  onAsked?: (() => void) | undefined;
}

// What changing the record shown needs: Fathom's own ID for it, its kind, its values and
// everyone else's, as its table's cells check them, and how its changes are saved, unless it may not
// be changed for now.
export interface RecordEditingContext<Rec extends GridRecord, Change> {
  id: string;
  kind: string;
  values: Record<string, CellValue>;
  save: SaveChange<Rec, Change> | undefined;
  others: () => Record<string, CellValue>[];
  recordProblem: RecordTable<Rec, Change, unknown>["recordProblem"];
  // Whether the record is being added, so its text and dates are fields always open.
  adding?: boolean;
  // Whether what holds the fields asks before it loses a refused value, so a second Esc may leave with
  // one.
  leavesRefused?: boolean;
  // What an empty text field shows in grey, if anything, such as the name a record goes by while it
  // has none of its own.
  hint?: (column: Column<Rec, Change>) => string | undefined;
  // In a form or panel: changes the unit a column that offers units is entered in.
  onUnit?: (column: Column<Rec, Change>, unit: string) => void;
}

// Opens a note, for tables that have them, in a panel of its own, where it is read, and written by
// those who may: when chosen, or, once its record's details are drawn, when the address asks for it.
export interface NoteStarter<Rec extends GridRecord, Change, Context> {
  start: NoteOpener<Rec, Change, Context>;
  reopen: NoteOpener<Rec, Change, Context>;
  asking: string | undefined;
}

type NoteOpener<Rec extends GridRecord, Change, Context> = (
  context: Context & { save: SaveChange<Rec, Change> | undefined },
  column: Column<Rec, Change>,
  readOnly: boolean,
) => void;

type Checked<Change> = { change: Change } | { problem: string } | undefined;

interface ValueProblem {
  id: string;
  key: string;
  message: string;
}

// A list of what is wrong with values, with one value's problem set, or, with none, taken away.
const withProblem =
  <Problem extends ValueProblem>(id: string, key: string, problem?: Problem) =>
  (current: readonly Problem[]): readonly Problem[] => [
    ...current.filter((one) => one.id !== id || one.key !== key),
    ...(problem === undefined ? [] : [problem]),
  ];

// What putting a value in a record's column comes to, as its cell would find: nothing, when it is
// the value already there, the change that saves it, or why it will not do.
export function checked<Rec extends GridRecord, Change>(
  { kind, values, others, recordProblem }: RecordEditingContext<Rec, Change>,
  column: Column<Rec, Change>,
  value: CellValue,
): Checked<Change> {
  const made = valueChange(recordProblem, column, kind, values, value, others);
  if (made === undefined) return undefined;
  return "problem" in made ? { problem: made.problem.message } : made;
}

// Changing the values of the record a details panel shows, each in its row, held by the panel; a
// table with notes opens them through what it is given.
export function useRecordEditing<
  Rec extends GridRecord,
  Change,
  Context extends RecordEditingContext<Rec, Change> = RecordEditingContext<
    Rec,
    Change
  >,
>(notes?: NoteStarter<Rec, Change, Context>) {
  // The value whose editor is open, by the record's own ID and the column's key, and what is wrong
  // with the values last given, each named under its own row.
  const [open, setOpen] = useState<{ id: string; key: string }>();
  const [problems, setProblems] = useState<readonly ValueProblem[]>([]);
  // Values being entered that were refused, so never saved: Add names them rather than taking them
  // as empty.
  const [refused, setRefused] = useState<
    readonly (ValueProblem & { value: CellValue })[]
  >([]);
  // Whether what uses these is still shown, since the server may answer after it has gone, and the
  // editor open as it last drew, which a late refusal leaves alone.
  const stillShown = useRef(false);
  const openNow = useRef(open);
  useEffect(() => {
    stillShown.current = true;
    return () => {
      stillShown.current = false;
    };
  }, []);
  useEffect(() => {
    openNow.current = open;
  });
  // A value the server refused once its editor had closed, shown again in its editor in place of
  // the record's own until the editor is left.
  const [heldBack, setHeldBack] = useState<{
    id: string;
    key: string;
    value: CellValue;
  }>();
  // Names what is wrong with one value, or, with no message, takes back what was.
  const setProblem = (id: string, key: string, message?: string) => {
    setProblems(
      withProblem(
        id,
        key,
        message === undefined ? undefined : { id, key, message },
      ),
    );
  };
  const clearProblems = () => {
    setProblems([]);
  };

  // Saves a value as its cell would, returning whether it would do, and naming why not.
  const saved = (
    context: RecordEditingContext<Rec, Change>,
    column: Column<Rec, Change>,
    value: CellValue,
    save: SaveChange<Rec, Change>,
  ): boolean => {
    const made = checked(context, column, value);
    if (made !== undefined && "problem" in made) {
      const { id } = context;
      const { key } = column;
      setProblem(id, key, made.problem);
      setRefused(
        withProblem(id, key, { id, key, message: made.problem, value }),
      );
      return false;
    }
    setProblem(context.id, column.key);
    setRefused(withProblem(context.id, column.key));
    if (made !== undefined) save(made.change, column, value);
    return true;
  };

  const stop = (id: string, column: Column<Rec, Change>, scope: ValueScope) => {
    setOpen(undefined);
    setHeldBack(undefined);
    setProblem(id, column.key);
    setRefused(withProblem(id, column.key));
    focusSoon(changeId(column, scope));
  };

  // A refused value keeps its editor open, naming why, unless the editor was left, which puts the
  // value back, as in a table's cell; a field always open stays, naming why.
  const finish = (
    context: RecordEditingContext<Rec, Change>,
    column: Column<Rec, Change>,
    value: CellValue,
    how: Finish,
    save: SaveChange<Rec, Change>,
  ) => {
    const alwaysOpen = context.adding === true && !hasEditor(column);
    if (saved(context, column, value, save)) {
      if (!alwaysOpen) stop(context.id, column, scopeOf(context));
    } else if (how === "leave" && !alwaysOpen) {
      setOpen(undefined);
      setHeldBack(undefined);
      setProblem(context.id, column.key);
    }
  };

  // Closes an editor open for a record no longer shown, or that may no longer be changed, as the
  // panel is drawn, so it never opens again on its own.
  const closeStale = ({ id, save }: RecordEditingContext<Rec, Change>) => {
    if (open !== undefined && (save === undefined || open.id !== id)) {
      setOpen(undefined);
      setHeldBack(undefined);
      clearProblems();
    }
  };

  // A form's pickers never add.
  const addingIn = (context: Context, column: Column<Rec, Change>) =>
    context.adding === true
      ? undefined
      : addingFor(column.adds, { id: context.id }, () => {
          focusSoon(changeId(column));
        });

  // How each of the record's values may be changed, if at all.
  const editingOf =
    (context: Context) =>
    (column: Column<Rec, Change>): Editing | undefined => {
      const { id, save } = context;
      const scope = scopeOf(context);
      const kind = cellKinds[column.kind];
      const readOnly = save === undefined || readOnlyFor(column, context.kind);
      // A note opens in its own panel to be read, by everyone who sees it, and there changed by those
      // who may.
      if (kind.inPanel === true) {
        if (notes === undefined) return undefined;
        return {
          scope,
          askedBy:
            noteOpenFor(notes.asking, id) === column.key
              ? notes.asking
              : undefined,
          onAsked: () => {
            notes.reopen({ ...context, save }, column, readOnly);
          },
          open: false,
          editor: undefined,
          onStart: () => {
            setProblem(id, column.key);
            notes.start({ ...context, save }, column, readOnly);
          },
          problem: readOnly
            ? undefined
            : problems.find((one) => one.id === id && one.key === column.key)
                ?.message,
        };
      }
      if (readOnly) return undefined;
      const value =
        heldBack?.id === id && heldBack.key === column.key
          ? heldBack.value
          : (context.values[column.key] as CellValue);
      const wrong = problems.find(
        (one) => one.id === id && one.key === column.key,
      )?.message;
      const { toggled } = kind;
      if (toggled !== undefined) {
        // Named by the row's label and the word beside the box, as both are seen.
        return {
          scope,
          open: false,
          editor: (
            <Group gap={8} wrap="nowrap">
              <span
                className={[flagClasses.flag, flagClasses.textBaseline].join(
                  " ",
                )}
              >
                <Checkbox
                  id={changeId(column, scope)}
                  aria-labelledby={`${labelId(column, scope)} ${wordsId(column, scope)}`}
                  checked={(value as readonly string[]).length > 0}
                  onChange={() => {
                    saved(context, column, toggled(value), save);
                  }}
                />
              </span>
              <Text id={wordsId(column, scope)} inherit>
                {kind.inWords(column, value)}
              </Text>
            </Group>
          ),
          problem: wrong,
        };
      }
      const isOpen =
        (context.adding === true && !hasEditor(column)) ||
        (open?.id === id && open.key === column.key);
      // The panel's own text field names its problem; a table's other cell editors, which reach
      // their cell's edges, leave it to the row.
      const ownField = kind.Editor === undefined;
      const Editor =
        kind.Editor ??
        (kind.amountAndUnit === true ? LengthEditor : TextEditor);
      return {
        scope,
        open: isOpen,
        editor: isOpen && (
          <div className={ownField ? undefined : classes.cellEditor}>
            <Editor
              {...(ownField
                ? {
                    alwaysOpen: context.adding === true,
                    refusedValue:
                      context.leavesRefused === true
                        ? refused.find(
                            (one) => one.id === id && one.key === column.key,
                          )?.value
                        : undefined,
                    hint: context.hint?.(column),
                    asTyped: kind.asTyped,
                    // A length's editor offers its own units, as part of its value.
                    units:
                      column.kind === "number"
                        ? column.units?.offered
                        : undefined,
                    onUnit:
                      context.onUnit &&
                      ((unit: string) => {
                        context.onUnit?.(column, unit);
                      }),
                  }
                : {})}
              id={editorId(column, scope)}
              column={column}
              value={value}
              typed=""
              invalid={wrong !== undefined}
              describedBy={
                wrong === undefined ? undefined : problemId(column, scope)
              }
              problem={wrong}
              readOnly={false}
              adding={addingIn(context, column)}
              onDone={(edited, how) => {
                finish(context, column, edited, how, save);
              }}
              onCancel={() => {
                stop(id, column, scope);
              }}
            />
          </div>
        ),
        onStart: () => {
          setProblem(id, column.key);
          setOpen({ id, key: column.key });
          selectSoon(editorId(column, scope));
        },
        problem: ownField ? undefined : wrong,
      };
    };

  // Names what is wrong with a record's values, each under its row, as when it was given, such as
  // when the record is added.
  const refuse = (
    id: string,
    found: readonly { key: string; message: string }[],
  ) => {
    setProblems(found.map(({ key, message }) => ({ id, key, message })));
  };

  // Opens a value's editor again on the value the server refused after it closed, outlined in red
  // with the reason under it, as a value refused on the page is; Esc puts the value back. Says
  // whether it could: not once the panel has gone, as when closed before the server answered, nor
  // while another value's editor is open, whose typing it would take away.
  const refuseSaved = (
    context: RecordEditingContext<Rec, Change>,
    column: Column<Rec, Change>,
    value: CellValue,
    reason: string,
  ): boolean => {
    const editing = openNow.current;
    if (
      !stillShown.current ||
      (editing !== undefined &&
        (editing.id !== context.id || editing.key !== column.key))
    ) {
      return false;
    }
    setHeldBack({ id: context.id, key: column.key, value });
    setOpen({ id: context.id, key: column.key });
    setProblem(context.id, column.key, reason);
    selectSoon(editorId(column, scopeOf(context)));
    return true;
  };

  // Names what is wrong with the values being entered, with focus on the first of them shown.
  const refuseEntered = (
    id: string,
    found: readonly { column: string; message: string }[],
    shown: readonly Column<Rec, Change>[],
  ) => {
    refuse(
      id,
      found.map(({ column, message }) => ({ key: column, message })),
    );
    const keys = new Set(found.map(({ column }) => column));
    // Every problem is in one of the columns shown. Only a form adding a
    // record names what was entered.
    focusValue(
      shown.find(({ key }) => keys.has(key)) as Column<Rec, Change>,
      "new-record",
    );
  };

  // What Add finds with the values being entered: each one refused, under its row, in place of
  // whatever else is found for that row.
  const withRefused = (
    id: string,
    shown: readonly Pick<Column<never>, "key">[],
    found: readonly { column: string; message: string }[],
  ) => {
    const entered = refused
      .filter(
        (one) => one.id === id && shown.some(({ key }) => key === one.key),
      )
      .map(({ key, message }) => ({ column: key, message }));
    return [
      ...entered,
      ...found.filter(
        ({ column }) => !entered.some((one) => one.column === column),
      ),
    ];
  };

  // Whether an editor stays open for the record, as one holding a value it will not give up does.
  const unfinished = (id: string) => open?.id === id;

  // Whether the record's fields hold a value not saved, which leaving them would lose: one refused, or
  // in an editor still open.
  const holdsUnsaved = (id: string) =>
    unfinished(id) || refused.some((one) => one.id === id);

  return {
    closeStale,
    editingOf,
    refuse,
    refuseSaved,
    refuseEntered,
    withRefused,
    unfinished,
    holdsUnsaved,
  };
}

// Whether a column's values are changed with an editor of their kind's own, rather than as text.
const hasEditor = (column: Pick<Column<never>, "kind">) =>
  cellKinds[column.kind].Editor !== undefined;

// Whether a field is typed into, such as a text, rather than chosen from a list or ticked.
const typedInto = (column: Pick<Column<never>, "kind">) => {
  const { Editor, toggled } = cellKinds[column.kind];
  return Editor === undefined && toggled === undefined;
};

// The first of a form's fields typed into, such as Name, or else its first.
export const firstTypedInto = <Field extends Pick<Column<never>, "kind">>(
  fields: readonly Field[],
): Field | undefined => fields.find(typedInto) ?? fields[0];
