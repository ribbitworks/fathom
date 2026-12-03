// SPDX-License-Identifier: Apache-2.0

// Focus for an editor as it opens: taken the moment it is drawn, with the caret after its text.

// Given as a control's ref, focuses it as it is drawn, before another key can arrive, without
// scrolling to where it is first drawn, such as a popover not yet placed. As one function, it
// focuses the control only once, not on every draw.
export function focusAsDrawn(control: HTMLElement | null): void {
  control?.focus({ preventScroll: true });
}

// Puts the caret after a box's text as it takes focus, so keys typed fast follow what is there.
export function caretToEnd({
  currentTarget,
}: {
  currentTarget: HTMLInputElement;
}): void {
  const { length } = currentTarget.value;
  currentTarget.setSelectionRange(length, length);
}
