// SPDX-License-Identifier: Apache-2.0

// A diamond marking a single day on a timeline, as a release's Ships on does, drawn in the colour
// its row or record sets.

import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { timelineClasses } from "./page-styles.ts";
import { joined } from "./side-panel.tsx";

export function TimelineDiamond({
  as: Tag = "span",
  left,
  className,
  style,
  children,
  ...rest
}: {
  // A list item where it is one of a lane's marks.
  as?: "span" | "li";
  // Where its day falls, from the left of what holds it.
  left: string;
  // Its place in what holds it, such as under a release's bar.
  className?: string | undefined;
  style?: CSSProperties | undefined;
  children?: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "className" | "style" | "children">) {
  return (
    <Tag
      className={joined(timelineClasses.timelineDiamond, className)}
      style={{ ...style, left }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
