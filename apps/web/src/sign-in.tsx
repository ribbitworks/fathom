// SPDX-License-Identifier: Apache-2.0

// The sign-in page: an email address and password, checked with the same schema as the server, a
// plain message for each refusal, in the server's words where it gives some, and then the page the
// user was trying to reach.

import {
  type SignInRequest,
  sessionIdleMinutes,
  signInRequestSchema,
} from "@fathom/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  Center,
  Paper,
  PasswordInput,
  Stack,
  VisuallyHidden,
} from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Brand } from "./brand.tsx";
import { EmailField } from "./email-field.tsx";
import { pageClasses } from "./page-styles.ts";
import { describeProblem } from "./api.ts";
import { safeRedirect, signIn, type SignInResult } from "./session.ts";

const messages = new Map<Exclude<SignInResult, "signed-in">, string>([
  ["refused", "That email address and password do not match an account."],
  ["too-many-attempts", "Too many attempts. Wait a minute, then try again."],
]);

const notReached = "Fathom could not reach its server. Try again in a moment.";

const idleMessageId = "signed-out-idle";

export function SignIn({
  redirect,
  idle = false,
}: {
  redirect: string | undefined;
  idle?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string>();
  const form = useForm<SignInRequest>({
    resolver: zodResolver(signInRequestSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: SignInRequest) {
    setProblem(undefined);
    let result;
    try {
      result = await signIn(values);
    } catch (error) {
      setProblem(describeProblem(error, notReached));
      return;
    }
    if (result !== "signed-in") {
      setProblem(messages.get(result));
      return;
    }
    // Nothing loaded for an earlier user, whose session may have ended, is shown to this one.
    queryClient.clear();
    router.history.push(safeRedirect(redirect));
  }

  return (
    <Center mih="100vh" p="md" className={pageClasses.signIn}>
      <Stack w="100%" maw={360} gap="xl">
        <Center>
          <Brand size="large" />
        </Center>
        <Paper withBorder p="xl">
          <form
            noValidate
            aria-describedby={idle && !problem ? idleMessageId : undefined}
            onSubmit={(event) => void form.handleSubmit(submit)(event)}
          >
            <Stack>
              <VisuallyHidden component="h1">Sign in</VisuallyHidden>
              {problem ? (
                <Alert color="red" role="alert">
                  {problem}
                </Alert>
              ) : (
                idle && (
                  <Alert id={idleMessageId} role="status">
                    Signed out after {sessionIdleMinutes} minutes without use.
                  </Alert>
                )
              )}
              <EmailField
                autoComplete="username"
                refused={errors.email !== undefined}
                {...form.register("email")}
              />
              <PasswordInput
                label="Password"
                autoComplete="current-password"
                error={errors.password && "Password needed"}
                {...form.register("password")}
              />
              <Button type="submit" loading={isSubmitting}>
                Sign in
              </Button>
            </Stack>
          </form>
        </Paper>
      </Stack>
    </Center>
  );
}
