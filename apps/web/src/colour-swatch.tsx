// SPDX-License-Identifier: Apache-2.0

// A small square of a palette colour, beside the colour's name or what it colours, so it is never
// read out on its own. It is square, with rounded corners, so it is never taken for a mark's dot,
// which is round.

import { rem } from "@mantine/core";
import type { CSSProperties, ReactNode } from "react";
import { colourVariable } from "./colours.ts";
import marks from "./status-mark.module.css";

// A swatch's corners: about a fifth of its size, and at least 2px, so a small one still reads as
// rounded rather than as a dot.
const swatchRadius = (size: number) => Math.max(2, Math.round(size / 5));

// The size of a team's colour, beside its name in panels and on cards.
export const teamSwatchSize = 11;

// The room a coloured name's square takes, with the gap after it, as one that keeps its place does.
export const colourPlaceWidth = `calc(${rem(teamSwatchSize)} + var(--fathom-mark-gap))`;

// About how many characters a coloured name's square takes, with the gap after it.
export const colouredNameChars = 3;

export const Swatch = ({
  colour,
  size = 14,
  shown,
  alone = false,
}: {
  colour: string;
  size?: number;
  // The colour as drawn, where it is not the palette colour's filled shade, such as text's.
  shown?: string | undefined;
  // Alone where its place centres it, such as a menu item's icon, with no text to be centred on.
  alone?: boolean;
}) => {
  // Grows with the browser's text size, as the text beside it does.
  const side = rem(size);
  const swatch = (
    <span
      data-colour={colour}
      className={marks.swatch}
      style={{
        width: side,
        height: side,
        borderRadius: rem(swatchRadius(size)),
        backgroundColor: shown ?? colourVariable(colour, "filled"),
      }}
      aria-hidden={alone || undefined}
    />
  );
  if (alone) return swatch;
  return (
    // Centred on its text's capitals, as every mark is.
    <span
      className={[marks.swatchPlace, marks.swatchSpaced].join(" ")}
      style={{ "--mark-size": side } as CSSProperties}
      aria-hidden
    >
      {swatch}
    </span>
  );
};

// Several coloured names in one line, such as the teams in a table's cell, each after its square.
export function ColouredNames({
  names,
}: {
  names: readonly { id: string; name: string; colour: string | null }[];
}) {
  return names.map(({ id, name, colour }, index) => (
    <span key={id}>
      {index > 0 && ", "}
      <ColouredName colour={colour}>{name}</ColouredName>
    </span>
  ));
}

// A name in its colour, as tables, panels and timelines show a team or release that has one: its
// colour's square before it, centred on its text, in the line that holds it, such as a cell's after
// a draft's dot.
export function ColouredName({
  colour,
  keepsPlace = false,
  children,
}: {
  colour: string | null;
  // Whether a name with no colour keeps its square's place, so names in a column line up.
  keepsPlace?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {colour !== null ? (
        <Swatch colour={colour} size={teamSwatchSize} />
      ) : (
        keepsPlace && (
          <span
            data-colour-place
            className={[marks.swatchPlace, marks.swatchSpaced].join(" ")}
            style={{ width: rem(teamSwatchSize) }}
            aria-hidden
          />
        )
      )}
      {children}
    </>
  );
}
