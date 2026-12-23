// SPDX-License-Identifier: Apache-2.0

// A control turned off, with the line saying why, which describes the control for screen readers.

import {
  Button,
  type ButtonProps,
  Stack,
  Text,
  type TextProps,
  Tooltip,
  type TooltipProps,
  VisuallyHidden,
} from "@mantine/core";
import {
  type ComponentType,
  type ReactElement,
  type ReactNode,
  cloneElement,
  useId,
  useMemo,
} from "react";
import { NamedWords } from "./named-words.tsx";
import { type TipTarget, useTipShown } from "./tip-shown.ts";

// The room between a control and its reason line, so the line reads as the control's.
export const reasonGap = 2;

export interface ReasonLineProps {
  id: string;
  children: ReactNode;
}

// The line under a form's control, placed as its control's layout wants.
export function ReasonLine({
  id,
  children,
  ...placed
}: ReasonLineProps & Pick<TextProps, "ta" | "ml">) {
  return (
    <Text id={id} size="xs" c="dimmed" {...placed}>
      {children}
    </Text>
  );
}

// The line for screen readers alone, where the reason is shown another way, such as an icon's tip.
export const HiddenReasonLine = ({ id, children }: ReasonLineProps) => (
  <VisuallyHidden id={id}>{children}</VisuallyHidden>
);

// A control's reason as its tip, with HiddenReasonLine for screen readers. It stays in the tree with
// no reason, so a control that turns on where it is keeps its focus.
export function ReasonTip({
  reason,
  position,
  children,
}: {
  reason: string | undefined;
  children: ReactElement<Partial<TipTarget>>;
} & Pick<TooltipProps, "position">) {
  const { shown, target } = useTipShown();
  const own = children.props;
  return (
    <Tooltip
      label={reason}
      opened={reason !== undefined && shown}
      {...(position === undefined ? {} : { position })}
    >
      {cloneElement(children, {
        onMouseEnter: () => {
          own.onMouseEnter?.();
          target.onMouseEnter();
        },
        onMouseLeave: () => {
          own.onMouseLeave?.();
          target.onMouseLeave();
        },
        onFocus: () => {
          own.onFocus?.();
          target.onFocus();
        },
        onBlur: () => {
          own.onBlur?.();
          target.onBlur();
        },
        onKeyDown: (event) => {
          own.onKeyDown?.(event);
          target.onKeyDown(event);
        },
      })}
    </Tooltip>
  );
}

// The line above a table saying why a control in its page's heading is turned off, kept apart from
// the heading so the heading stays one line.
export function TableReasonLine({ id, children }: ReasonLineProps) {
  return (
    <Text id={id} size="sm" c="dimmed" mb="sm">
      {children}
    </Text>
  );
}

// The line under a control at the right of a row, ending under it. A line wider than its control runs
// on under those before it, rather than pushing them away.
export function RightReasonLine(props: ReasonLineProps) {
  return <ReasonLine {...props} ta="right" ml="-20rem" />;
}

// A control with its reason line under it, lined up at the start of the control.
function WithReason({ children }: { children: ReactNode }) {
  return (
    <Stack gap={reasonGap} align="flex-start">
      {children}
    </Stack>
  );
}

export interface TurnedOffControl {
  disabled: boolean;
  "aria-describedby"?: string;
}

// A heading's button that adds something, given with no id or reason where it is only measured.
export interface AddButtonUse extends TurnedOffControl {
  id?: string;
  onClick: () => void;
}

// The props that turn the control off and tie it to its line, and the line, or none while there is
// no reason. The line is kept while the reason is the same, so a table drawing it above its rows
// needn't draw them again.
export function useTurnedOff(
  reason: string | undefined,
  Line: ComponentType<ReasonLineProps> = ReasonLine,
): { control: TurnedOffControl; line: ReactNode } {
  const id = useId();
  const line = useMemo(
    () =>
      reason === undefined ? null : (
        <Line id={id}>
          <NamedWords words={reason} />
        </Line>
      ),
    [reason, Line, id],
  );
  if (reason === undefined) return { control: { disabled: false }, line };
  return { control: { disabled: true, "aria-describedby": id }, line };
}

// A button turned off while it has a reason, with the reason in a line under it, or while it is
// disabled for a reason it needn't say, such as a save under way.
export function ReasonedButton({
  reason,
  id,
  onClick,
  disabled = false,
  children,
  ...button
}: {
  reason: string | undefined;
  id?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
  children: ReactNode;
} & Omit<ButtonProps, "children" | "disabled">) {
  const { control, line } = useTurnedOff(reason);
  return (
    <WithReason>
      <Button
        id={id}
        {...button}
        {...control}
        disabled={disabled || control.disabled}
        onClick={onClick}
      >
        {children}
      </Button>
      {line}
    </WithReason>
  );
}
