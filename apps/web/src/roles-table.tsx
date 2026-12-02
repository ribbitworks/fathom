// SPDX-License-Identifier: Apache-2.0

// The Roles page's table, on the shared table, what a role's menu offers each reader, and who holds
// a role.

import type { Account, RecordKeyOf, RoleSummary } from "@fathom/shared";
import { ownValueColumn } from "./grid-columns.tsx";
import { liveTableParts } from "./live-table.ts";
import {
  type Column,
  generalExport,
  type GridRecord,
  readOnlyTableParts,
  type RecordTable,
} from "./record-table.ts";

export interface RoleRow extends GridRecord {
  draft?: undefined;
  name: string;
  description: string;
  accounts: number;
  role: RoleSummary;
}

export const roleRows = (roles: readonly RoleSummary[]): RoleRow[] =>
  roles.map((role) => ({
    id: role.id,
    name: role.name,
    description: role.description,
    accounts: role.accounts,
    role,
  }));

export const roleColumnOrder = ["name", "description", "accounts"];

// The table's columns, which the role's details list too. Metrics counts roles only: each role's
// name and description are its own, and adding up Accounts would count an account once for each
// role it holds.
export const roleColumns = (): Column<RoleRow, never>[] => [
  ownValueColumn("name", "Role", "text", { required: true }),
  ownValueColumn("description", "Description", "text", {
    emptyLabel: "No description",
  }),
  ownValueColumn("accounts", "Accounts", "number", { required: true }),
];

// Made once, so the table's Key column is made again only when the roles change.
const roleKeyOf = (row: RoleRow): RecordKeyOf => ({
  kind: "role",
  keyNumber: row.role.keyNumber,
});

// The table of roles, read only: roles change in their dialogs, which a role's menu opens.
export function rolesTable({
  onOpen,
  menuItems,
}: {
  onOpen: (role: RoleSummary) => void;
  menuItems: NonNullable<RecordTable<RoleRow, never, undefined>["menuItems"]>;
}): RecordTable<RoleRow, never, undefined> {
  const shownColumns = roleColumns();
  return {
    ...readOnlyTableParts,
    ...liveTableParts,
    label: "Roles",
    exported: generalExport,
    one: "role",
    noun: "roles",
    nameOf: (row) => row.name,
    nameColumn: "name",
    columnsFor: () => shownColumns,
    showDetails: (row) => {
      onOpen(row.role);
    },
    menuItems,
    keyOf: roleKeyOf,
  };
}

export type RoleAction = "edit" | "copy" | "view";

// A reader who may edit roles edits a role or copies it into a new one; anyone else views it.
export const roleActions = (canEdit: boolean): readonly RoleAction[] =>
  canEdit ? ["edit", "copy"] : ["view"];

// The active accounts holding a role, in the order given, as its count counts them.
export const roleHolders = (
  roleId: string,
  accounts: readonly Account[],
): Account[] =>
  accounts.filter(
    (account) =>
      account.active && account.roles.some(({ id }) => id === roleId),
  );
