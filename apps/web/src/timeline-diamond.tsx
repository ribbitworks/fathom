// SPDX-License-Identifier: Apache-2.0

// A diamond marking a single day on a timeline, as a release's Ships on does, drawn in the colour
// its row or record sets.

import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import classes from "./pages.module.css";
import { joined } from "./side-panel.tsx";

export function TimelineDiamond({
  as: Tag = "span",
  left,
  focusable = false,
  className,
  style,
  children,
  ...rest
}: {
  // A list item where it is one of a lane's marks.
  as?: "span" | "li";
  // Where its day falls, from the left of what holds it.
  left: string;
  // Set for one with a tip that opens nothing, so its tip can be read from the keyboard: focus shows
  // it, as a pointer over it does.
  focusable?: boolean;
  // Its place in what holds it, such as under a release's bar.
  className?: string | undefined;
  style?: CSSProperties | undefined;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "className" | "style" | "children">) {
  return (
    <Tag
      className={joined(classes.timelineDiamond, className)}
      style={{ ...style, left }}
      tabIndex={focusable ? 0 : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
