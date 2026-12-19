// SPDX-License-Identifier: Apache-2.0

// The pages shown when something goes wrong: the server could not be reached or the page failed,
// each with Try again, or the address names no page. Like sign-in, they show only Fathom's name and
// mark above the message.

import { Alert, Anchor, Button, Center, Stack, Text } from "@mantine/core";
import {
  type ErrorComponentProps,
  Link,
  useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { describeProblem, failureOf } from "./api.ts";
import { Brand } from "./brand.tsx";
import { pageClasses } from "./page-styles.ts";

function ProblemPage({ children }: { children: ReactNode }) {
  return (
    <Center mih="100vh" p="md" className={pageClasses.signIn}>
      <Stack w="100%" maw={400} gap="xl" align="center">
        <Brand size="large" />
        {children}
      </Stack>
    </Center>
  );
}

function FailedPage({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <ProblemPage>
      <Alert color="red" role="alert" w="100%">
        {children}
      </Alert>
      <Button onClick={() => void router.invalidate()}>Try again</Button>
    </ProblemPage>
  );
}

// What fails while a page is drawn and is no request is the page's own fault, which the browser's
// console names for whoever looks into it; a refusal is put as any other is.
export function RouteProblem({ error }: ErrorComponentProps) {
  const { kind } = failureOf(error);
  return (
    <FailedPage>
      {kind === "fault in the page"
        ? "Something went wrong on this page."
        : kind === "no answer"
          ? "Fathom could not reach its server."
          : describeProblem(error, "Fathom could not open this page.")}
    </FailedPage>
  );
}

export function PageNotFound() {
  return (
    <ProblemPage>
      <Text>There is no page at this address.</Text>
      <Anchor component={Link} to="/">
        Go to the start page
      </Anchor>
    </ProblemPage>
  );
}
