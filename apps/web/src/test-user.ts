// SPDX-License-Identifier: Apache-2.0

// User events with no pause between keys or clicks, which tests under jsdom don't need. Each action
// starts fresh, as the library's own calls do, so nothing carries from one test to the next. A test
// file takes userEvent from here in place of the library where that is measured faster.

import { userEvent as events } from "@testing-library/user-event";

const quick = { delay: null } as const;

export const userEvent = {
  clear: (element: Element) => events.clear(element),
  click: (element: Element) => events.click(element, quick),
  keyboard: (text: string) => events.keyboard(text, quick),
  paste: (data: string) => events.paste(data, quick),
  tab: () => events.tab(quick),
  type: (element: Element, text: string) => events.type(element, text, quick),
};
