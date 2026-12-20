// SPDX-License-Identifier: Apache-2.0

// Unit tests for a feature team's draft as a reader sees it, by role and data class: the fields and
// lead days it changes, who made it, and why it was rejected.

import { type ClassAccess, withImplied } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import type { Maker } from "./draft-makers.ts";
import {
  draftAsSeen,
  isToldOf,
  type TeamVersions,
  teamSight,
  toldOf,
} from "./feature-team-sight.ts";
import {
  draftOf,
  everyone,
  hire,
  lead,
  leaver,
  member,
  personalOnlyWithConfidentialDays,
  starter,
  teamMember,
  teamMemberSeeingDays,
  today,
  workforceAdministrator,
} from "./test-feature-team-sight.ts";

describe("a team's draft as a reader sees it", () => {
  const live = { name: "Fictional Team", leadId: lead };
  const sightOf = (access: ClassAccess) =>
    teamSight(access, everyone, { day: today, today });
  const versionsOf = (after: Record<string, unknown>): TeamVersions => ({
    before: live,
    teamToday: live,
    after,
    team: after,
  });
  const seenAs = (
    access: ClassAccess,
    fields: Record<string, unknown>,
    details: Partial<Draft> = {},
    maker?: Maker,
  ) =>
    draftAsSeen(
      sightOf(access),
      versionsOf({ ...live, ...fields }),
      draftOf(fields, details),
      maker,
    ).draft;

  it("is none for a team with no draft", () => {
    expect(
      draftAsSeen(
        sightOf(workforceAdministrator),
        versionsOf(live),
        undefined,
        undefined,
      ),
    ).toEqual({});
  });

  it("names the fields a draft changes, with their live values", () => {
    const seen = seenAs(teamMember, {
      name: "Fictional Renamed",
      leadId: member,
    });

    expect(seen).toMatchObject({
      action: "changed",
      changed: ["name", "leadId"],
      live: { name: "Fictional Team", leadId: lead },
      state: "waiting",
    });
  });

  it("has no live values for a team only drafted to be added", () => {
    // Given a draft adding a team
    const fields = { name: "Fictional New Team", leadId: member };

    // When a reader without Personal data sees it
    const seen = draftAsSeen(
      sightOf(teamMember),
      { before: undefined, teamToday: undefined, after: fields, team: fields },
      draftOf(fields, { action: "created" }),
      undefined,
    ).draft;

    // Then it changes its name and lead, with nothing live
    expect(seen).toMatchObject({
      action: "created",
      changed: ["name", "leadId"],
      live: {},
    });
  });

  it("shows no live lead who has not started, to a role without Personal data", () => {
    // Given a team led by someone who has not started
    const before = { ...live, leadId: starter };
    const after = { ...before, leadId: member };

    // When a draft makes the member lead
    const seen = draftAsSeen(
      sightOf(teamMember),
      { before, teamToday: before, after, team: after },
      draftOf({ leadId: member }),
      undefined,
    ).draft;

    // Then the live lead is shown as none
    expect(seen?.live).toEqual({ leadId: null });
  });

  describe("making someone who has not started the lead of a team with none", () => {
    const before = { name: "Fictional Team", leadId: null };
    const fields = { leadId: starter };
    const leadDraftAs = (access: ClassAccess) =>
      draftAsSeen(
        sightOf(access),
        {
          before,
          teamToday: before,
          after: { ...before, ...fields },
          team: { ...before, ...fields },
        },
        draftOf(fields),
        undefined,
      ).draft;

    it("is no draft to a role without Personal data", () => {
      expect(leadDraftAs(teamMember)).toBeUndefined();
    });

    it("is a draft of the lead to a role with Personal data", () => {
      expect(leadDraftAs(workforceAdministrator)?.changed).toEqual(["leadId"]);
    });
  });

  it("shows a lead who has not started as no lead, to a role without Personal data", () => {
    const seen = seenAs(teamMember, {
      name: "Fictional Renamed",
      leadId: starter,
    });

    expect(seen).toMatchObject({
      changed: ["name", "leadId"],
      live: { name: "Fictional Team", leadId: lead },
    });
  });

  it("stays listed with no change, to a role with Personal data, when only a lead who has left remains in it", () => {
    // Given a team with no lead, whose draft's only change is a lead who has since left
    const before = { name: "Fictional Team", leadId: null };
    const after = { ...before, leadId: leaver };
    const seenBy = (access: ClassAccess) =>
      draftAsSeen(
        sightOf(access),
        { before, teamToday: before, after, team: after },
        draftOf({ leadId: leaver }),
        undefined,
      ).draft;

    // When readers see it
    const withPersonal = seenBy(workforceAdministrator);
    const withoutPersonal = seenBy(teamMember);

    // Then only those with Personal data are shown it, to clear it
    expect(withPersonal).toMatchObject({ changed: [], live: {} });
    expect(withoutPersonal).toBeUndefined();
  });

  describe("the day a draft gives", () => {
    const fields = { leadId: member, leadFrom: { [member]: "2026-09-01" } };

    it("is shown to a role that sees it", () => {
      const seen = seenAs(workforceAdministrator, fields);

      expect(seen).toMatchObject({ leadDay: "2026-09-01" });
      expect(seen?.changed).toEqual(["leadId", "leadFrom"]);
    });

    it("is shown to a role without Personal data once it is General", () => {
      expect(seenAs(teamMemberSeeingDays, fields)).toMatchObject({
        leadDay: "2026-09-01",
      });
    });

    it("is not told to a role that doesn't see it, nor the field that holds it", () => {
      const unseen = seenAs(teamMember, fields);

      expect(unseen).not.toHaveProperty("leadDay");
      expect(unseen?.changed).toEqual(["leadId"]);
    });

    it("is shown for a planned hire to a role that doesn't see people's", () => {
      const seen = seenAs(teamMember, {
        leadId: hire,
        hireLeadFrom: { [hire]: "2026-09-01" },
      });

      expect(seen).toMatchObject({ hireLeadDay: "2026-09-01" });
      expect(seen?.changed).toEqual(["leadId", "hireLeadFrom"]);
    });

    it("leaves out the day of a lead the reader doesn't see", () => {
      // Given a role that sees the days, but not Personal data
      // When a draft gives a day only to a lead who has not started
      const seen = seenAs(teamMemberSeeingDays, {
        leadId: starter,
        leadFrom: { [starter]: "2026-09-01" },
      });

      // Then that day is not shown, nor the field that holds it
      expect(seen).not.toHaveProperty("leadDay");
      expect(seen?.changed).toEqual(["leadId"]);
    });
  });

  describe("to a role that approves feature teams", () => {
    const approving = (access: ClassAccess): ClassAccess => ({
      ...access,
      permissions: withImplied([
        ...access.permissions,
        "feature-teams:approve",
      ]),
    });

    it("is marked when the role doesn't see someone who hasn't started that it names", () => {
      const fields = { name: "Fictional Renamed", leadId: starter };

      expect(seenAs(approving(teamMember), fields)?.holdsUnseen).toBe(true);
      expect(
        seenAs(approving(workforceAdministrator), fields),
      ).not.toHaveProperty("holdsUnseen");
      expect(seenAs(teamMember, fields)).not.toHaveProperty("holdsUnseen");
    });

    it("is marked when the role doesn't see a day it gives", () => {
      expect(
        seenAs(approving(teamMember), {
          name: "Fictional Renamed",
          leadFrom: { [member]: "2026-08-01" },
        })?.holdsUnseen,
      ).toBe(true);
    });

    it("is marked when the reader is told it only in part, as without its later lead", () => {
      expect(
        seenAs(
          approving(teamMember),
          { name: "Fictional Renamed" },
          { toldInPart: true },
        )?.holdsUnseen,
      ).toBe(true);
    });

    it("is judged, beneath the reader's own change, by the draft submitted", () => {
      const submitted = draftOf({ leadId: starter });
      const own = (fields: Record<string, unknown>) =>
        draftAsSeen(
          sightOf(approving(teamMember)),
          versionsOf({ ...live, ...fields }),
          draftOf(fields, { unpublished: true, shared: submitted }),
          undefined,
        ).draft;

      expect(own({ name: "Fictional Renamed" })?.holdsUnseen).toBe(true);
      expect(
        draftAsSeen(
          sightOf(approving(teamMember)),
          versionsOf({ ...live, name: "Fictional Renamed" }),
          draftOf({ name: "Fictional Renamed" }, { unpublished: true }),
          undefined,
        ).draft,
      ).not.toHaveProperty("holdsUnseen");
    });
  });

  describe("why a draft was rejected", () => {
    const rejected = { state: "rejected" as const, reason: "Fictional reason" };

    it("is shown to a reader who sees all the draft", () => {
      expect(
        seenAs(teamMember, { name: "Fictional Renamed" }, rejected),
      ).toMatchObject({ state: "rejected", reason: "Fictional reason" });
    });

    it("is not shown to a reader who doesn't see one of the draft's fields", () => {
      const seen = seenAs(
        teamMember,
        { name: "Fictional Renamed", leadFrom: { [member]: "2026-08-01" } },
        rejected,
      );

      expect(seen).not.toHaveProperty("reason");
    });

    it("is not shown to a role without Personal data when the draft changes someone who has not started", () => {
      const fields = { name: "Fictional Renamed", leadId: starter };

      expect(seenAs(teamMember, fields, rejected)).not.toHaveProperty("reason");
      expect(seenAs(workforceAdministrator, fields, rejected)?.reason).toBe(
        "Fictional reason",
      );
    });

    it("is not shown for a waiting draft, or a rejection with no reason", () => {
      const fields = { name: "Fictional Renamed" };

      expect(seenAs(workforceAdministrator, fields)).not.toHaveProperty(
        "reason",
      );
      expect(
        seenAs(workforceAdministrator, fields, {
          state: "rejected",
          reason: null,
        }),
      ).not.toHaveProperty("reason");
    });
  });

  it("is marked as the reader's own when not yet published", () => {
    expect(
      seenAs(
        workforceAdministrator,
        { name: "Fictional Renamed" },
        { unpublished: true },
      )?.unpublished,
    ).toBe(true);
  });

  it("names who made it, and who changed each field", () => {
    // Given a draft made by one editor and changed by another
    const maker: Maker = {
      madeBy: "Fictional Editor",
      madeAs: "Fictional Role",
      madeAt: new Date("2026-06-01T09:00:00.000Z"),
      editors: ["Fictional Maker", "Fictional Editor"],
      fieldEditors: new Map([["name", "Fictional Editor"]]),
      fieldEditorIds: new Map(),
      editorIds: [],
      firstEditorId: null,
      needsOtherApprover: true,
      changedByUser: true,
    };

    // When a reader sees it
    const seen = seenAs(
      workforceAdministrator,
      { name: "Fictional Renamed", leadId: member },
      {},
      maker,
    );

    // Then its makers are named, and the field no one is named for has none
    expect(seen).toMatchObject({
      madeBy: "Fictional Editor",
      madeAs: "Fictional Role",
      madeAt: "2026-06-01T09:00:00.000Z",
      editors: ["Fictional Maker", "Fictional Editor"],
      needsOtherApprover: true,
      discardable: true,
      changedBy: { name: "Fictional Editor", leadId: null },
    });
  });

  it("names no one for a draft written without the change history", () => {
    expect(
      seenAs(workforceAdministrator, { name: "Fictional Renamed" }),
    ).toMatchObject({
      madeBy: null,
      madeAs: null,
      madeAt: null,
      editors: [],
      changedBy: { name: null },
    });
    expect(
      seenAs(workforceAdministrator, { name: "Fictional Renamed" }),
    ).not.toHaveProperty("needsOtherApprover");
  });
});

describe("a draft dated from another day", () => {
  const later = { leadId: member, leadFrom: { [member]: "2026-08-01" } };

  it.each([
    ["a role without Personal data", teamMember, false],
    ["a role with Personal data", workforceAdministrator, true],
    [
      "a role without Personal data, once the days are General",
      teamMemberSeeingDays,
      true,
    ],
    [
      "no role without Confidential data, once the days are Confidential",
      personalOnlyWithConfidentialDays,
      false,
    ],
  ])("is shown to %s as the class of its days allows", (_, access, shown) => {
    expect(isToldOf(access, draftOf(later))).toBe(shown);
  });

  it("is shown to every reader when it dates only planned hires", () => {
    const hired = draftOf({ hireLeadFrom: { [hire]: "2026-08-01" } });

    expect(isToldOf(teamMember, hired)).toBe(true);
  });

  it("is judged, for a change taking back a dated draft, by the draft it takes back", () => {
    const takingBack = draftOf(
      {},
      { unpublished: true, shared: draftOf(later) },
    );

    expect(isToldOf(teamMember, takingBack)).toBe(false);
    expect(isToldOf(teamMemberSeeingDays, takingBack)).toBe(true);
  });

  it("is told apart from an undated draft, which every reader is shown", () => {
    expect(isToldOf(teamMember, draftOf({ name: "Fictional Renamed" }))).toBe(
      true,
    );
  });

  describe("on its own or beneath a reader's own change", () => {
    it.each([
      ["a role that sees its days", workforceAdministrator, draftOf(later)],
      [
        "every role where it dates nobody",
        teamMember,
        draftOf({ name: "Fictional Renamed" }),
      ],
    ])("is told whole to %s", (_, access, submitted) => {
      expect(toldOf(access, submitted)).toBe(submitted);
    });

    it("keeps only its other changes, without its reason, for another role", () => {
      const rejected = draftOf(
        { name: "Fictional Renamed", ...later },
        { state: "rejected", reason: "Fictional" },
      );

      expect(toldOf(teamMember, rejected)).toEqual(
        draftOf(
          { name: "Fictional Renamed" },
          { state: "rejected", reason: null, toldInPart: true },
        ),
      );
    });

    it("goes for another role where the later lead is all it changes", () => {
      expect(toldOf(teamMember, draftOf(later))).toBeUndefined();
    });
  });
});
