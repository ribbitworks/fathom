// SPDX-License-Identifier: Apache-2.0

// Writing folded among other things, with Show more under it: a note as a panel shows it, and a
// message's words in the change history.

import { px, Spoiler, useMantineTheme } from "@mantine/core";
import { type ReactNode, useState } from "react";
import classes from "./folded-note.module.css";
import { NoteView } from "./note-view.tsx";

// About a dozen lines of a note's text, in pixels at the default text size, as Spoiler takes it.
const foldHeight = 256;

export const foldControl = classes.control;

// A note folded to about a dozen lines, fading out. Where it has a panel of its own, Show more opens
// it there; elsewhere it shows the note in full in place, with Show less to fold it again.
export function FoldedNote({
  name,
  note,
  onOpen,
}: {
  // What the note is, such as its column's name, which its Show more is named for.
  name: string;
  note: string;
  onOpen?: (() => void) | undefined;
}) {
  return (
    <Folded name={name} height={foldHeight} onOpen={onOpen} fades>
      <NoteView note={note} />
    </Folded>
  );
}

// A message's words, as the history shows them, folded after two lines.
export function FoldedWords({ name, words }: { name: string; words: string }) {
  const { fontSizes, lineHeights } = useMantineTheme();
  // Two lines of small text, in pixels, as Spoiler takes it.
  const twoLines = 2 * Number(px(fontSizes.sm)) * Number(lineHeights.sm);
  return (
    <Folded name={name} height={twoLines}>
      {words}
    </Folded>
  );
}

function Folded({
  name,
  height,
  onOpen,
  fades = false,
  children,
}: {
  name: string;
  height: number;
  onOpen?: (() => void) | undefined;
  // Whether the last lines fade out, which only a long fold has room for.
  fades?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Spoiler
      maxHeight={height}
      showLabel="Show more"
      hideLabel="Show less"
      showAriaLabel={`Show more of ${name}`}
      hideAriaLabel={`Show less of ${name}`}
      expanded={open}
      onExpandedChange={(expanded) => {
        if (onOpen === undefined) setOpen(expanded);
        else onOpen();
      }}
      classNames={{
        root: classes.root,
        content: classes.content,
        control: classes.control,
      }}
      data-open={open || undefined}
      data-fades={fades || undefined}
    >
      {children}
    </Spoiler>
  );
}
