// SPDX-License-Identifier: Apache-2.0

// Where the list a typed character opens stands: under the character, shortened to the room there,
// so it covers neither the words above nor the messages before them; above it only where too little
// room is left below.

import type { SuggestionOptions } from "@tiptap/suggestion";
import { menuWindowGap } from "./theme.ts";

type Place = Pick<SuggestionOptions, "flip" | "floatingUi">;
type Middleware = NonNullable<
  NonNullable<Place["floatingUi"]>["middleware"]
>[number];

// Between the character and the list, as the editor places it.
const gap = 4;
// About two accounts, each a name with a role under it, the second a little short at the least.
const leastBelow = 96;

// The side a list goes on, and the height it has there, given its whole height.
export function listPlace(
  character: { top: number; bottom: number },
  whole: number,
  windowHeight: number,
): { placement: "top-start" | "bottom-start"; room: number } {
  const below = windowHeight - character.bottom - gap - menuWindowGap;
  const above = character.top - gap - menuWindowGap;
  return below >= Math.min(whole, leastBelow) || below >= above
    ? { placement: "bottom-start", room: below }
    : { placement: "top-start", room: above };
}

const roomVariable = "--suggestion-room";

const inItsRoom: Middleware = {
  name: "inItsRoom",
  fn: ({ elements, placement }) => {
    const layer = elements.floating;
    const place = listPlace(
      elements.reference.getBoundingClientRect(),
      layer.firstElementChild?.scrollHeight ?? 0,
      window.innerHeight,
    );
    const room = `${String(Math.max(0, Math.floor(place.room)))}px`;
    if (
      placement === place.placement &&
      layer.style.getPropertyValue(roomVariable) === room
    ) {
      return {};
    }
    layer.style.setProperty(roomVariable, room);
    return { reset: { placement: place.placement, rects: true } };
  },
};

export const suggestionPlace: Place = {
  flip: false,
  floatingUi: { middleware: [inItsRoom] },
};
