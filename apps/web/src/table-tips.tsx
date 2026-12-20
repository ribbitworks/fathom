// SPDX-License-Identifier: Apache-2.0

// One tooltip for a whole table, giving the tip of whatever the pointer is over, or of the first
// thing offering one in the cell with keyboard focus, since a tooltip for each of thousands of cells
// would slow a large table down. Anything in the table offers a tip by carrying it in the attribute
// named here. Outside such a table, a tip is a tooltip of its own.

import { Tooltip } from "@mantine/core";
import {
  createContext,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  useContext,
  useState,
} from "react";
import styles from "./table-tips.module.css";

export const tipAttribute = "data-tip";

// Whether what is drawn is inside a table whose one tooltip gives its tips.
const InTableTips = createContext(false);

const withTip = `[${tipAttribute}]`;

// Whether a key was pressed since the pointer last was, so focus shows its tip only when keys moved
// it, or moved it on, such as Enter down a table after a change. Focus the page sets as it opens,
// such as on a panel's title opened from a link, or after a click, shows none.
let keysSincePointer = false;
const listen = { capture: true } as const;
document.addEventListener(
  "keydown",
  () => {
    keysSincePointer = true;
  },
  listen,
);
document.addEventListener(
  "pointerdown",
  () => {
    keysSincePointer = false;
  },
  listen,
);

// Inside another, such as a timeline in its table, it leaves the tips to that one, so each shows once.
export function TableTips({ children }: { children: ReactNode }) {
  return useContext(InTableTips) ? children : <OneTip>{children}</OneTip>;
}

// A tip for keyboard focus shows under its cell, since focus moves down a table, as Enter moves it
// after a change, and a tip over the cell would cover the row just changed; with no room under it,
// at the window's foot, it shows before the cell instead.
type TipPlace = "top" | "bottom";
const focusMiddlewares = {
  flip: { fallbackPlacements: ["left" as const] },
  shift: true,
  inline: false,
};

function OneTip({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<{
    element: HTMLElement;
    text: string;
    place: TipPlace;
  }>();
  const showTipOf = (element: HTMLElement | null, place: TipPlace) => {
    setTip((current) =>
      element === null
        ? undefined
        : current?.element === element && current.place === place
          ? current
          : {
              element,
              text: element.getAttribute(tipAttribute) as string,
              place,
            },
    );
  };
  const hideTip = () => {
    setTip(undefined);
  };
  return (
    <div
      className={styles.tips}
      onMouseOver={(event: MouseEvent<HTMLElement>) => {
        showTipOf(
          (event.target as HTMLElement).closest<HTMLElement>(withTip),
          "top",
        );
      }}
      onMouseLeave={hideTip}
      onFocus={(event: FocusEvent<HTMLElement>) => {
        if (!keysSincePointer) return;
        showTipOf(
          event.target.closest<HTMLElement>(withTip) ??
            event.target.querySelector<HTMLElement>(withTip),
          "bottom",
        );
      }}
      onBlur={hideTip}
    >
      {tip !== undefined && (
        <Tooltip
          opened
          label={tip.text}
          target={tip.element}
          position={tip.place}
          mod={{ place: tip.place }}
          {...(tip.place === "bottom" ? { middlewares: focusMiddlewares } : {})}
          className={styles.tip}
        />
      )}
      <InTableTips value>{children}</InTableTips>
    </div>
  );
}

// Something small offering a tip, such as a draft's dot: through the table's one tooltip inside a
// table, and otherwise its own tooltip.
export function Tipped({
  tip,
  className,
  children,
}: {
  tip: string;
  // The tipped element's own classes, so it needs no wrapper of its own, which in a row of boxes
  // would add a line's height.
  className?: string | undefined;
  children: ReactNode;
}) {
  const inTable = useContext(InTableTips);
  return inTable ? (
    <span className={className} {...{ [tipAttribute]: tip }}>
      {children}
    </span>
  ) : (
    <Tooltip label={tip} withinPortal>
      <span className={className}>{children}</span>
    </Tooltip>
  );
}
