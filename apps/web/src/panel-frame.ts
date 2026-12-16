// SPDX-License-Identifier: Apache-2.0

// The mark on a side panel's frame, for what inside it follows the panel's size or keeps focus in
// it, and the panel a control is in.

export const frameMark = "data-panel-frame";
export const panelFrame = `[${frameMark}]`;

// The side panel a control is in, while it is open.
export function openPanelOf(
  control: HTMLElement | undefined,
): () => HTMLElement | undefined {
  const panel = control?.closest<HTMLElement>(panelFrame);
  return () => (panel?.isConnected === true ? panel : undefined);
}

// Where focus goes when a control in a side panel is gone: the panel's title while the panel is
// open, or else what is found otherwise, as for a control outside any panel.
export function panelTitleOr(
  control: HTMLElement | undefined,
  otherwise: () => HTMLElement | null,
): () => HTMLElement | null {
  const openPanel = openPanelOf(control);
  return () => {
    const panel = openPanel();
    return panel === undefined ? otherwise() : panel.querySelector("h2");
  };
}
