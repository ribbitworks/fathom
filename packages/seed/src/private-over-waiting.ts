// SPDX-License-Identifier: Apache-2.0

// Private changes the seed makes over others' waiting drafts, so Capacity's Allocations and
// Feature teams show their three rows: the private change, the waiting draft as everyone else sees
// it, and Live. A development-only package, never in the runtime image.

import type { Database } from "@fathom/db";
import type { FictionalOrganization } from "@fathom/fixtures";
import { addToMonth, monthOf } from "@fathom/shared";
import { createDataAccess } from "@fathom/server/data";
import { accountDomain } from "./accounts.ts";
import { allocationId, seededAllocationRows } from "./allocations.ts";
import { actorOf, draftedSinceAdded, publishMade } from "./drafts.ts";

const directorEmail = `engineering.director@${accountDomain}`;
const managerEmail = `engineering.manager@${accountDomain}`;

// Whether the Engineering Manager has drafted a change to the record since the seed data last added
// it.
const managerDrafted = async (database: Database, recordId: string) =>
  draftedSinceAdded(
    database,
    recordId,
    (await actorOf(database, managerEmail)).user.id,
  );

// The Engineering Director submits 75% of an allocation for three months to come, and the
// Engineering Manager then changes the last two of them to 50% without submitting.
async function overWaitingAllocation(
  database: Database,
  organization: FictionalOrganization,
): Promise<boolean> {
  const id = allocationId("search-alerts");
  const allocation = seededAllocationRows(organization).find(
    (row) => row.id === id,
  );
  if (
    allocation === undefined ||
    allocation.personId === null ||
    allocation.featureId === null ||
    (await managerDrafted(database, id))
  ) {
    return false;
  }
  const data = createDataAccess(database);
  const current = monthOf(organization.referenceDate);
  const work = {
    personId: allocation.personId,
    featureId: allocation.featureId,
  };
  const director = await actorOf(database, directorEmail);
  await data.allocations.change(director, [
    {
      ...work,
      percentage: 75,
      from: addToMonth(current, 1),
      to: addToMonth(current, 3),
    },
  ]);
  await publishMade(database, director);
  await data.allocations.change(await actorOf(database, managerEmail), [
    {
      ...work,
      percentage: 50,
      from: addToMonth(current, 2),
      to: addToMonth(current, 3),
    },
  ]);
  return true;
}

// Over the Engineering Operations Manager's waiting draft handing the fourth feature team to a new
// lead, the Engineering Manager has a member of the first team lead it, without submitting.
async function overWaitingTeam(
  database: Database,
  organization: FictionalOrganization,
): Promise<boolean> {
  const [first, , , handedOver] = organization.featureTeams;
  const leading = first?.memberships.find(
    ({ personId, member }) => member && personId !== first.leadId,
  );
  if (
    handedOver === undefined ||
    leading === undefined ||
    (await managerDrafted(database, handedOver.id))
  ) {
    return false;
  }
  await createDataAccess(database).featureTeams.update(
    await actorOf(database, managerEmail),
    handedOver.id,
    { leadId: leading.personId },
  );
  return true;
}

// Makes the private changes over waiting drafts, once each since its record was last added, after
// every seed draft is published. Returns whether it made any.
export async function seedPrivateOverWaiting(
  database: Database,
  organization: FictionalOrganization,
): Promise<boolean> {
  const allocation = await overWaitingAllocation(database, organization);
  const team = await overWaitingTeam(database, organization);
  return allocation || team;
}
