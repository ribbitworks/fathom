// SPDX-License-Identifier: Apache-2.0

// The database package's public interface: the connection settings, the client, the schema, error
// reporting, and the migration runner. Deployments run migrations separately, with this package's
// migrate command (src/migrate.ts); in development, with 'pnpm db:migrate'.

export {
  createDatabase,
  createPool,
  poolSize,
  type Database,
  type Reader,
  type Transactor,
} from "./client.ts";
export { type DatabaseConfig, loadDatabaseConfig } from "./config.ts";
export { databaseCodes, describeError, hasDatabaseCode } from "./errors.ts";
export {
  type ChangeMaker,
  type ChangeRecord,
  type ChangeSetKind,
  fieldOfValue,
  inChunks,
  readInChunks,
  recordChanges,
  valueField,
} from "./history.ts";
export { type LinkableTable, linkedTableRows } from "./linked-tables.ts";
export { runMigrations } from "./migrate.ts";
export { removePrivateLinks } from "./private-links.ts";
export { lockNamed } from "./locks.ts";
export { privateSetOf } from "./private-sets.ts";
export {
  accessHistory,
  accounts,
  accountSettings,
  activities,
  allocations,
  appInfo,
  changes,
  changeSets,
  columnOrders,
  customers,
  cyclePatterns,
  dataClasses,
  type DatedBuiltIn,
  datedBuiltIns,
  datedTypes,
  datedValues,
  fromDay,
  discussionReads,
  drafts,
  fields,
  featureTeamLeads,
  featureTeams,
  fieldValues,
  fileParts,
  files,
  fathomSchema,
  planningSettings,
  planningSettingsId,
  features,
  listItems,
  lastViews,
  lists,
  mentions,
  messages,
  milestones,
  people,
  plannedHires,
  plannedHireTemporaryNumbers,
  privateChanges,
  privatePages,
  privateRows,
  randomKeys,
  privateSets,
  projects,
  proposals,
  rateLimits,
  recordKeyCounters,
  recordKeys,
  releases,
  releaseStreams,
  reportingLines,
  rolePermissions,
  roles,
  savedViews,
  sessions,
  teams,
  userRoles,
  users,
  verifications,
} from "./schema.ts";
export type { PeopleDays } from "./schema-changes.ts";
export {
  columnRowInForceOn,
  datedRows,
  type DatedDetails,
  managerMarkOn,
  positionOn,
} from "./dated-values.ts";
export {
  firstDatedValues,
  insertPeople,
  type PersonAdded,
} from "./people-added.ts";
