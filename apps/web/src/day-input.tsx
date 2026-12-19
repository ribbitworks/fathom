// SPDX-License-Identifier: Apache-2.0

// The one box Fathom has for typing a day, such as 2026-10-31, and its twin for a month, such as
// 2027-03: it takes only digits and dashes, laid out as they fill it, so 20261031 becomes
// 2026-10-31, while a digit corrected in the middle leaves the rest in place. The box says what to
// type once a whole one is typed that is not one. It gives the day or month once it is whole, and
// undefined until then, and says whether anything is typed, so a box that may be left empty can
// tell empty from unfinished. Assistive technology hears whether one is needed.

import {
  daySample,
  isDay,
  isMonth,
  monthSample,
  typedDay,
  typedInPlace,
  typedMonth,
} from "@fathom/shared";
import { TextInput } from "@mantine/core";
import { useContext, useState } from "react";
import { NewFormEnter } from "./new-form-enter.ts";
import { typeIn } from "./type-in.ts";

export const dayProblem = `Date needed, such as ${daySample}`;
export const dayNeeded = "Date needed";

export const monthProblem = `Month needed, such as ${monthSample}`;
export const monthNeeded = "Month needed";

// What sets a day's box apart from a month's: how what is typed is laid out, when it is whole, how
// long a whole one is, and what a missing or wrong one is refused with.
interface Calendar {
  typed: ReturnType<typeof typedInPlace>;
  isWhole: (text: string) => boolean;
  wholeLength: number;
  wrong: string;
  needed: string;
}

const days: Calendar = {
  typed: typedInPlace(typedDay),
  isWhole: isDay,
  wholeLength: "2026-10-31".length,
  wrong: dayProblem,
  needed: dayNeeded,
};

const months: Calendar = {
  typed: typedInPlace(typedMonth),
  isWhole: isMonth,
  wholeLength: "2027-03".length,
  wrong: monthProblem,
  needed: monthNeeded,
};

type CalendarProps = Parameters<typeof CalendarInput>[0];

export const DayInput = (props: Omit<CalendarProps, "calendar">) => (
  <CalendarInput calendar={days} {...props} />
);

export const MonthInput = (props: Omit<CalendarProps, "calendar">) => (
  <CalendarInput calendar={months} {...props} />
);

function CalendarInput({
  calendar,
  id,
  label,
  labelledBy,
  value,
  description,
  required = true,
  autoFocus = false,
  size,
  placeholder,
  problem,
  notADay = calendar.wrong,
  shown = false,
  onChange,
  onBlur,
  onKeyDown,
}: {
  calendar: Calendar;
  id?: string;
  // Its own label, or the id of what labels it, such as a form's row's.
  label?: string;
  labelledBy?: string;
  value: string | undefined;
  description?: string | undefined;
  // Whether a submitted form needs a day here.
  required?: boolean;
  autoFocus?: boolean;
  size?: string;
  placeholder?: string;
  // What is wrong with the day beside others, if anything.
  problem?: string | undefined;
  // What a typed day that is not one is refused with: by default as a field's own, or, for a
  // record's column, naming the column.
  notADay?: string;
  // Whether to say a missing or partial day is not one, as once a form is submitted.
  shown?: boolean;
  onChange: (day: string | undefined, typed: boolean) => void;
  onBlur?: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const [text, setText] = useState(value ?? "");
  // In a New form, Enter adds, as in every field of one.
  const formEnter = useContext(NewFormEnter);
  // A day chosen elsewhere replaces what the box holds, but never while it is being typed in.
  const [lastValue, setLastValue] = useState(value);
  const [typing, setTyping] = useState(false);
  if (value !== lastValue) {
    setLastValue(value);
    if (!typing && value !== undefined && value !== text) setText(value);
  }
  const whole = calendar.isWhole(text);
  const unfinished = text !== "" && !whole;
  const wrong = unfinished && (shown || text.length >= calendar.wholeLength);
  return (
    <TextInput
      {...(id === undefined ? {} : { id })}
      label={label}
      aria-labelledby={labelledBy}
      {...(size === undefined ? {} : { size })}
      {...(placeholder === undefined ? {} : { placeholder })}
      {...(description === undefined ? {} : { description })}
      onFocus={() => {
        setTyping(true);
      }}
      onBlur={() => {
        setTyping(false);
        onBlur?.();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          event.key === "Enter" &&
          !event.defaultPrevented &&
          formEnter !== undefined
        ) {
          event.preventDefault();
          formEnter();
        }
      }}
      aria-required={required}
      autoComplete="off"
      inputMode="numeric"
      {...(autoFocus ? { "data-autofocus": true } : {})}
      value={text}
      error={
        wrong
          ? notADay
          : shown && required && text === ""
            ? calendar.needed
            : problem
      }
      onChange={(event) => {
        const next = typeIn(event.currentTarget, calendar.typed, text);
        setText(next);
        onChange(calendar.isWhole(next) ? next : undefined, next !== "");
      }}
    />
  );
}
