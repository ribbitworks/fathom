// SPDX-License-Identifier: Apache-2.0

// The Accounts page: every account on the shared table, and the dialogs that create and edit
// accounts, reset passwords, and deactivate and reactivate accounts.

import {
  type Account,
  lastAccountManagerWords,
  type RoleSummary,
  type Permission,
} from "@fathom/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, Loader, Stack, Text } from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { type BaseSyntheticEvent, type ReactNode, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  accountsQuery,
  refusedChanges,
  createAccount,
  footFailure,
  inListedOrder,
  refuseFieldsIn,
  resetPassword,
  setActive,
  updateAccount,
} from "./accounts.ts";
import {
  type AccountForm,
  accountFormSchema,
  NameAndEmail,
  RolesChoice,
} from "./account-fields.tsx";
import { DialogActions, useDialogState, AppDialog } from "./dialog-actions.tsx";
import {
  changesQuestion,
  newRecordQuestion,
  passwordQuestion,
  useDiscardQuestion,
  useEscapeLeaves,
  useFormChanged,
  useTellsChanged,
} from "./discard-question.tsx";
import { focusRefusedSoon } from "./focus.ts";
import { GeneratedPassword } from "./generated-password.tsx";
import { notifySuccess } from "./notices.tsx";
import { rolesQuery } from "./roles.ts";
import { PageHeader } from "./page-header.tsx";
import {
  TableModeSwitch,
  type TableModeProps,
  useTimelineSwitch,
} from "./timeline-switch.tsx";
import { tablePageClasses } from "./page-styles.ts";
import { type SignedInUser, sessionQuery } from "./session.ts";
import {
  accountColumnOrder,
  accountColumns,
  type AccountRow,
  accountRows,
  accountsTable,
  activeWord,
} from "./accounts-table.tsx";
import {
  type AccountAction,
  AccountPanel,
  accountPanelId,
} from "./accounts-panel.tsx";
import { LiveRecordGrid } from "./live-record-grid.tsx";
import { recordMenu } from "./row-menus.tsx";
import { useNarrow } from "./side-panel.tsx";
import { useSavedViews } from "./saved-views.tsx";
import type { View } from "./table-view.ts";

type Dialog =
  | { kind: "create" }
  | {
      kind: "edit";
      account: Account;
      own: boolean;
      // Every account, as the list showed them, for knowing which changes the server refuses.
      accounts: readonly Account[];
    }
  | { kind: "password"; account: Account }
  | {
      kind: "generated";
      account: Account;
      password: string;
      notice: string;
      copied: boolean;
    }
  | { kind: "active"; account: Account; own: boolean };

// The fields of an account's dialog the server may refuse, each refusal shown under its own.
const accountFields = ["name", "email"] as const;

// Puts focus in the first field a dialog refuses, in the order it shows them.
const focusRefused = (_: unknown, event?: BaseSyntheticEvent) => {
  if (event?.target instanceof HTMLFormElement) focusRefusedSoon(event.target);
};

// What a dialog reports: when it is done, with a notice for the page, when it is busy saving, and
// when it opens another dialog in its place.
interface DialogProps {
  onDone: (notice?: string) => void;
  // Leaving the dialog, which asks first when its form has changed.
  onCancel: () => void;
  onChanged: (changed: boolean) => void;
  onBusy: (busy: boolean) => void;
  onOpen: (dialog: Dialog) => void;
}

function dialogTitle(dialog: Dialog): string {
  switch (dialog.kind) {
    case "create":
      return "New account";
    case "edit":
      return `Edit ${dialog.account.name}`;
    case "password":
      return `Reset the password for ${dialog.account.name}`;
    case "generated":
      return `Password for ${dialog.account.name}`;
    case "active":
      return `${dialog.account.active ? "Deactivate" : "Reactivate"} ${dialog.account.name}`;
  }
}

// A change to accounts, which refreshes the list once it has been tried. Passwords sent are not
// kept.
function useAccountChange<Input, Output>(
  change: (input: Input) => Promise<Output>,
  onBusy: (busy: boolean) => void,
  // Finishes before the list refreshes, as when a user's own access changes.
  onSaved: (output: Output) => Promise<void> = async () => {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    gcTime: 0,
    onMutate: () => {
      onBusy(true);
    },
    onSuccess: onSaved,
    onSettled: async () => {
      // The Roles page counts the accounts holding each role.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: accountsQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: rolesQuery.queryKey }),
      ]);
      onBusy(false);
    },
  });
}

function CreateAccount({
  roles,
  onCancel,
  onChanged,
  onBusy,
  onOpen,
}: DialogProps & { roles: readonly RoleSummary[] }) {
  // A new account sees the plan unless other roles are chosen.
  const teamMember = roles.find(({ key }) => key === "team-member")?.id;
  const form = useForm<AccountForm>({
    resolver: zodResolver(accountFormSchema),
    // The first field refused in the dialog's order has focus, as focusRefusedSoon finds it.
    shouldFocusError: false,
    defaultValues: {
      name: "",
      email: "",
      roleId: teamMember ?? "",
      roleIds: teamMember === undefined ? [] : [teamMember],
    },
  });
  useTellsChanged(form.formState.isDirty, onChanged);
  const creating = useAccountChange(createAccount, onBusy);
  return (
    <form
      noValidate
      onSubmit={(event) =>
        void form.handleSubmit((values) => {
          creating.mutate(values, {
            onError: refuseFieldsIn(accountFields, form.setError),
            onSuccess: ({ account, password }) => {
              onOpen({
                kind: "generated",
                account,
                password,
                notice: `Created the account for ${account.name}.`,
                copied: false,
              });
            },
          });
        }, focusRefused)(event)
      }
    >
      <Stack>
        <NameAndEmail form={form} />
        <RolesChoice form={form} roles={roles} />
        <DialogActions
          error={footFailure(creating.error, accountFields)}
          pending={creating.isPending}
          label="Create account"
          onCancel={onCancel}
        />
      </Stack>
    </form>
  );
}

// After users change their own account, the rest of Fathom shows them as they now are: their name,
// email address, and roles, and, once the role they act as no longer lets them manage accounts, the
// first page they may open.
function useOwnAccountRefresh() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useNavigate();
  return async () => {
    const session = await queryClient.query({
      ...sessionQuery,
      staleTime: 0,
    });
    if (session?.permissions.includes("administration:edit"))
      await router.invalidate();
    else await navigate({ to: "/" });
  };
}

function EditAccount({
  account,
  own,
  accounts,
  roles,
  onDone,
  onCancel,
  onChanged,
  onBusy,
}: DialogProps & {
  account: Account;
  own: boolean;
  accounts: readonly Account[];
  roles: readonly RoleSummary[];
}) {
  const form = useForm<AccountForm>({
    resolver: zodResolver(accountFormSchema),
    // The first field refused in the dialog's order has focus, as focusRefusedSoon finds it.
    shouldFocusError: false,
    defaultValues: {
      name: account.name,
      email: account.email,
      roleId: account.role?.id ?? "",
      roleIds: inListedOrder(
        roles,
        account.roles.map(({ id }) => id),
      ),
    },
  });
  useTellsChanged(form.formState.isDirty, onChanged);
  const picked = useWatch({ control: form.control, name: "roleIds" });
  const refused = refusedChanges(account, picked, accounts, roles);
  const refreshOwn = useOwnAccountRefresh();
  const saving = useAccountChange(
    (change: AccountForm) => updateAccount(account.id, change),
    onBusy,
    own ? refreshOwn : undefined,
  );
  return (
    <form
      noValidate
      onSubmit={(event) =>
        void form.handleSubmit((values) => {
          saving.mutate(values, {
            onError: refuseFieldsIn(accountFields, form.setError),
            onSuccess: (saved) => {
              onDone(`Saved the account for ${saved.name}.`);
            },
          });
        }, focusRefused)(event)
      }
    >
      <Stack>
        <NameAndEmail form={form} />
        <RolesChoice form={form} roles={roles} refused={refused.roleIds} />
        <DialogActions
          error={footFailure(saving.error, accountFields)}
          pending={saving.isPending}
          label="Save"
          onCancel={onCancel}
        />
      </Stack>
    </form>
  );
}

function ResetPassword({
  account,
  onDone,
  onBusy,
  onOpen,
}: DialogProps & { account: Account }) {
  const resetting = useAccountChange(() => resetPassword(account.id), onBusy);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        resetting.mutate(undefined, {
          onSuccess: (password) => {
            onOpen({
              kind: "generated",
              account,
              password,
              notice: `Reset the password for ${account.name}.`,
              copied: false,
            });
          },
        });
      }}
    >
      <Stack>
        <Text size="sm">
          {account.name} is signed out everywhere and gets a new password, to
          change at the next sign-in.
        </Text>
        <DialogActions
          error={resetting.error}
          pending={resetting.isPending}
          label="Reset password"
          onCancel={onDone}
        />
      </Stack>
    </form>
  );
}

function ChangeActive({
  account,
  own,
  onDone,
  onBusy,
}: DialogProps & { account: Account; own: boolean }) {
  const changing = useAccountChange(
    (active: boolean) => setActive(account.id, active),
    onBusy,
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        changing.mutate(!account.active, {
          onSuccess: () => {
            onDone(
              `${account.active ? "Deactivated" : "Reactivated"} the account for ${account.name}.`,
            );
          },
        });
      }}
    >
      <Stack>
        <Text size="sm">
          {own
            ? "This account is signed out everywhere until an account that manages accounts reactivates it."
            : account.active
              ? `${account.name} is signed out everywhere until the account is reactivated.`
              : `${account.name} can sign in again.`}
        </Text>
        <DialogActions
          error={changing.error}
          pending={changing.isPending}
          label={account.active ? "Deactivate" : "Reactivate"}
          removes={account.active}
          onCancel={onDone}
        />
      </Stack>
    </form>
  );
}

// The dialogs that choose a role wait for the roles, which they list.
function RolesFor({
  children,
}: {
  children: (roles: readonly RoleSummary[]) => ReactNode;
}) {
  const roles = useQuery(rolesQuery);
  if (roles.isPending) return <Loader role="status" aria-label="Loading" />;
  if (roles.isError) {
    return (
      <Alert color="red" role="alert">
        Fathom could not load the roles. Try again in a moment.
      </Alert>
    );
  }
  return children(roles.data);
}

function DialogContent({ dialog, ...props }: DialogProps & { dialog: Dialog }) {
  switch (dialog.kind) {
    case "create":
      return (
        <RolesFor>
          {(roles) => <CreateAccount roles={roles} {...props} />}
        </RolesFor>
      );
    case "edit":
      return (
        <RolesFor>
          {(roles) => (
            <EditAccount
              account={dialog.account}
              own={dialog.own}
              accounts={dialog.accounts}
              roles={roles}
              {...props}
            />
          )}
        </RolesFor>
      );
    case "password":
      return <ResetPassword account={dialog.account} {...props} />;
    case "generated":
      return (
        <GeneratedPassword
          name={dialog.account.name}
          password={dialog.password}
          copied={dialog.copied}
          onCopied={() => {
            props.onOpen({ ...dialog, copied: true });
          }}
          onDone={() => {
            props.onDone(dialog.notice);
          }}
        />
      );
    case "active":
      return (
        <ChangeActive account={dialog.account} own={dialog.own} {...props} />
      );
  }
}

export function AccountsPage({
  user,
  permissions,
  canManage,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  open: openId,
  onOpen,
  mode,
  onMode,
}: TableModeProps & {
  user: SignedInUser;
  permissions: readonly Permission[];
  canManage: boolean;
  view: View;
  onView: (view: View, replace?: boolean) => void;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  canShareViews: boolean;
  // The account whose details are shown beside the table, by its identifier.
  open: string | undefined;
  onOpen: (id: string | undefined) => void;
}) {
  const accounts = useQuery(accountsQuery);
  // Read now, so the dialogs that choose a role have them on opening, and the panel knows which
  // accounts may not be deactivated.
  const roles = useQuery({ ...rolesQuery, enabled: canManage });
  const narrow = useNarrow();
  const {
    dialog,
    opened,
    open,
    close: closeDialog,
    forget,
    next,
    returnFocus,
  } = useDialogState<Dialog>();
  const [busy, setBusy] = useState(false);
  const views = useSavedViews({
    table: "accounts",
    within: accountsQuery.queryKey,
    view,
    applied,
    mode,
    onApply,
    canShare: canShareViews,
    blocked: opened,
  });
  const tableTimeline = useTimelineSwitch(mode);

  const close = (done?: string) => {
    if (done !== undefined) notifySuccess(done);
    closeDialog();
  };
  const question = useDiscardQuestion();
  const { changed, onChanged } = useFormChanged();
  const leave = () => {
    const uncopied = dialog?.kind === "generated" && !dialog.copied;
    const asked = uncopied
      ? passwordQuestion
      : changed.current
        ? dialog?.kind === "create"
          ? newRecordQuestion("account")
          : changesQuestion("account")
        : undefined;
    question.ask(asked, close);
  };
  const onEscape = useEscapeLeaves({
    leave,
    busy,
    opened: opened && !question.asking,
  });
  const all = accounts.data ?? [];
  const actionsFor = (account: Account): AccountAction[] => {
    const own = account.id === user.id;
    const deactivateRefused =
      roles.data !== undefined &&
      refusedChanges(
        account,
        account.roles.map(({ id }) => id),
        all,
        roles.data,
      ).deactivating
        ? lastAccountManagerWords
        : undefined;
    return [
      {
        key: "edit",
        label: "Edit…",
        act: (focusBack) => {
          open({ kind: "edit", account, own, accounts: all }, focusBack);
        },
      },
      // One's own password is changed with the current one, from the account menu.
      ...(own
        ? []
        : [
            {
              key: "reset-password",
              label: "Reset password…",
              act: (focusBack?: () => void) => {
                open({ kind: "password", account }, focusBack);
              },
            },
          ]),
      {
        key: "change-active",
        label: activeWord(account),
        act: (focusBack) => {
          open({ kind: "active", account, own }, focusBack);
        },
        reason: deactivateRefused,
        takesAway: account.active,
      },
    ];
  };
  const table = accountsTable({
    accounts: all,
    ownId: user.id,
    permissions,
    onOpen: (account) => {
      onOpen(account.id);
    },
    ...(canManage
      ? {
          menuItems: (row: AccountRow, focusBack: (() => void) | undefined) =>
            recordMenu<AccountRow>(
              actionsFor(row.account).map(
                ({ label, act, reason, takesAway }) => [
                  label,
                  () => {
                    act(focusBack);
                  },
                  { reason, takesAway },
                ],
              ),
            )(row, focusBack),
        }
      : {}),
  });
  const rows = accountRows(all);
  const details = (row: AccountRow, onClose: () => void) => ({
    key: "account",
    id: accountPanelId,
    name: "the account's details",
    node: (
      <AccountPanel
        key={row.id}
        row={row}
        columns={accountColumns(all, user.id)}
        own={row.id === user.id}
        actions={canManage ? actionsFor(row.account) : undefined}
        narrow={narrow}
        onClose={onClose}
      />
    ),
  });

  return (
    <Stack gap="md" className={tablePageClasses.tablePage}>
      <PageHeader
        title="Accounts"
        beside={
          onMode && (
            <TableModeSwitch
              offered={tableTimeline.offered}
              mode={mode}
              onMode={onMode}
            />
          )
        }
        action={
          canManage && (
            <Button
              onClick={() => {
                open({ kind: "create" });
              }}
            >
              New account
            </Button>
          )
        }
      />
      {accounts.isPending && <Loader role="status" aria-label="Loading" />}
      {accounts.isError && (
        <Alert color="red" role="alert">
          Fathom could not load the accounts. Try again in a moment.
        </Alert>
      )}
      {accounts.isSuccess && (
        <LiveRecordGrid
          records={rows}
          table={table}
          order={accountColumnOrder}
          view={view}
          onView={onView}
          saved={views.saved}
          shown={{ open: openId, onOpen, details }}
          timeline={onMode && tableTimeline.timeline}
        />
      )}
      {views.dialogs}
      <AppDialog
        opened={opened}
        returnFocus={returnFocus}
        // The dialogs that list every role, with what each is for, have room for them.
        size={
          dialog?.kind === "create" || dialog?.kind === "edit" ? "lg" : "md"
        }
        onClose={leave}
        // A generated password is forgotten once its dialog has closed.
        onExitTransitionEnd={() => {
          if (dialog?.kind === "generated") forget();
        }}
        closeOnEscape={false}
        onKeyDown={onEscape}
        busy={busy}
        title={dialog && dialogTitle(dialog)}
      >
        {dialog && (
          <DialogContent
            dialog={dialog}
            onDone={close}
            onCancel={leave}
            onChanged={onChanged}
            onBusy={setBusy}
            onOpen={next}
          />
        )}
      </AppDialog>
      {question.dialog}
    </Stack>
  );
}
