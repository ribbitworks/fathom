// SPDX-License-Identifier: Apache-2.0

// Integration tests of discarding a private change over another's submitted draft, for each kind of
// record whose discard can be undone: alone, it leaves that draft waiting; and undoing a discard of
// one setting a submitted value back to live puts every submitted value back, and it over them.

import type { Choice, FeatureTeam, Field, Hire, List } from "@fathom/shared";
import { planningSettingsId } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testPosition, unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  decide,
  discard,
  liveList,
  livePeople,
  personalColumn,
  personOf,
  publish,
  readPeople,
  saved,
  send,
  startUnpublishedTests,
  undo,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

type Fields = Record<string, unknown>;

// A live record of a kind: where its draft is discarded, and how each user reads it, and Alice's
// change to two of its fields, and a private change setting the first back to live.
interface Kind {
  live: () => Promise<{
    draftUrl: string;
    read: (who: User) => Promise<object | undefined>;
    byAlice: () => Promise<Fields>;
    setBack: (who: User) => Promise<Fields>;
  }>;
}

const teamOf = async (who: User, id: string) =>
  (await send(who, "GET", "/api/feature-teams"))
    .json<{ teams: FeatureTeam[] }>()
    .teams.find((team) => team.id === id);

const listsOf = async (who: User) =>
  (await send(who, "GET", "/api/lists")).json<{ lists: List[] }>().lists;

const kinds: Record<string, Kind> = {
  person: {
    live: async () => {
      const [id = ""] = await livePeople(1);
      const live = (await personOf(alice, id))?.preferredName;
      const path = `/api/people/${id}`;
      const employeeId = unique("E");
      const renamed = unique("Fictional Renamed");
      return {
        draftUrl: `${path}/draft`,
        read: (who) => personOf(who, id),
        byAlice: async () => {
          await saved(alice, "PATCH", path, {
            preferredName: renamed,
            employeeId,
          });
          return { preferredName: renamed, employeeId };
        },
        setBack: async (who) => {
          await saved(who, "PATCH", path, { preferredName: live });
          return { preferredName: live, employeeId };
        },
      };
    },
  },
  "planned hire": {
    live: async () => {
      const { ids } = await saved<{ ids: string[] }>(
        alice,
        "POST",
        "/api/planned-hires",
        { hires: [{ positionId: testPosition, targetDate: "2027-03-15" }] },
      );
      const [id = ""] = ids;
      await publish(alice);
      expect(
        (await decide("approval", { plannedHires: [id] })).statusCode,
      ).toBe(200);
      const path = `/api/planned-hires/${id}`;
      const requisition = unique("REQ");
      return {
        draftUrl: `${path}/draft`,
        read: async (who) =>
          (await send(who, "GET", "/api/planned-hires"))
            .json<{ hires: Hire[] }>()
            .hires.find((hire) => hire.id === id),
        byAlice: async () => {
          await saved(alice, "PATCH", path, {
            targetDate: "2027-04-15",
            requisition,
          });
          return { targetDate: "2027-04-15", requisition };
        },
        setBack: async (who) => {
          await saved(who, "PATCH", path, { targetDate: "2027-03-15" });
          return { targetDate: "2027-03-15", requisition };
        },
      };
    },
  },
  list: {
    live: async () => {
      const { list } = await liveList([]);
      const path = `/api/lists/${list.id}`;
      const renamed = unique("Fictional Renamed");
      const described = "Fictional description";
      return {
        draftUrl: `${path}/draft`,
        read: async (who) =>
          (await listsOf(who)).find((one) => one.id === list.id),
        byAlice: async () => {
          await saved(alice, "PUT", path, {
            name: renamed,
            description: described,
          });
          return { name: renamed, description: described };
        },
        setBack: async (who) => {
          await saved(who, "PUT", path, {
            name: list.name,
            description: described,
          });
          return { name: list.name, description: described };
        },
      };
    },
  },
  choice: {
    live: async () => {
      const { list, choices } = await liveList(["Fictional Harbour"]);
      const [harbour] = choices as [Choice];
      const path = `/api/lists/${list.id}/choices/${harbour.id}`;
      const renamed = unique("Fictional Renamed");
      const described = "Fictional description";
      return {
        draftUrl: `${path}/draft`,
        read: async (who) =>
          (await listsOf(who))
            .find((one) => one.id === list.id)
            ?.choices.find((one) => one.id === harbour.id),
        byAlice: async () => {
          await saved(alice, "PUT", path, {
            label: renamed,
            description: described,
          });
          return { label: renamed, description: described };
        },
        setBack: async (who) => {
          await saved(who, "PUT", path, {
            label: harbour.label,
            description: described,
          });
          return { label: harbour.label, description: described };
        },
      };
    },
  },
  "feature team": {
    live: async () => {
      const { id } = await saved<{ id: string }>(
        alice,
        "POST",
        "/api/feature-teams",
        { name: unique("Fictional Feature Team") },
      );
      await publish(alice);
      expect(
        (await decide("approval", { featureTeams: [id] })).statusCode,
      ).toBe(200);
      const live = (await teamOf(alice, id))?.name;
      const [leadId = ""] = await livePeople(1);
      const path = `/api/feature-teams/${id}`;
      const renamed = unique("Fictional Renamed");
      return {
        draftUrl: `${path}/draft`,
        read: (who) => teamOf(who, id),
        byAlice: async () => {
          await saved(alice, "PATCH", path, { name: renamed, leadId });
          return { name: renamed, leadId };
        },
        setBack: async (who) => {
          await saved(who, "PATCH", path, { name: live });
          return { name: live, leadId };
        },
      };
    },
  },
  "the planning settings": {
    live: async () => {
      const path = "/api/planning-settings";
      const read = async (who: User) =>
        (await send(who, "GET", path)).json<{
          focusPercent: number;
          bufferPercent: number;
        }>();
      const { focusPercent, bufferPercent } = await read(alice);
      return {
        draftUrl: `/api/records/planning-settings/${planningSettingsId}/draft`,
        read,
        byAlice: async () => {
          const changed = {
            focusPercent: focusPercent - 5,
            bufferPercent: bufferPercent + 5,
          };
          await saved(alice, "PATCH", path, changed);
          return changed;
        },
        setBack: async (who) => {
          await saved(who, "PATCH", path, { focusPercent });
          return { focusPercent, bufferPercent: bufferPercent + 5 };
        },
      };
    },
  },
  column: {
    live: async () => {
      const { column } = await personalColumn();
      const path = `/api/people/columns/${column.id}`;
      const renamed = unique("Fictional Renamed");
      const body = (name: string) => ({
        name,
        listId: column.listId,
        multiple: true,
      });
      return {
        draftUrl: `${path}/draft`,
        read: async (who) =>
          (await readPeople(who)).fields.find(
            ({ id }: Field) => id === column.id,
          ),
        byAlice: async () => {
          await saved(alice, "PUT", path, body(renamed));
          return { name: renamed, multiple: true };
        },
        setBack: async (who) => {
          await saved(who, "PUT", path, body(column.name));
          return { name: column.name, multiple: true };
        },
      };
    },
  },
};

describe("undoing the discard of a private change setting a submitted value back", () => {
  it.each(Object.entries(kinds))(
    "puts every submitted value of a %s back, and the private change over them",
    async (_kind, { live }) => {
      // Given Alice's submitted change to two values, and her private change setting the first back
      // to live, discarded by her
      const record = await live();
      const submitted = await record.byAlice();
      await publish(alice);
      const own = await record.setBack(alice);
      expect(await record.read(alice)).not.toHaveProperty(
        "draft.shared.othersOnly",
      );
      const { changeSetId } = await saved(alice, "DELETE", record.draftUrl);
      expect(await record.read(bob)).not.toHaveProperty("draft");

      // When she undoes the discard
      const response = await undo(alice, String(changeSetId));

      // Then her draft holds both her values again for everyone, and her private change sets the
      // first back
      expect(response.statusCode, response.body).toBe(200);
      expect(await record.read(bob)).toMatchObject({
        ...submitted,
        draft: { state: "waiting" },
      });
      expect(await record.read(alice)).toMatchObject({
        ...own,
        draft: { unpublished: true },
      });
      await discard(alice);
      await saved(alice, "DELETE", record.draftUrl);
    },
  );
});

describe("discarding a private change over a draft only others made", () => {
  it.each(Object.entries(kinds))(
    "takes only the private change from a %s, leaving the draft waiting",
    async (_kind, { live }) => {
      // Given Alice's submitted change, and Bob's private change over it
      const record = await live();
      const submitted = await record.byAlice();
      await publish(alice);
      await record.setBack(bob);
      expect(await record.read(bob)).toMatchObject({
        draft: { shared: { othersOnly: true } },
      });

      // When Bob discards his change
      const { changeSetId } = await saved(bob, "DELETE", record.draftUrl);

      // Then Alice's draft waits as she submitted it, for her and for Bob
      expect(changeSetId).toBeNull();
      for (const who of [alice, bob]) {
        expect(await record.read(who)).toMatchObject({
          ...submitted,
          draft: { state: "waiting" },
        });
        expect(await record.read(who)).not.toHaveProperty("draft.unpublished");
      }
      await saved(alice, "DELETE", record.draftUrl);
    },
  );
});
