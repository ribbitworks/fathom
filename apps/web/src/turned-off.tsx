// SPDX-License-Identifier: Apache-2.0

// A control turned off, with the line saying why, which describes the control for screen readers.

import {
  Button,
  type ButtonProps,
  Stack,
  Text,
  type TextProps,
  VisuallyHidden,
} from "@mantine/core";
import { type ComponentType, type ReactNode, useId } from "react";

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
// no reason.
export function useTurnedOff(
  reason: string | undefined,
  Line: ComponentType<ReasonLineProps> = ReasonLine,
): { control: TurnedOffControl; line: ReactNode } {
  const id = useId();
  if (reason === undefined) return { control: { disabled: false }, line: null };
  return {
    control: { disabled: true, "aria-describedby": id },
    line: <Line id={id}>{reason}</Line>,
  };
}

// A button turned off while it has a reason, with the reason in a line under it.
export function ReasonedButton({
  reason,
  id,
  onClick,
  children,
  ...button
}: {
  reason: string | undefined;
  id?: string;
  type?: "button" | "submit";
  onClick?: () => void;
  children: ReactNode;
} & Omit<ButtonProps, "children" | "disabled">) {
  const { control, line } = useTurnedOff(reason);
  return (
    <WithReason>
      <Button id={id} {...button} {...control} onClick={onClick}>
        {children}
      </Button>
      {line}
    </WithReason>
  );
}
