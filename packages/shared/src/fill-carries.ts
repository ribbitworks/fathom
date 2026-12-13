// SPDX-License-Identifier: Apache-2.0

// What filling a planned hire carries to its person: the feature teams it leads, shared by the
// server and the fill form.

import { bySubject, inForceOrLater } from "./in-force.ts";

// Whether a planned hire leads a team today or will, by its lead records on it: the one in force
// today has it leading, or a later one does.
export function leadsTodayOrLater(
  records: readonly { leading: boolean; fromDate: string }[],
  today: string,
): boolean {
  const earliestFirst = [...records].sort((one, other) =>
    one.fromDate.localeCompare(other.fromDate),
  );
  return earliestFirst.some(
    (record) => record.leading && inForceOrLater(record, earliestFirst, today),
  );
}

// A lead record of a team from a day, as a planned hire's: it leading, or, as another lead's record,
// no longer.
export interface HireOnTeam {
  teamId: string;
  leading: boolean;
  fromDate: string;
}

export interface CarriedOnFill {
  // The records the person takes, on the teams the hire leads today or later.
  person: (HireOnTeam & { memberId: string })[];
  // For each team carried, the day the hire's records end, from which the person takes its place.
  ended: { teamId: string; fromDate: string }[];
}

// What filling a planned hire carries to its person: each of the hire's records in force today or
// later, from the latest of its own day, the person's start date and today, so no day before the
// fill is approved changes, the latest of those moved to one day winning. Each team's records start
// where the hire first leads it, and the hire's own records end from that day.
export function carriedOnFill(
  hireRows: readonly HireOnTeam[],
  person: string,
  startDate: string | null,
  today: string,
): CarriedOnFill {
  const carried: CarriedOnFill = { person: [], ended: [] };
  const earliest = startDate !== null && startDate > today ? startDate : today;
  for (const [teamId, records] of bySubject(hireRows, (row) => row.teamId)) {
    // Records come earliest first, so a later one moved to the same day replaces an earlier one.
    const byDay = new Map<string, boolean>();
    for (const record of records) {
      if (!inForceOrLater(record, records, today)) continue;
      const day = record.fromDate < earliest ? earliest : record.fromDate;
      byDay.set(day, record.leading);
    }
    const days = [...byDay];
    const firstLed = days.findIndex(([, leading]) => leading);
    if (firstLed === -1) continue;
    const kept = days.slice(firstLed);
    const [from] = kept[0] as [string, boolean];
    carried.person.push(
      ...kept.map(([fromDate, leading]) => ({
        teamId,
        memberId: person,
        leading,
        fromDate,
      })),
    );
    carried.ended.push({ teamId, fromDate: from });
  }
  return carried;
}

// A lead record a fill writes for its person: them leading the team from a day.
export interface LeadWritten {
  teamId: string;
  fromDate: string;
  leadId: string;
}

// What a fill carries: the hire's lead records that end, and the lead records written for the
// person. Another lead's days after the hire's are left to them.
export interface Carried {
  leadsEnded: CarriedOnFill["ended"];
  leads: LeadWritten[];
}

// What filling a hire, by the records of the teams it leads, carries to a person, by their start
// date.
export function carriedByFill(
  hire: { leads: readonly HireOnTeam[] },
  person: { id: string; startDate: string | null },
  today: string,
): Carried {
  const leads = carriedOnFill(hire.leads, person.id, person.startDate, today);
  return {
    leadsEnded: leads.ended,
    leads: leads.person.flatMap(({ teamId, fromDate, leading }) =>
      leading ? [{ teamId, fromDate, leadId: person.id }] : [],
    ),
  };
}

// The teams a fill has its person lead, each from the first day it does, by team.
export function ledByFill({ leads }: Carried): Map<string, string> {
  const led = new Map<string, string>();
  for (const { teamId, fromDate } of leads) {
    if (!led.has(teamId)) led.set(teamId, fromDate);
  }
  return led;
}
