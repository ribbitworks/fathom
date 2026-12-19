// SPDX-License-Identifier: Apache-2.0

// The fields of the account dialogs: name, email address and roles, with the server's refusal of a
// name shown under it.

import {
  accountLengths,
  lastAccountManagerWords,
  newAccountSchema,
  type RoleSummary,
} from "@fathom/shared";
import { Anchor, Checkbox, Group, Radio, Stack, Text } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import { Controller, type useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { defaultAmong, inListedOrder, nameProblem } from "./accounts.ts";
import { refusalOf } from "./api.ts";
import { CountedField } from "./counted-field.tsx";
import { EmailField } from "./email-field.tsx";

const roleProblem = "Choose a role.";

// What the account dialogs edit: the person's name and email address, the roles they hold, and
// which of those is their default.
export const accountFormSchema = newAccountSchema.extend({
  roleIds: z.array(z.uuid()).min(1),
});

export type AccountForm = z.infer<typeof accountFormSchema>;

// One role's tick box, turned off while the server would refuse to take it away, with why in place of
// the role's description, so it reads as why the box is greyed.
function RoleBox({
  role,
  refused,
  inputRef,
}: {
  role: RoleSummary;
  refused: boolean;
  inputRef: Ref<HTMLInputElement> | undefined;
}) {
  return (
    <Checkbox
      ref={inputRef}
      value={role.id}
      label={role.name}
      description={refused ? lastAccountManagerWords : role.description}
      disabled={refused}
    />
  );
}

// An account's name and email address, with the reason under each the form refuses.
export function NameAndEmail({
  form,
}: {
  form: ReturnType<typeof useForm<AccountForm>>;
}) {
  const { errors } = form.formState;
  return (
    <>
      <CountedField
        control={form.control}
        name="name"
        label="Name"
        maximum={accountLengths.name}
        error={nameProblem(errors.name, "Name needed")}
      />
      <EmailField
        refused={errors.email !== undefined}
        {...form.register("email")}
      />
    </>
  );
}

// The account's roles, from every role, each with what it is for, and, with several picked, which
// of them is the default.
export function RolesChoice({
  form,
  roles,
  refused,
}: {
  form: ReturnType<typeof useForm<AccountForm>>;
  roles: readonly RoleSummary[];
  // Roles the server would refuse to take away, turned off.
  refused?: ReadonlySet<string>;
}) {
  const picked = useWatch({ control: form.control, name: "roleIds" });
  const { errors } = form.formState;
  const firstChoosable = roles.find(({ id }) => refused?.has(id) !== true)?.id;
  return (
    <Stack gap="md">
      <Controller
        control={form.control}
        name="roleIds"
        render={({ field }) => (
          <Checkbox.Group
            label="Roles"
            value={field.value}
            onChange={(roleIds) => {
              field.onChange(inListedOrder(roles, roleIds));
              form.setValue(
                "roleId",
                defaultAmong(roleIds, form.getValues("roleId")),
              );
            }}
            error={errors.roleIds && roleProblem}
          >
            <Stack gap="sm" mt="xs">
              {roles.map((role) => (
                <RoleBox
                  key={role.id}
                  role={role}
                  refused={refused?.has(role.id) === true}
                  // A refused Save focuses the field's ref: the first role that can be chosen.
                  inputRef={role.id === firstChoosable ? field.ref : undefined}
                />
              ))}
              <Text size="sm" c="dimmed">
                Custom roles are created on the{" "}
                <Anchor component={Link} to="/roles" inherit>
                  Roles
                </Anchor>{" "}
                page.
              </Text>
            </Stack>
          </Checkbox.Group>
        )}
      />
      {picked.length > 1 && (
        <Controller
          control={form.control}
          name="roleId"
          render={({ field }) => (
            <Radio.Group
              label="Default role"
              value={field.value}
              onChange={field.onChange}
            >
              <Group gap="md" mt="xs">
                {roles
                  .filter(({ id }) => picked.includes(id))
                  .map((role) => (
                    <Radio key={role.id} value={role.id} label={role.name} />
                  ))}
              </Group>
            </Radio.Group>
          )}
        />
      )}
    </Stack>
  );
}

// Puts the server's refusal of a name under the Name field, with focus in it, rather than at the
// dialog's foot.
export const refuseNameIn =
  (form: ReturnType<typeof useForm<AccountForm>>) => (error: Error) => {
    const refusal = refusalOf(error);
    if (refusal?.field !== "name") return;
    form.setError(
      "name",
      { type: "server", message: refusal.reason },
      { shouldFocus: true },
    );
  };

// A failure for the dialog's foot: any but a name's refusal, which shows under the field.
export const footFailure = (error: Error | null): Error | null =>
  error !== null && refusalOf(error)?.field === "name" ? null : error;
