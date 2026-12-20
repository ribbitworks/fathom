// SPDX-License-Identifier: Apache-2.0

// The fields of the account dialogs: name, email address and roles.

import {
  accountLengths,
  lastAccountManagerWords,
  newAccountSchema,
  type RoleSummary,
} from "@fathom/shared";
import { Anchor, Checkbox, Group, Radio, Stack, Text } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { Controller, type useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { defaultAmong, inListedOrder, nameProblem } from "./accounts.ts";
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
  invalid,
}: {
  role: RoleSummary;
  refused: boolean;
  // The field's refusal, such as no role chosen, given to its first box that can be ticked, so
  // focus goes there in turn with the dialog's other refused fields, and the reason is read with it.
  invalid: { describedBy: string } | undefined;
}) {
  return (
    <Checkbox
      aria-invalid={invalid !== undefined || undefined}
      aria-describedby={invalid?.describedBy}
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
        autoFocus
      />
      <EmailField
        refused={errors.email !== undefined}
        reason={
          errors.email?.type === "server" ? errors.email.message : undefined
        }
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
  const roleErrorId = useId();
  return (
    <Stack gap="md">
      <Controller
        control={form.control}
        name="roleIds"
        render={({ field }) => (
          <Checkbox.Group
            label="Roles"
            value={field.value}
            onChange={(ticked) => {
              const roleIds = inListedOrder(roles, ticked);
              field.onChange(roleIds);
              form.setValue(
                "roleId",
                defaultAmong(roleIds, form.getValues("roleId")),
              );
            }}
            error={errors.roleIds && roleProblem}
            errorProps={{ id: roleErrorId }}
          >
            <Stack gap="sm" mt="xs">
              {roles.map((role) => (
                <RoleBox
                  key={role.id}
                  role={role}
                  refused={refused?.has(role.id) === true}
                  invalid={
                    role.id === firstChoosable && errors.roleIds !== undefined
                      ? { describedBy: roleErrorId }
                      : undefined
                  }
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
