// SPDX-License-Identifier: Apache-2.0

// The password Fathom generated for an account, shown this once, hidden until asked for, with a
// button to copy it either way.

import { Button, Group, PasswordInput, Stack, Text } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { useEffect } from "react";
import { pageClasses } from "./page-styles.ts";

export function GeneratedPassword({
  name,
  password,
  copied,
  onCopied,
  onDone,
}: {
  // Whose account it is for.
  name: string;
  password: string;
  // Whether it has been copied since it was shown.
  copied: boolean;
  onCopied: () => void;
  onDone: () => void;
}) {
  const clipboard = useClipboard();
  const firstCopied = clipboard.copied && !copied;
  useEffect(() => {
    if (firstCopied) onCopied();
  }, [firstCopied, onCopied]);
  return (
    <Stack>
      <Text size="sm">
        This password is shown only once. {name} must change it at the next
        sign-in.
      </Text>
      <Group gap="xs" wrap="nowrap">
        {/* Plain grey text rather than a field, since it cannot be changed. */}
        <PasswordInput
          aria-label="Password"
          value={password}
          readOnly
          variant="filled"
          flex={1}
          classNames={{ innerInput: pageClasses.generatedPassword }}
          visibilityToggleFocusable
          visibilityToggleButtonProps={{ "aria-label": "Show password" }}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onCopy={(event) => {
            // A browser copies nothing from a password it hides.
            if (event.currentTarget.type === "text") onCopied();
          }}
        />
        {/* The button that made the password took focus with it. */}
        <Button
          variant="default"
          autoFocus
          onClick={() => {
            clipboard.copy(password);
          }}
        >
          {clipboard.copied ? "Copied" : "Copy"}
        </Button>
      </Group>
      <Group justify="flex-end">
        <Button onClick={onDone}>Done</Button>
      </Group>
    </Stack>
  );
}
