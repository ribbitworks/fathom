// SPDX-License-Identifier: Apache-2.0

// A table's search field.

import { Input, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { composingWord } from "./composing.ts";
import { Icon } from "./icons.tsx";
import { recordTableClasses } from "./page-styles.ts";

// Whether Fathom's own find key was pressed: Cmd+F on a Mac, and Ctrl+F elsewhere, where Ctrl+F is
// left to the Mac's text fields.
function isFind(event: globalThis.KeyboardEvent, mac: boolean): boolean {
  const command = mac
    ? event.metaKey && !event.ctrlKey
    : event.ctrlKey && !event.metaKey;
  return command && !event.altKey && event.key.toLowerCase() === "f";
}

// The search field. Cmd+F on a Mac, or Ctrl+F elsewhere, focuses it from anywhere on the page
// except a dialog; Esc clears it, or, once it is empty, leaves it, for the table where the page
// says where to go, and its clear button clears it and leaves it focused. The first change after it
// is focused adds to the address's history, and the rest replace it, so Back undoes a whole search;
// clearing with the button adds to it too, so Back brings the search back.
export function TableSearch({
  label,
  value,
  onChange,
  onLeave,
}: {
  label: string;
  value: string;
  onChange: (text: string, replace: boolean) => void;
  onLeave?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  // What is typed is kept here as well as in the address, so typing never waits on the address.
  const [text, setText] = useState(value);
  // What has been sent to the address and not yet come back, in order, and the address's value when
  // last seen. A value that comes back is one this field sent, and is let pass; any other, such as
  // from Back or Clear all, replaces what is typed, and the next change adds to history again.
  const [pending, setPending] = useState<string[]>([]);
  const [seen, setSeen] = useState(value);
  const [changed, setChanged] = useState(false);
  if (value !== seen) {
    setSeen(value);
    const at = pending.indexOf(value);
    if (at === -1) {
      setPending([]);
      setText(value);
      setChanged(false);
    } else {
      setPending(pending.slice(at + 1));
    }
  }

  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    const onKey = (event: globalThis.KeyboardEvent) => {
      const inDialog =
        document.activeElement?.closest('[role="dialog"]') != null;
      if (event.defaultPrevented || inDialog || !isFind(event, mac)) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const change = (next: string, replace = changed) => {
    setText(next);
    setPending((sent) => [...sent, next]);
    onChange(next, replace);
    setChanged(true);
  };

  return (
    <TextInput
      ref={input}
      className={recordTableClasses.tableSearch}
      aria-label={label}
      placeholder="Search"
      leftSection={<Icon name="search" />}
      rightSection={
        text === "" ? undefined : (
          <Input.ClearButton
            aria-label="Clear search"
            onClick={() => {
              change("", false);
              input.current?.focus();
            }}
          />
        )
      }
      rightSectionPointerEvents="all"
      value={text}
      autoComplete="off"
      onFocus={() => {
        setChanged(false);
      }}
      onChange={(event) => {
        change(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || composingWord(event)) return;
        event.preventDefault();
        if (text === "") {
          if (onLeave === undefined) input.current?.blur();
          else onLeave();
        } else {
          change("");
        }
      }}
    />
  );
}
