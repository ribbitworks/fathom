// SPDX-License-Identifier: Apache-2.0

// Fathom's menus, which a click on their blank space closes, opened from a control or beside a
// point on the screen, and the groups of choices in them.

import {
  Button,
  type ButtonProps,
  Menu,
  type MenuDropdownProps,
  type MenuItemProps,
  type MenuProps,
  Text,
  VisuallyHidden,
} from "@mantine/core";
import {
  type ComponentPropsWithRef,
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useId,
  useState,
} from "react";
import classes from "./app-menu.module.css";
import { Icon } from "./icons.tsx";
import { changeWordClasses } from "./page-styles.ts";
import { HiddenReasonLine, ReasonTip, useTurnedOff } from "./turned-off.tsx";

export const closesOnBlankClick =
  (close: () => void) => (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const item = "button, a, input, textarea, select, label, [role='menuitem']";
    if (!target.closest(item)) close();
  };

// A point on the screen, in the window's coordinates, that a menu opens beside.
export interface ScreenPoint {
  x: number;
  y: number;
  // The height of the element whose top the point is, so a menu turned up for want of room below
  // sits clear of it.
  height?: number;
}

export const noPoint: ScreenPoint = { x: 0, y: 0 };

export const clickedPoint = (event: MouseEvent): ScreenPoint => ({
  x: event.clientX,
  y: event.clientY,
});

// An element's start and height, where a menu opened from its keys or its button goes, below it.
export const boxOf = (element: Element): ScreenPoint => {
  const { left, top, height } = element.getBoundingClientRect();
  return { x: left, y: top, height };
};

// A menu beside a point on the screen, such as where a row or card was right-clicked. It stays
// drawn while closed, at the point it last opened at, since a menu notes where focus was only as
// it opens, to put it back when it closes. Mantine's Menu.ContextMenu would do the same, but it
// stops text being selected in whatever it opens from.
export function MenuAtPoint({
  at,
  opened,
  onClose,
  children,
}: {
  at: ScreenPoint;
  opened: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Menu
      opened={opened}
      onClose={onClose}
      position="bottom-start"
      withinPortal
      hideDetached={false}
    >
      <Menu.Target>
        <span
          aria-hidden="true"
          className={classes.pointAnchor}
          style={{ left: at.x, top: at.y, height: at.height ?? 0 }}
        />
      </Menu.Target>
      <Menu.Dropdown onClick={closesOnBlankClick(onClose)}>
        {children}
      </Menu.Dropdown>
    </Menu>
  );
}

const CloseMenu = createContext<() => void>(() => undefined);

export function AppMenu({
  children,
  defaultOpened = false,
  onOpenChange,
  ...props
}: Omit<MenuProps, "opened" | "onChange"> & {
  children: ReactNode;
  // Told each time the menu opens or closes.
  onOpenChange?: (opened: boolean) => void;
}) {
  const [opened, setOpened] = useState(defaultOpened);
  const change = (next: boolean) => {
    setOpened(next);
    onOpenChange?.(next);
  };
  return (
    <Menu {...props} opened={opened} onChange={change}>
      <CloseMenu.Provider
        value={() => {
          change(false);
        }}
      >
        {children}
      </CloseMenu.Provider>
    </Menu>
  );
}

function AppMenuDropdown(props: MenuDropdownProps) {
  const close = useContext(CloseMenu);
  return <Menu.Dropdown {...props} onClick={closesOnBlankClick(close)} />;
}

AppMenu.Target = Menu.Target;
AppMenu.Dropdown = AppMenuDropdown;

// The tick before a menu item, shown while it is chosen, keeping its room while not.
export function Tick({ chosen }: { chosen: boolean }) {
  return (
    <span className={classes.choiceTick} data-chosen={chosen || undefined}>
      <Icon name="check" />
    </span>
  );
}

// A group of choices in a menu, under a label where it shares the menu, the chosen one ticked.
export function MenuChoices<Value extends string>({
  label,
  spokenLabel,
  choices,
  chosen,
  onChoose,
  divided = true,
  after,
}: {
  // Left out where the choices are the whole menu, which its button names.
  label?: string | undefined;
  // Read aloud for choices with no label shown, whose words alone don't say what they choose.
  spokenLabel?: string | undefined;
  // Each choice's words, with any marks they carry, such as a draft's dot, and any note dimmed at
  // its end, such as the day a saved view opens on.
  choices: readonly {
    value: Value;
    label: ReactNode;
    note?: string | undefined;
  }[];
  chosen: Value | undefined;
  onChoose: (value: Value) => void;
  // False where the menu sets the group apart itself.
  divided?: boolean;
  // Items of the group that can't be chosen, after the choices.
  after?: ReactNode;
}) {
  return (
    <>
      {divided && <Menu.Divider />}
      <MenuGroup label={label} spokenLabel={spokenLabel}>
        {choices.map((choice) => (
          <Menu.Item
            key={choice.value}
            leftSection={<Tick chosen={chosen === choice.value} />}
            rightSection={
              choice.note !== undefined && (
                <Text span fz="xs" c="dimmed" aria-hidden>
                  {choice.note}
                </Text>
              )
            }
            onClick={() => {
              onChoose(choice.value);
            }}
          >
            {choice.label}
            {choice.note !== undefined && (
              <VisuallyHidden>, {choice.note}</VisuallyHidden>
            )}
            {chosen === choice.value && (
              <VisuallyHidden>, chosen</VisuallyHidden>
            )}
          </Menu.Item>
        ))}
        {after}
      </MenuGroup>
    </>
  );
}

// Items of a menu under a label shown above them, which names their group, so each is read within
// it; or under one only read aloud, where none is shown.
export function MenuGroup({
  label,
  spokenLabel,
  children,
}: {
  label?: string | undefined;
  spokenLabel?: string | undefined;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <>
      {label !== undefined && <Menu.Label id={labelId}>{label}</Menu.Label>}
      <div
        role={
          label === undefined && spokenLabel === undefined ? undefined : "group"
        }
        aria-labelledby={label === undefined ? undefined : labelId}
        aria-label={label === undefined ? spokenLabel : undefined}
      >
        {children}
      </div>
    </>
  );
}

// A line in a menu, such as why the item above it is turned off, which describes that item when
// given its identifier, as ReasonedItem gives it.
export function MenuNote({
  id,
  under = false,
  children,
}: {
  id?: string | undefined;
  // Whether it is the line of the item just above it, so it sits close under that item's words.
  under?: boolean;
  children: ReactNode;
}) {
  return (
    <Text
      id={id}
      fz="xs"
      px="sm"
      pb={4}
      mt={under ? -6 : 0}
      className={changeWordClasses.draftLine}
    >
      {children}
    </Text>
  );
}

const ItemNote = (props: { id: string; children: ReactNode }) => (
  <MenuNote {...props} under />
);

type ReasonedItemProps = {
  reason?: string | undefined;
  // The reason as the item's tip, with its line for screen readers alone, for an item that turns on
  // in place with the menu open, whose line would go as it does, moving the items below.
  tipped?: boolean;
  describedBy?: string | undefined;
  onClick?: () => void;
  children: ReactNode;
} & Omit<MenuItemProps, "children">;

// A menu's item, turned off while it has a reason, with the reason in a line under it that describes
// it, or while a line elsewhere in the menu, with the identifier given, says why. It is marked turned
// off rather than disabled, since the menu's arrow keys skip disabled items, and a screen reader
// would never reach it to hear why.
export function ReasonedItem({
  reason,
  tipped = false,
  describedBy,
  onClick,
  className,
  children,
  ...item
}: ReasonedItemProps) {
  const { line, control } = useTurnedOff(
    reason,
    tipped ? HiddenReasonLine : ItemNote,
  );
  const reasonId = control["aria-describedby"] ?? describedBy;
  const drawn = (
    <Menu.Item
      {...item}
      {...(reasonId === undefined
        ? { onClick, className }
        : {
            "aria-disabled": true,
            "aria-describedby": reasonId,
            closeMenuOnClick: false,
            className: [changeWordClasses.turnedOffItem, className]
              .filter(Boolean)
              .join(" "),
          })}
    >
      {children}
    </Menu.Item>
  );
  return (
    <>
      {tipped ? (
        <ReasonTip
          reason={reason}
          // Beside the item, clear of the menu's button and the items above.
          position="right"
        >
          {drawn}
        </ReasonTip>
      ) : (
        drawn
      )}
      {line}
    </>
  );
}

// A choice in a menu that is on or off, ticked while on. It leaves the menu open, so several may be
// set in one visit; a menu's other choices and actions close it.
export function MenuToggle({
  label,
  on,
  onToggle,
  ...item
}: {
  label: ReactNode;
  on: boolean;
  onToggle: (on: boolean) => void;
} & Pick<ReasonedItemProps, "describedBy" | "disabled">) {
  return (
    <ReasonedItem
      {...item}
      closeMenuOnClick={false}
      leftSection={<Tick chosen={on} />}
      onClick={() => {
        onToggle(!on);
      }}
    >
      {label}
      {on && <VisuallyHidden>, chosen</VisuallyHidden>}
    </ReasonedItem>
  );
}

// The arrow after what a menu or a filter drops from.
export function DownArrow({
  size = 14,
  className,
}: {
  size?: number;
  className?: string | undefined;
}) {
  return (
    <span className={[classes.downArrow, className].filter(Boolean).join(" ")}>
      <Icon name="chevron" size={size} />
    </span>
  );
}

// A button with words that a menu or a filter drops from, which its arrow says. One that opens a
// panel, a page or a dialog has none.
export function DropButton(
  props: ButtonProps & Omit<ComponentPropsWithRef<"button">, keyof ButtonProps>,
) {
  return (
    <Button
      variant="default"
      rightSection={<DownArrow className={classes.buttonArrow} />}
      {...props}
    />
  );
}
